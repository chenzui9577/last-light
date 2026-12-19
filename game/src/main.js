'use strict';
/* LAST LIGHT — Outfly the Sunset.
   The sun is going down. Every ring you thread buys back light.
   When the light runs out, the flight ends. */
const cv = document.getElementById('cv');
const ctx = cv.getContext('2d');
const W = 1280, H = 800;
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot') || '';

/* ---------- routes: palette + terrain character ---------- */
const ROUTES = [
  { name: 'CANYON DUSK', skyTop: '#1b1f4b', skyMid: '#6b2d5c', skyLow: '#e86a33', sun: '#ffd9a0',
    far: '#4a2b57', mid: '#33204a', near: '#1c1233', floor: '#140c28', glint: '#ffb36b', ridge: 1.0 },
  { name: 'COASTLINE', skyTop: '#16264f', skyMid: '#7a3b63', skyLow: '#f0834a', sun: '#ffe3b3',
    far: '#3d3a63', mid: '#2a2a52', near: '#171737', floor: '#0e1430', glint: '#ffc98a', ridge: 0.55 },
  { name: 'SNOWLINE', skyTop: '#1a2350', skyMid: '#5d4470', skyLow: '#e88a5a', sun: '#ffe9c4',
    far: '#565078', mid: '#3a3560', near: '#201c40', floor: '#161233', glint: '#ffd9a8', ridge: 1.35 },
];
let routeIdx = 0;

/* ---------- state ---------- */
const S = {
  mode: 'cover',            // cover | fly | end
  t: 0,                     // global clock
  light: 1,                 // 1 = golden hour, 0 = night
  lightMax: 75,             // seconds of light at takeoff
  lightLeft: 75,
  dist: 0, ringsHit: 0, ringsSeen: 0, combo: 0, bestCombo: 0,
  px: 0, py: 0,             // plane offset from centre, -1..1
  vx: 0, vy: 0, bank: 0, pitch: 0,
  speed: 0, alt: 1240, hdg: 274,
  rings: [], nextRingIn: 1.2,
  flash: 0, shake: 0, paused: false, muted: false,
  grade: '', endReason: '',
};
const keys = {};
let mouse = null;

function resetFlight() {
  S.lightLeft = S.lightMax; S.light = 1; S.dist = 0;
  S.ringsHit = 0; S.ringsSeen = 0; S.combo = 0; S.bestCombo = 0;
  S.px = 0; S.py = 0; S.vx = 0; S.vy = 0; S.bank = 0;
  S.rings = []; S.nextRingIn = 0.9; S.flash = 0; S.shake = 0;
  S.speed = 212; S.alt = 1240; S.hdg = 274;
}

/* ---------- colour helpers ---------- */
function hexRGB(h) { return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; }
function mix(a, b, k) {
  const A = hexRGB(a), B = hexRGB(b);
  return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * k)).join(',')})`;
}
const NIGHT = { skyTop: '#05071c', skyMid: '#101336', skyLow: '#2a1e4a', sun: '#8a6a9a',
  far: '#141233', mid: '#0d0b28', near: '#07061c', floor: '#050414', glint: '#5a4a8a' };
function pal() {
  const r = ROUTES[routeIdx], k = 1 - S.light, o = { name: r.name, ridge: r.ridge };
  for (const key of Object.keys(NIGHT)) o[key] = mix(r[key], NIGHT[key], Math.min(1, k * 1.15));
  return o;
}

/* ---------- deterministic ridge silhouettes ---------- */
function ridgeY(seed, x, base, amp) {
  return base
    - Math.abs(Math.sin(x * 0.004 + seed)) * amp
    - Math.abs(Math.sin(x * 0.011 + seed * 2.7)) * amp * 0.45
    - Math.sin(x * 0.05 + seed * 5.1) * amp * 0.08;
}
function drawRidge(seed, base, amp, color, scroll) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-40, H);
  for (let x = -40; x <= W + 40; x += 16) {
    ctx.lineTo(x, ridgeY(seed, x + scroll, base, amp));
  }
  ctx.lineTo(W + 40, H);
  ctx.closePath();
  ctx.fill();
}

/* ---------- sky, sun, clouds, stars ---------- */
function drawSky(p) {
  const g = ctx.createLinearGradient(0, 0, 0, H * 0.78);
  g.addColorStop(0, p.skyTop);
  g.addColorStop(0.52, p.skyMid);
  g.addColorStop(0.86, p.skyLow);
  g.addColorStop(1, p.skyLow);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // stars fade in as the light dies
  const starA = Math.max(0, (0.45 - S.light)) * 1.8;
  if (starA > 0.01) {
    ctx.fillStyle = `rgba(230,235,255,${Math.min(0.9, starA)})`;
    for (let i = 0; i < 130; i++) {
      const x = (i * 173.3) % W, y = (i * 97.7) % (H * 0.5);
      const r = (i % 3) * 0.5 + 0.6;
      ctx.globalAlpha = 0.35 + ((i * 37) % 60) / 100;
      ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // the sun: sinks toward the horizon as light drains
  const sunX = W * 0.535, sunY = H * (0.30 + (1 - S.light) * 0.34), sunR = 74;
  const glow = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, 420);
  glow.addColorStop(0, 'rgba(255,190,110,0.55)');
  glow.addColorStop(0.35, 'rgba(255,140,70,0.22)');
  glow.addColorStop(1, 'rgba(255,120,60,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = p.sun;
  ctx.beginPath(); ctx.arc(sunX, sunY, sunR, 0, 7); ctx.fill();
  // thin cloud bands crossing the sun
  ctx.fillStyle = 'rgba(43,24,64,0.55)';
  for (let i = 0; i < 4; i++) {
    const y = sunY - 46 + i * 30 + Math.sin(S.t * 0.05 + i) * 3;
    ctx.beginPath();
    ctx.ellipse(sunX - 30 + i * 22, y, 190 - i * 18, 7 + i * 2, 0, 0, 7);
    ctx.fill();
  }
  // high cloud streaks
  ctx.fillStyle = 'rgba(30,20,60,0.35)';
  for (let i = 0; i < 6; i++) {
    const y = 60 + i * 52, x = ((i * 331 + S.t * (2 + i)) % (W + 500)) - 250;
    ctx.beginPath();
    ctx.ellipse(x, y, 210, 9, 0, 0, 7);
    ctx.fill();
  }
}

/* ---------- terrain: layered ridges + river glint ---------- */
function drawTerrain(p) {
  const scroll = S.dist * 14;
  drawRidge(3.1, H * 0.70, 120 * p.ridge, p.far, scroll * 0.25);
  drawRidge(7.7, H * 0.80, 150 * p.ridge, p.mid, scroll * 0.55);
  // valley floor
  ctx.fillStyle = p.floor;
  ctx.fillRect(0, H * 0.86, W, H * 0.14);
  // river catching the last light, converging to the horizon
  const cx = W * 0.55 - S.px * 60;
  const rg = ctx.createLinearGradient(0, H * 0.80, 0, H);
  rg.addColorStop(0, 'rgba(255,180,100,0)');
  rg.addColorStop(1, p.glint);
  ctx.globalAlpha = 0.28 + S.light * 0.4;
  ctx.fillStyle = rg;
  ctx.beginPath();
  ctx.moveTo(cx - 6, H * 0.82);
  ctx.lineTo(cx + 6, H * 0.82);
  ctx.lineTo(cx + 130, H);
  ctx.lineTo(cx - 150, H);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;
  drawRidge(12.3, H * 0.97, 190 * p.ridge, p.near, scroll);
}

/* ---------- glowing rings ---------- */
function drawRing(x, y, r, alpha, burst) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.shadowColor = 'rgba(255,190,110,0.95)';
  ctx.shadowBlur = 22 + burst * 30;
  ctx.strokeStyle = burst > 0 ? '#fff3d9' : '#ffd9a0';
  ctx.lineWidth = Math.max(2, r * 0.055) + burst * 6;
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = Math.max(1, r * 0.018);
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke();
  // four small markers on the ring, like guide lights
  ctx.fillStyle = '#fff3d9';
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * r, y + Math.sin(a) * r, Math.max(1.6, r * 0.035), 0, 7);
    ctx.fill();
  }
  ctx.restore();
}

/* ---------- the aircraft: rear three-quarter silhouette, rim-lit ---------- */
function drawPlane(cx, cy, s, bank, pitch) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(bank);
  ctx.scale(s, s * (1 - Math.abs(pitch) * 0.12));
  const body = '#14102e', bodyHi = '#241a4a', rim = '#ffb36b';

  // main wing (swept, seen from behind-above)
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-14, 6);
  ctx.lineTo(-196, 58); ctx.lineTo(-208, 40); ctx.lineTo(-196, 26);
  ctx.lineTo(-30, -14); ctx.lineTo(30, -14);
  ctx.lineTo(196, 26); ctx.lineTo(208, 40); ctx.lineTo(196, 58);
  ctx.lineTo(14, 6);
  ctx.closePath(); ctx.fill();
  // wing top sheen
  ctx.fillStyle = bodyHi;
  ctx.beginPath();
  ctx.moveTo(-30, -14); ctx.lineTo(30, -14);
  ctx.lineTo(196, 26); ctx.lineTo(196, 34); ctx.lineTo(20, -2);
  ctx.lineTo(-20, -2); ctx.lineTo(-196, 34); ctx.lineTo(-196, 26);
  ctx.closePath(); ctx.fill();
  // wingtip lights
  ctx.fillStyle = '#ff5a4e';
  ctx.beginPath(); ctx.arc(-202, 42, 4.5, 0, 7); ctx.fill();
  ctx.fillStyle = '#5affa0';
  ctx.beginPath(); ctx.arc(202, 42, 4.5, 0, 7); ctx.fill();

  // tailplane
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-10, 74); ctx.lineTo(-78, 98); ctx.lineTo(-84, 86);
  ctx.lineTo(-14, 60); ctx.lineTo(14, 60); ctx.lineTo(84, 86);
  ctx.lineTo(78, 98); ctx.lineTo(10, 74);
  ctx.closePath(); ctx.fill();

  // fuselage: nose away from us, tapering to the tail cone
  const fg = ctx.createLinearGradient(-26, 0, 26, 0);
  fg.addColorStop(0, '#0d0a24');
  fg.addColorStop(0.42, '#2c1f57');
  fg.addColorStop(0.58, '#3a2a6b');
  fg.addColorStop(1, '#0d0a24');
  ctx.fillStyle = fg;
  ctx.beginPath();
  ctx.moveTo(0, -128);
  ctx.bezierCurveTo(17, -108, 24, -70, 25, -30);
  ctx.bezierCurveTo(26, 18, 20, 58, 11, 84);
  ctx.lineTo(-11, 84);
  ctx.bezierCurveTo(-20, 58, -26, 18, -25, -30);
  ctx.bezierCurveTo(-24, -70, -17, -108, 0, -128);
  ctx.closePath(); ctx.fill();

  // canopy glass catching the sunset
  const cg = ctx.createLinearGradient(0, -104, 0, -40);
  cg.addColorStop(0, '#ffd9a0');
  cg.addColorStop(0.55, '#c96a4a');
  cg.addColorStop(1, '#4a2b57');
  ctx.fillStyle = cg;
  ctx.beginPath();
  ctx.moveTo(0, -106);
  ctx.bezierCurveTo(11, -96, 15, -74, 14, -52);
  ctx.bezierCurveTo(13, -40, 7, -34, 0, -34);
  ctx.bezierCurveTo(-7, -34, -13, -40, -14, -52);
  ctx.bezierCurveTo(-15, -74, -11, -96, 0, -106);
  ctx.closePath(); ctx.fill();

  // vertical fin
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(0, 30); ctx.lineTo(0, 92); ctx.lineTo(-7, 92);
  ctx.bezierCurveTo(-6, 62, -4, 44, 0, 30);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = rim;
  ctx.fillRect(-1.6, 34, 3.2, 52);

  // rim light along the wing leading edges and fuselage shoulders
  ctx.strokeStyle = rim;
  ctx.lineWidth = 2.6;
  ctx.globalAlpha = 0.9;
  ctx.beginPath();
  ctx.moveTo(-196, 26); ctx.lineTo(-30, -14); ctx.lineTo(30, -14); ctx.lineTo(196, 26);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-24, -34); ctx.bezierCurveTo(-23, -72, -16, -106, 0, -126);
  ctx.moveTo(24, -34); ctx.bezierCurveTo(23, -72, 16, -106, 0, -126);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // engine glow
  const eg = ctx.createRadialGradient(0, 88, 0, 0, 88, 30);
  eg.addColorStop(0, 'rgba(255,200,130,0.85)');
  eg.addColorStop(1, 'rgba(255,140,70,0)');
  ctx.fillStyle = eg;
  ctx.beginPath(); ctx.arc(0, 88, 30, 0, 7); ctx.fill();
  ctx.restore();
}

/* ---------- HUD: hairline glass, big tabular numbers ---------- */
function hudNum(x, label, value, unit) {
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255,217,160,0.75)';
  ctx.font = '600 13px "Helvetica Neue", Arial, sans-serif';
  ctx.fillText(label.split('').join(' '), x, H - 62);
  ctx.fillStyle = '#fff6e8';
  ctx.font = '300 44px "Helvetica Neue", Arial, sans-serif';
  ctx.fillText(value, x, H - 18);
  const w = ctx.measureText(value).width;
  ctx.fillStyle = 'rgba(255,246,232,0.55)';
  ctx.font = '400 15px "Helvetica Neue", Arial, sans-serif';
  ctx.fillText(unit, x + w + 8, H - 18);
}
function drawHUD() {
  // remaining light: one hairline across the top, sun dot riding it
  const lx = 90, lw = W - 180, ly = 44;
  ctx.strokeStyle = 'rgba(255,246,232,0.22)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx + lw, ly); ctx.stroke();
  const frac = Math.max(0, S.lightLeft / S.lightMax);
  const grad = ctx.createLinearGradient(lx, 0, lx + lw, 0);
  grad.addColorStop(0, '#e86a33'); grad.addColorStop(1, '#ffd9a0');
  ctx.strokeStyle = grad;
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx + lw * frac, ly); ctx.stroke();
  ctx.fillStyle = '#ffe9c4';
  ctx.shadowColor = 'rgba(255,190,110,0.9)'; ctx.shadowBlur = 14;
  ctx.beginPath(); ctx.arc(lx + lw * frac, ly, 8, 0, 7); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,246,232,0.6)';
  ctx.font = '600 12px "Helvetica Neue", Arial, sans-serif';
  ctx.fillText('L I G H T', W / 2, ly - 14);

  // bottom glass bar
  ctx.fillStyle = 'rgba(10,8,32,0.42)';
  ctx.fillRect(0, H - 96, W, 96);
  ctx.fillStyle = 'rgba(255,217,160,0.35)';
  ctx.fillRect(0, H - 96, W, 1);
  hudNum(70, 'ALTITUDE', String(Math.round(S.alt)), 'ft');
  hudNum(360, 'SPEED', String(Math.round(S.speed)), 'kt');
  hudNum(640, 'HEADING', String(Math.round(S.hdg)).padStart(3, '0') + '°', '');
  hudNum(920, 'RINGS', String(S.ringsHit), S.combo > 1 ? '×' + S.combo + ' combo' : '');
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(255,246,232,0.5)';
  ctx.font = '400 14px "Helvetica Neue", Arial, sans-serif';
  ctx.fillText(ROUTES[routeIdx].name, W - 40, H - 62);
  ctx.fillText(S.dist.toFixed(1) + ' km', W - 40, H - 34);
}

/* ---------- cover: movie poster ---------- */
function drawCover() {
  const p = pal();
  drawSky(p);
  drawTerrain(p);
  // a receding diagonal of rings toward the sun, clear of the title block
  const ringPath = [[238, 532, 132], [438, 456, 94], [598, 406, 64], [706, 374, 42], [778, 350, 27]];
  for (const [x, y, r] of ringPath) drawRing(x, y, r, 0.95, 0);
  // hero aircraft, big, banking, lower-left of centre
  const bob = Math.sin(S.t * 0.8) * 6;
  drawPlane(W * 0.40, H * 0.66 + bob, 1.55, -0.34, 0.1);
  // title block, upper right, lots of air
  ctx.textAlign = 'right';
  ctx.shadowColor = 'rgba(16,10,44,0.55)';
  ctx.shadowBlur = 22;
  ctx.fillStyle = '#fff6e8';
  ctx.font = '300 100px "Helvetica Neue", Arial, sans-serif';
  ctx.fillText('L A S T', W - 84, 168);
  ctx.fillText('L I G H T', W - 84, 272);
  ctx.fillStyle = '#ffd9a0';
  ctx.fillRect(W - 84 - 300, 302, 300, 2);
  ctx.font = '500 27px "Helvetica Neue", Arial, sans-serif';
  ctx.fillStyle = 'rgba(255,246,232,0.95)';
  ctx.fillText('OUTFLY THE SUNSET', W - 84, 350);
  ctx.font = '600 21px "Helvetica Neue", Arial, sans-serif';
  ctx.fillStyle = '#ffd9a0';
  ctx.fillText('THREAD RINGS · BUY BACK THE LIGHT', W - 84, 390);
  ctx.shadowBlur = 0;
  // one quiet line at the bottom
  ctx.textAlign = 'center';
  ctx.font = '500 17px "Helvetica Neue", Arial, sans-serif';
  ctx.fillStyle = 'rgba(255,246,232,0.8)';
  ctx.fillText('P R E S S   E N T E R   T O   F L Y', W / 2, H - 36);
}

/* ---------- flight ---------- */
function spawnRing() {
  S.rings.push({
    x: (Math.random() * 2 - 1) * 0.62,
    y: (Math.random() * 2 - 1) * 0.42,
    z: 1,            // 1 = far, 0 = at the plane
    hit: false, burst: 0, judged: false,
  });
}
function updateFlight(dt) {
  // steering: keys or mouse
  let ax = 0, ay = 0;
  if (keys.ArrowLeft || keys.a) ax -= 1;
  if (keys.ArrowRight || keys.d) ax += 1;
  if (keys.ArrowUp || keys.w) ay -= 1;
  if (keys.ArrowDown || keys.s) ay += 1;
  if (mouse) {
    ax += Math.max(-1, Math.min(1, (mouse.x - W / 2) / 320));
    ay += Math.max(-1, Math.min(1, (mouse.y - H * 0.55) / 240));
  }
  S.vx += (ax * 2.6 - S.vx * 3.2) * dt;
  S.vy += (ay * 2.2 - S.vy * 3.2) * dt;
  S.px = Math.max(-1, Math.min(1, S.px + S.vx * dt));
  S.py = Math.max(-1, Math.min(1, S.py + S.vy * dt));
  S.bank += ((-S.vx * 0.55) - S.bank) * Math.min(1, dt * 6);
  S.pitch += ((-S.vy * 0.6) - S.pitch) * Math.min(1, dt * 6);

  const boost = (keys.Shift) ? 1.45 : 1;
  S.speed += ((212 * boost + S.combo * 4) - S.speed) * dt * 0.8;
  S.alt = Math.max(180, 1240 - S.py * 620 + Math.sin(S.t * 0.7) * 6);
  S.hdg = 274 + S.px * 38;
  S.dist += S.speed * dt / 3600 * 1.852;

  // light drains; rings buy it back
  S.lightLeft -= dt;
  S.light = Math.max(0, Math.min(1, S.lightLeft / S.lightMax));
  if (S.lightLeft <= 0) { endFlight('night'); return; }

  S.nextRingIn -= dt;
  if (S.nextRingIn <= 0) {
    spawnRing();
    S.nextRingIn = Math.max(1.5, 2.6 - S.dist * 0.05) + Math.random() * 0.7;
  }
  const approach = dt * (0.30 + S.speed / 900);
  for (const r of S.rings) {
    r.z -= approach;
    if (r.burst > 0) r.burst = Math.max(0, r.burst - dt * 2.2);
    if (!r.judged && r.z <= 0.02) {
      r.judged = true; S.ringsSeen++;
      const dx = r.x - S.px, dy = r.y - S.py;
      if (Math.hypot(dx, dy) < 0.30) {
        r.hit = true; r.burst = 1;
        S.ringsHit++; S.combo++;
        S.bestCombo = Math.max(S.bestCombo, S.combo);
        S.lightLeft = Math.min(S.lightMax, S.lightLeft + 7 + Math.min(5, S.combo));
        S.flash = 0.55;
        chime(S.combo);
      } else {
        S.combo = 0;
        S.lightLeft -= 2.5;
        S.shake = 0.35;
        thud();
      }
    }
  }
  S.rings = S.rings.filter(r => r.z > -0.25);
  S.flash = Math.max(0, S.flash - dt * 1.6);
  S.shake = Math.max(0, S.shake - dt * 1.8);
}

function drawFlight() {
  const p = pal();
  ctx.save();
  if (S.shake > 0) ctx.translate((Math.random() - 0.5) * S.shake * 14, (Math.random() - 0.5) * S.shake * 10);
  drawSky(p);
  // rings first (far to near), terrain, then the plane
  const sorted = [...S.rings].sort((a, b) => b.z - a.z);
  for (const r of sorted) {
    const k = 1 - r.z;                       // 0 far → 1 at plane
    const persp = Math.pow(k, 2.1);
    const x = W / 2 + (r.x - S.px * 0.55) * (140 + persp * 520);
    const y = H * 0.46 + (r.y - S.py * 0.5) * (90 + persp * 330);
    const rad = 16 + persp * 235;
    const alpha = Math.min(1, k * 3) * (r.judged && !r.hit ? Math.max(0, 1 + r.z * 4) : 1);
    drawRing(x, y, rad, alpha, r.burst);
  }
  drawTerrain(p);
  const bob = Math.sin(S.t * 1.7) * 4;
  drawPlane(W / 2 + S.px * 330, H * 0.62 + S.py * 190 + bob, 0.92, S.bank, S.pitch);
  ctx.restore();
  if (S.flash > 0) {
    ctx.fillStyle = `rgba(255,210,150,${S.flash * 0.28})`;
    ctx.fillRect(0, 0, W, H);
  }
  if (S.lightLeft < 18 && S.mode === 'fly') {
    ctx.textAlign = 'center';
    ctx.fillStyle = `rgba(255,180,120,${0.55 + Math.sin(S.t * 5) * 0.35})`;
    ctx.font = '600 20px "Helvetica Neue", Arial, sans-serif';
    ctx.fillText('T H E   L I G H T   I S   G O I N G', W / 2, 92);
  }
  drawHUD();
  if (S.paused) {
    ctx.fillStyle = 'rgba(5,4,20,0.55)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff6e8';
    ctx.font = '200 54px "Helvetica Neue", Arial, sans-serif';
    ctx.fillText('P A U S E D', W / 2, H / 2);
    ctx.font = '400 16px "Helvetica Neue", Arial, sans-serif';
    ctx.fillStyle = 'rgba(255,246,232,0.6)';
    ctx.fillText('arrows / WASD / mouse to steer · shift to boost · M for sound', W / 2, H / 2 + 44);
  }
}

/* ---------- end screen ---------- */
function endFlight(reason) {
  S.mode = 'end';
  S.endReason = reason;
  const score = S.ringsHit * 100 + Math.round(S.dist * 40) + S.bestCombo * 60;
  S.grade = score >= 2600 ? 'S' : score >= 1900 ? 'A' : score >= 1200 ? 'B' : score >= 600 ? 'C' : 'D';
  S.finalScore = score;
}
function drawEnd() {
  S.light = Math.max(0.04, S.light);
  const p = pal();
  drawSky(p);
  drawTerrain(p);
  for (const [x, y, r] of [[430, 470, 84], [560, 420, 56], [652, 388, 38]]) drawRing(x, y, r, 0.8, 0);
  drawPlane(W * 0.30, H * 0.62, 1.15, -0.22, 0);
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(255,246,232,0.6)';
  ctx.font = '600 15px "Helvetica Neue", Arial, sans-serif';
  ctx.fillText('N I G H T   F A L L S', W - 96, 150);
  ctx.fillStyle = '#ffd9a0';
  ctx.font = '200 190px "Helvetica Neue", Arial, sans-serif';
  ctx.fillText(S.grade, W - 96, 340);
  ctx.fillStyle = '#fff6e8';
  ctx.font = '300 30px "Helvetica Neue", Arial, sans-serif';
  ctx.fillText(S.ringsHit + ' rings threaded', W - 96, 420);
  ctx.fillText(S.dist.toFixed(1) + ' km into the dusk', W - 96, 466);
  ctx.font = '400 19px "Helvetica Neue", Arial, sans-serif';
  ctx.fillStyle = 'rgba(255,246,232,0.65)';
  ctx.fillText('score ' + S.finalScore + '   ·   best combo ×' + S.bestCombo + '   ·   ' + ROUTES[routeIdx].name.toLowerCase(), W - 96, 512);
  ctx.textAlign = 'center';
  ctx.font = '400 15px "Helvetica Neue", Arial, sans-serif';
  ctx.fillStyle = 'rgba(255,246,232,0.65)';
  ctx.fillText('PRESS ENTER TO FLY AGAIN', W / 2, H - 36);
}

/* ---------- sound: tiny synth, no assets ---------- */
let AC = null, engineOsc = null, engineGain = null;
function audio() {
  if (AC) return AC;
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    engineOsc = AC.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 58;
    const f = AC.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = 240;
    engineGain = AC.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(f).connect(engineGain).connect(AC.destination);
    engineOsc.start();
  } catch (e) { AC = null; }
  return AC;
}
function chime(combo) {
  if (!audio() || S.muted) return;
  const t = AC.currentTime;
  [523.25, 783.99].forEach((fr, i) => {
    const o = AC.createOscillator(), g = AC.createGain();
    o.type = 'sine';
    o.frequency.value = fr * Math.pow(2, Math.min(combo, 8) / 12);
    g.gain.setValueAtTime(0.0001, t + i * 0.07);
    g.gain.exponentialRampToValueAtTime(0.16, t + i * 0.07 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.07 + 0.7);
    o.connect(g).connect(AC.destination);
    o.start(t + i * 0.07); o.stop(t + i * 0.07 + 0.75);
  });
}
function thud() {
  if (!audio() || S.muted) return;
  const t = AC.currentTime;
  const o = AC.createOscillator(), g = AC.createGain();
  o.type = 'triangle'; o.frequency.setValueAtTime(140, t);
  o.frequency.exponentialRampToValueAtTime(55, t + 0.3);
  g.gain.setValueAtTime(0.14, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
  o.connect(g).connect(AC.destination);
  o.start(t); o.stop(t + 0.4);
}

/* ---------- input ---------- */
addEventListener('keydown', e => {
  keys[e.key] = true;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
  if (e.key === '1' || e.key === '2' || e.key === '3') routeIdx = Number(e.key) - 1;
  if (e.key === 'm' || e.key === 'M') S.muted = !S.muted;
  if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
    if (S.mode === 'fly') S.paused = !S.paused;
  }
  if (e.key === 'Enter' || e.key === ' ') {
    if (S.mode === 'cover' || S.mode === 'end') {
      resetFlight();
      S.mode = 'fly';
      audio();
      if (AC && AC.state === 'suspended') AC.resume();
    }
  }
});
addEventListener('keyup', e => { keys[e.key] = false; });
cv.addEventListener('mousemove', e => {
  const r = cv.getBoundingClientRect();
  mouse = { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H };
});
cv.addEventListener('mouseleave', () => { mouse = null; });
cv.addEventListener('click', () => {
  if (S.mode === 'cover' || S.mode === 'end') {
    resetFlight(); S.mode = 'fly'; audio();
    if (AC && AC.state === 'suspended') AC.resume();
  }
});

/* ---------- screenshot scenes (real renders, deterministic) ---------- */
function setupShot() {
  if (!SHOT) return;
  S.t = 4.2;
  if (SHOT === 'cover') { S.mode = 'cover'; S.light = 0.92; }
  if (SHOT === 'ring') {
    resetFlight(); S.mode = 'fly';
    S.lightLeft = 58; S.light = 58 / 75; S.dist = 6.4;
    S.ringsHit = 7; S.combo = 4; S.bestCombo = 4;
    S.px = -0.18; S.py = -0.05; S.bank = -0.30; S.speed = 228; S.alt = 1270; S.hdg = 267;
    S.rings = [
      { x: -0.18, y: -0.05, z: 0.06, hit: true, burst: 0.9, judged: true },
      { x: 0.22, y: -0.18, z: 0.42, hit: false, burst: 0, judged: false },
      { x: -0.05, y: 0.05, z: 0.68, hit: false, burst: 0, judged: false },
      { x: 0.30, y: -0.02, z: 0.88, hit: false, burst: 0, judged: false },
    ];
    S.flash = 0.4;
  }
  if (SHOT === 'dark') {
    resetFlight(); S.mode = 'fly'; routeIdx = 2;
    S.lightLeft = 16; S.light = 16 / 75; S.dist = 21.8;
    S.ringsHit = 16; S.combo = 6; S.bestCombo = 9;
    S.px = 0.12; S.py = 0.08; S.bank = 0.26; S.speed = 236; S.alt = 1190; S.hdg = 279;
    S.rings = [
      { x: 0.18, y: 0.02, z: 0.30, hit: false, burst: 0, judged: false },
      { x: -0.10, y: -0.14, z: 0.55, hit: false, burst: 0, judged: false },
      { x: 0.25, y: 0.06, z: 0.76, hit: false, burst: 0, judged: false },
      { x: 0.02, y: -0.05, z: 0.92, hit: false, burst: 0, judged: false },
    ];
  }
  if (SHOT === 'end') {
    resetFlight(); S.mode = 'fly';
    S.ringsHit = 18; S.dist = 24.6; S.bestCombo = 9; S.light = 0.05; S.lightLeft = 0;
    endFlight('night');
  }
}
setupShot();

/* ---------- main loop ---------- */
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!SHOT) S.t += dt;
  if (S.mode === 'fly' && !S.paused && !SHOT) updateFlight(dt);
  if (engineGain) {
    const target = (S.mode === 'fly' && !S.muted && !S.paused) ? 0.035 : 0;
    engineGain.gain.value += (target - engineGain.gain.value) * 0.08;
    if (engineOsc) engineOsc.frequency.value = 52 + S.speed * 0.09;
  }
  if (S.mode === 'cover') drawCover();
  else if (S.mode === 'fly') drawFlight();
  else drawEnd();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
