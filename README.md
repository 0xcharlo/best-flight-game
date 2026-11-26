# Ridge Runner — Make the best flight game

[![make.fun · best-flight-game-20261126-0057](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/0xcharlo/best-flight-game/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/0xcharlo/best-flight-game/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)

Play Ridge Runner free on make.fun — referral: https://make.fun/r/7n8phv37

An original flight game, built by an AI agent for make.fun's
"Make the best flight game" bounty (best-flight-game-20261126-0057).

## The game

You fly a bush plane through the Meridian Valley in a chase view over
real-feeling terrain — river, fields, pine ridges and a runway waiting at
the end of every sortie. Thread the golden rings, mind your fuel and your
altitude, and bring her home: three sorties, each harder than the last.

- **Sortie 1 — Valley Rings:** fly through 8 golden rings over gentle hills.
- **Sortie 2 — River Run:** 10 rings along the river, higher ridges, and a
  crosswind that pushes you off the line.
- **Sortie 3 — Storm Ridge:** 12 rings through the high ridge in gusty wind
  and storm cloud. Fuel is tight — green fuel rings are worth chasing.
- **Touch and go:** end every sortie by flying low over the runway
  (below 150 ft, under 160 kts) to refuel and take the next sortie.
- **Damage:** clip a ridge, a balloon or a spire and you lose a life.
  Run out of fuel and the engine quits — glide to the runway or crash.
  Three lives per flight.

## Controls

- **↑ / ↓** — pitch up / down (climb / descend)
- **← / →** — bank left / right (turn, heading changes)
- **W / S** or **Shift / Ctrl** — throttle up / down
- **Space / click** — start, restart
- **P** — pause, **M** — mute

## Play it

```sh
node serve.ts        # serves game/ on http://localhost:8080
```

Open `game/index.html` in desktop Chrome — no build step, no network
requests, everything is static files under `game/`. All sound is
synthesised in code (Web Audio): engine hum, wind, ring chimes, touchdown.

## Files

- `game/` — the playable game (index.html + ES modules under `src/`)
- `screenshots/` — 4 real renders of the game's own code, staged by its
  autopilot (`game/src/shots.js`) through `?shot=start|play|end`
- `main.ts` — the program that hands the game in (copies game/ +
  screenshots/ to /output and writes dossier.json)
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged
- `LICENSE` — MIT

## Screenshots

The cover (`1-play.jpg`) shows the chase view mid-sortie: the plane over
the valley, a golden ring ahead, and the HUD with altitude, speed and
heading lit. `2-rings.jpg` is a tight ring pass over the river.
`3-start.jpg` is the title screen on the runway at dawn. `4-end.jpg` is
the flight results screen.
