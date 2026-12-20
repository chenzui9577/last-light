# LAST LIGHT — Outfly the Sunset

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/chenzui9577/last-light/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/chenzui9577/last-light/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

The sun is going down. Every ring you thread buys back light.
When the light runs out, the flight ends.

![cover](screenshots/1-cover.jpg)

## How to fly

- **Enter** — take off
- **Arrow keys / WASD / mouse** — steer and climb/dive
- **Shift** — boost
- **1 / 2 / 3** — choose route before takeoff: Canyon Dusk, Coastline, Snowline
- **P / Esc** — pause · **M** — sound on/off

You start with 75 seconds of light. The sun sinks in real time and the sky
darkens around you. Thread a glowing ring to win back 7–12 seconds (longer
combos pay more); miss one and the dusk takes 2.5 seconds from you. Rings
come faster the further you fly. When night falls you are graded S/A/B/C/D
on rings threaded, distance into the dusk, and your best combo.

Three routes change the palette and the terrain — canyon ridges, a low
coast, and high snowline peaks — but the rule never changes: outfly the
sunset.

## Run it

Static files, no build step, no network. Serve the folder and open the game:

```
node serve.ts        # then open http://localhost:8080
```

Or open `game/index.html` in any desktop browser. Sound is synthesized
(engine hum, ring chimes, miss thud) — no audio assets.

## Tech

Hand-written canvas 2D, one script (`game/src/main.js`), zero dependencies.
Layered ridge silhouettes, a sinking sun, stars that fade in as the light
dies, and a hairline glass HUD with altitude, speed, heading and rings.

Entered in [make.fun's flight game competition](https://make.fun/bounty/best-flight-game-20261219-1200).

MIT licensed.
