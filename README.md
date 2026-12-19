# Skyward Post — 24 islands · 12 airfields · 36 missions · 8 aircraft · 12 weathers · 6 modes

![make.fun](https://make.fun/badge/best-flight-game-20261219-1200.svg)
![rank](https://make.fun/badge/best-flight-game-20261219-1200/kansudo/best-flight-game-20261219-1200/rank.svg)
![reward](https://make.fun/badge/best-flight-game-20261219-1200/kansudo/best-flight-game-20261219-1200/reward.svg)

**24 islands · 12 airfields · 36 missions · 8 aircraft · 12 weathers · 6 modes · 16 cargo types.**

An entry for the make.fun bounty [Make the best flight game](https://make.fun/bounty/best-flight-game-20261219-1200).

You are the archipelago's mail pilot. Take off behind your plane in chase view, thread the gold rings over a teal sea, watch the lit gauges — altitude, speed, heading, fuel, artificial horizon — and grease the landing on a lit island runway before the weather or the tank beats you.

## What's inside

- **24 named islands, 12 with airfields**: villages, lighthouses with sweeping beams, runway threshold lights that chase you in, and a chart (minimap) with every island, ring and your heading.
- **36 missions** in 6 kinds — delivery, ring threading, landing school hops, storm runs, night mail, and low cargo drops (B) — each with its own cargo from **16 types** (love letters to very loud baby chicks — weight burns fuel and raises the stall speed, fragile loads punish hard arrivals), weather, a par time and a reward paid on delivery.
- **8 aircraft** from the forgiving Kestrel Mailplane to the Phoenix Nightliner, unlocked with logbook stars; each really differs in cruise, stall speed, climb, turn, fuel and hull.
- **12 weathers** that actually fly the plane: storm wind drifts you off course, thermals lift you, fog and rain close in, night lights the villages and runways.
- **6 modes**: Campaign Post, Free Flight (land at any of the 12 airfields, refuel, take off again — the Heron even splash-lands on the sea), Ring Trial (miss a ring and the route pays nothing), Landing School, Storm Run, Night Mail.
- **A flight model with consequences**: throttle discipline, banked turns, stall warning and shake, gear (G) and flaps (F), fuel burn and engine-out glides, storm hull wear, belly landings, sea ditches, and graded touchdowns with 1–3 stars.
- Synthesised WebAudio engine, wind, ring chimes and landing fanfare (no audio files), keyboard + mouse-drag steering, progress in `localStorage`.

## Controls

**W/S** throttle · **←/→ or A/D** bank · **↑/↓** pitch · **G** gear · **F** flaps · **B** drop cargo · drag the mouse to steer. Land aligned, gear down, sink rate gentle, speed low — the HUD tells you all four.

## Play

Serve this folder with any static HTTP server and open `game/index.html` through it in a desktop browser — for example `python3 -m http.server` from the repository root, then visit `http://localhost:8000/game/`. The game is built from ES modules, which browsers refuse to load from `file://`, so opening the file directly will not work; once served it plays fully offline from its own files, keyboard and mouse, with no network request beyond the local server.

## Layout (one file, one role)

- `game/index.html` + `game/src/style.css` — page and stamped-paper post-office panels
- `game/src/data.js` — aircraft, weathers, cargo, modes, density line
- `game/src/world.js` — deterministic archipelago and the 36-mission schedule
- `game/src/flight.js` — flight model: stall, fuel, rings, drops, landings, crashes
- `game/src/render.js` — chase-view projection, islands, runways, mailplane, lit instruments, HUD, chart
- `game/src/input.js` — keyboard and mouse-drag steering
- `game/src/audio.js` — synthesised engine, wind and chimes
- `game/src/main.js` — title / flight / result screens and screenshot staging (`?shot=cover|flight|mission|end`)
- `tests/skyward-post.test.mjs` — 248 checks: claimed density is real, every mode/weather/aircraft occurs, ring/drop/landing/crash/fuel/stall behaviour, planning simulation purity
- `main.ts` + `vendor/makefun-game.ts` — hands `game/` and `screenshots/` in with the dossier
