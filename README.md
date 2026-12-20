# DAWN POST — 6 sorties, 18 rings, 7 systems, 95% grade-A-or-better landings over 1,200 simulated approaches — thread the valley rings and grease the grass strip before the light goes

[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/t8pgfjkrvb-pixel/makefun-flight-game-20261220/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/t8pgfjkrvb-pixel/makefun-flight-game-20261220/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

You are the valley's dawn mail pilot. Six villages are waiting for their letters, the
lamps are still lit, and the light is going. Each sortie: thread **3 rings** over a
terraced river valley, drop a mail sack on the village square, then land on the mown
grass strip — where the postmaster grades your touchdown **S / A / B / C** and files a
**WHAT HAPPENED** report on everything you did. Wind, stall, fuel and damage all bite
each other; between sorties you refit exactly one thing and live with it.

![Title](screenshots/1-title.jpg)
![Valley run](screenshots/2-valley-run.jpg)
![Final approach](screenshots/3-final-approach.jpg)
![Sortie report](screenshots/4-sortie-report.jpg)

## How to play

| Control | Action |
|---|---|
| `↑` `↓` / `W` `S` | Pitch (climb bleeds speed, diving buys it back) |
| `←` `→` / `A` `D`, or hold mouse | Bank and turn |
| `Shift` / `Ctrl` | Throttle up / down |
| `Space` | Drop a mail sack (it keeps your speed and drifts with the wind — lead the target) |
| `F` | Village refuel: low over a village (under 80 m), +45 fuel for −150 pts |
| `P` / `R` / `M` / `H` | Pause / restart sortie / mute / help |

A sortie is 3 rings (dead centre pays 500), one village drop (doorstep pays 500), and a
graded landing (up to 1,000), all multiplied by the sortie's pay rate, plus a daylight
bonus. Six sorties — Lower Mill, Stonebridge, Apricot Hollow, High Terrace, Fog Hollow,
Last Light — with rising wind and a shrinking light budget.

## The 7 systems

1. **Flight model** — pitch/roll/throttle with energy trading: climbing bleeds airspeed, controls go mushy when slow, and below 26 m/s the wing stalls and drops the nose.
2. **Wind gusts** — a steady crosswind plus travelling gusts and downdrafts off the terraces; the windsock and HUD read the same field the physics feels.
3. **Fuel** — burn rises with throttle; run dry and you glide. Village refuels cost score, so the tank-versus-points call is yours.
4. **Rings & mail drops** — both scored by accuracy (dead centre / doorstep at the top, river/lost at the bottom); sacks carry forward speed and drift sideways, so leading the target matters.
5. **Landing grader** — sink rate, centreline, touchdown speed and wings level become an S/A/B/C grade, a score, and airframe damage; the live grader card shows your projected grade on final.
6. **Damage & crash investigator** — terrace scrapes and hard arrivals bend the plane; after every sortie the postmaster reconstructs a cause chain (stall time, fuel state, sink peak, rings missed) from the flight recorder.
7. **Dawn campaign** — 6 sorties before dark, pay multipliers rising with the wind, and one refit between sorties: long-range tank, tuned engine, or full repair.

Plus a lit instrument panel (airspeed, altimeter, compass, throttle, fuel, warning lamp
and stall horn), synthesized engine/wind audio, pause/restart/mute/help, and deterministic
`?shot=1..4&seed=7` showcase scenes.

## Measured, not claimed

`node tests/sim.mjs` flies a PD autopilot with noisy "hands" through the real flight
model and wind field on final approach — 200 seeds × all 6 sorties' wind strengths =
**1,200 approaches: 100% landed on the strip, 95% graded A or better** by the same
landing grader the game uses. `node --test tests/logic.test.mjs` asserts the system
invariants (stall behaviour, fuel burn, scoring monotonicity, grader ordering, campaign
totals, autopilot sanity).

## Layout

- `game/index.html` — the page; a 1280×720 canvas, nothing else to load.
- `game/src/main.js` — game states, input, and the hand-rolled Canvas 2D renderer (sky, terraces, river, villages, rings, strip, the plane).
- `game/src/flightModel.js` — plane physics: pitch/roll/throttle, energy trading, stall.
- `game/src/chaseCamera.js` — smoothed follow camera that lags in turns and never fights the pilot.
- `game/src/terrainValley.js` — seeded valley: river, terraced fields, villages, rings, trees, grass strip, ground-height function.
- `game/src/windGust.js` — crosswind + travelling gusts + downdrafts, seeded and sampleable anywhere.
- `game/src/stallWarning.js` — stall/terrain/fuel warning logic behind the lamp, horn and HUD message.
- `game/src/mailDropScoring.js` — ring-pass and mail-drop accuracy scoring, plus sack ballistics.
- `game/src/landingGrader.js` — touchdown sink/centreline/speed/wings → S/A/B/C grade, score, damage, verdict notes.
- `game/src/crashInvestigator.js` — post-sortie WHAT HAPPENED cause chain from the flight recorder.
- `game/src/debriefReport.js` — the postmaster's stamped report card: grade, graded parts, flight data, campaign stamps.
- `game/src/instrumentPanel.js` — lit cockpit strip: round gauges with needles, throttle/fuel bars, warning lamp.
- `game/src/campaignSorties.js` — the 6 sorties (villages, wind, light budget, pay) and the 3 refits.
- `game/src/audioSynth.js` — all sound synthesized: prop engine, wind rush, stall horn, chimes. No audio files.
- `main.ts` / `serve.ts` / `vendor/makefun-game.ts` — entry point that builds the dossier, a tiny static server, and the vendored make.fun library.
- `tests/` — headless autopilot simulation and system invariant tests.
- `screenshots/` — 4 real renders of the running game (`?shot=1..4&seed=7`).

## Run it

```
node serve.ts        # then open http://localhost:8080
```

Or open `game/index.html` directly in a desktop browser. No build step, no assets, and
**zero network requests** — everything is procedural Canvas 2D and WebAudio, so it works
fully offline.

## License

MIT — see `LICENSE`.
