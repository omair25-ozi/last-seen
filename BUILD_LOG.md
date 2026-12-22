# Build log

## v2 SCOUTED: 22 Dec 2026

v2 changes made in WebStorm with Claude Code (terminal), directed by Mohammed Omair.

### What changed

- New game: three 25-second mouse-only drills (FLICK, READ THE SMOKE, HOLD) and a pro-style scouting card
  (AIM, GAME SENSE, DISCIPLINE, OVR, role, tier). The v1 radar game is gone.
- New look, all drawn in code: navy neon arena, orange enemy seen from above, crosshair, muzzle flash, tracer,
  sparks, screen shake, hit-stop, smoke made of layered puffs that burst on reveal. New generated sounds.
- Booth: bot demo on the title screen, 12 s walk-away reset (saves nothing), 20 s card reset, automatic day
  rollover, leaderboard by OVR then points then time, "today you are #N of M".
- Second screen: TODAY board with roles, latest card, NOW PLAYING line, players today, average reaction.
  The crowd heatmap was removed.
- Kept from v1: seeded RNG, event emitter, window sync, storage caps, initials filter, audio engine, bundler,
  dev server. Storage prefix is now `scouted.v1.`.
- Deleted modules: enemy, game, geom, insight, map, players, rounds, scoring. Their tests (determinism, insight,
  players, scoring) were deleted with them. New tests: drills, ratings, bots, app, sync. Rewritten: leaderboard,
  soak, build.

### Choices made where the task left room

- HOLD uses 7 or 8 events. Six events with gaps of at most 2.5 s cannot fill 25 s.
- HOLD: every event starts with the same shadow, real or fake. Shooting that shadow counts as BAITED. A shot with
  nothing there says NO TARGET and lowers DISCIPLINE by the same amount.
- SMOKE: the target is where the enemy is at the moment of the click. After TOO EARLY the read plays on, so the
  player still sees the answer.
- Each player gets a new sequence, so the queue cannot learn the fakes. `?seed=word` gives everyone the same one.
- A click after the first second of the card skips the reveal animation.

### Tests: 41 of 41 pass (Node 24.19, Windows 11)

Bots, 200 seeded sessions each:

| Bot | Mean OVR (min-max) | AIM | GAME SENSE | DISCIPLINE | Target |
|---|---:|---:|---:|---:|---|
| Random clicker | 0.1 (0-1) | 0.1 | 0.0 | 0.5 | below 15 |
| First-timer (420 ms, bites 40%) | 45.2 (32-63) | 41.4 | 43.4 | 50.9 | 40-58 |
| Good gamer (300 ms, bites 15%) | 72.2 (58-82) | 72.1 | 68.7 | 75.7 | 62-78 |
| Pro-like (210 ms, bites 3%) | 91.3 (81-94) | 91.4 | 91.9 | 90.6 | 86-96 |

Soak, 500 full sessions in a row (11.3 hours of play): heap after garbage collection 7.1 MB at the start, 7.5 MB
at session 250, 7.6 MB at the end. Storage 38.9 KB with the 300-row cap reached. No timers created. About 100 of
the 240 allowed effects alive at the peak.

File size: `dist/scouted.html` is 122.4 KB, 18 modules, no external files, no network calls.

### Checked in a real browser (headless Chrome 159, built file opened from `file://`)

- Speed at 1920x1080 on a laptop with integrated AMD Radeon graphics, 9 s of each drill: 141 fps FLICK, 138 fps
  SMOKE, 135 fps HOLD. 9 of 3,728 frames took longer than 25 ms.
- Two windows with real mouse events: two test shots landed 0.2 px from the aim point, right click is ignored, initials
  work with the on-screen letters, and the second screen updated live. No console messages.
- Screenshots looked at: title, drill intros, countdown, all three drills, card, leaderboard and second screen at
  1920x1080; card and second screen also at 1366x768.
- A bot session takes about 81 s up to the card, plus about 4 s of reveal and the time to type initials.

### Not checked

- No real person has played v2. The ratings are tuned only on bots.
- Nobody has listened to the sounds.
- Not tried on a physical second monitor or in full screen.

## v1 prototype: 22 Dec 2026

v1 prototype written on 22 Dec 2026 by Claude Code (Anthropic) directed by Mohammed Omair, outside WebStorm;
main development continues in WebStorm with JetBrains Air.

### What was done

- Designed the core loop from Mohammed's brief: watch, fog, ring, click, reveal. Settled on one unit for
  everything (a 0.25 s "tick"): a radar dot drops every tick while the enemy is visible, and the fog ring has one
  segment per hidden tick, so the rule is "one ring segment = one dot gap".
- Wrote the corridor map (17 nodes, 21 corridors, two relays) with four mirrored variants picked by the daily seed.
- Wrote round generation with a 10-round difficulty ramp (straight line, corners, objective junction,
  footstep-ping junction, sprint and walk tags, two contacts) and rejection rules that keep every round fair.
- Wrote scoring (Gaussian falloff, perfect bonus, streaks, titles), click analysis and the personal insight.
- Wrote the game and booth state machines as pure logic (no DOM, no timers), the canvas renderer, WebAudio synth,
  DOM overlays (HUD, banner, attract, results, initials keyboard, leaderboard tabs), and the second-screen board
  with crowd heatmap and live sync (BroadcastChannel + storage events + polling fallback).
- Wrote a zero-dependency dev server (`serve.mjs`) and a zero-dependency bundler (`build.mjs`) that produces one
  offline file, `dist/last-seen.html`.
- Wrote 42 tests (`node --test "tests/*.test.js"`): determinism, fairness, scoring, simulated players,
  insight, leaderboard, a 500-game soak and the build.

### What was checked, and how

- All 42 tests pass on Node 24.19 / Windows 11. Numbers are in the README.
- Dev version (`index.html` through `serve.mjs`) checked in the Claude desktop browser pane. The pane was hidden,
  so its animation loop was paused; frames were advanced by hand with the debug hook `window.__lastSeen.step()`.
  Checked: attract demo, full games, a late round, initials (including a blocked word), leaderboard tabs, idle
  return to attract, Space to play again, mouse and touch pointer mapping (a tap on the true position scores
  0.00 units off; right-click is ignored). No console errors. Layout measured at 1920x1080, 1366x768 and
  1024x768: no overlay overflows the screen and the HUD prompt never overlaps the HUD sides. Canvas pixels were
  sampled to confirm the enemy, the click marker and the score text are drawn.
- Second screen checked with the built file served over http in two pane tabs: playing in one tab updated the
  other's "NOW PLAYING" ticker, crowd round and click count.
- Built file (`dist/last-seen.html`) opened from `file://` in headless Chrome (fresh temporary profile): the real
  animation loop ran, a full game was played with real pointer events on the canvas (about 50 s with quick reveal
  skips), initials saved, and a second `?screen=board` window on `file://` showed the score and received live
  "NOW PLAYING" updates. No console messages in either window. The build makes zero network requests.

### What was NOT checked yet

- Nobody has looked at the game with human eyes in this session (checks were text, DOM measurements and pixel
  sampling, no screenshots), and the sounds were not listened to (only checked for errors).
- No real players yet: the score titles and difficulty are calibrated against simulated players only.
- Touch was not tested on a real touch screen (pointer events are used, `touch-action: none` is set).

### Next steps (in WebStorm)

- Play-test with real people; tune speeds, tick counts and title thresholds from their scores.
- Visual polish pass on a 1080p booth monitor at 2 m.
- More map layouts.
