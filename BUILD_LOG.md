# Build log

## v2.1 play-test fixes: 22 Dec 2026

Changes made in WebStorm's terminal (Claude Code), directed by Mohammed Omair after his play-test.

His play-test of v2 gave OVR 31, ROOKIE, and one clear request: "slow the count down".

### What changed

- SMOKE: beats of 0.75 s (was 0.45), 1.4 s to watch the run (was 1.0), 1.0 s to shoot (was 0.7), and a click up to
  0.15 s before NOW counts as on time. Five reads instead of six, so the drill stays within 32 s. Enemies run
  slower, so the hidden distance is about the same.
- FLICK: targets live 2.0 to 1.0 s and measure 60 to 34 px.
- Ratings: new bot `realFirstTimer` with human reaction and mouse travel time (Fitts' law). The other bots now have
  travel time too. The AIM and GAME SENSE curves were adjusted to the targets; DISCIPLINE did not need it.
- Card: "3/5 on time" next to SMOKE ERROR when shots were too early or too late, and a level badge.
- 3-second ghost demos before each drill on the first run. Any click skips one; PLAY AGAIN leaves them out.
- EASY, NORMAL and PRO, with one board per level. Old scores count as NORMAL.
- Graphics: new arena, characters, targets, smoke, 3D countdown, bloom, wipes, card shine, sparks and confetti.
- Sound: new layered effects with room echo, an original 110 BPM loop, limiter, M key for music.

### Choices made where the task left room

- EASY real peeks go from 1.0 to 0.7 s; the task only gave the 1.0 s.
- In HOLD some real peeks have footsteps too, so the sound alone never gives a fake away.
- Buttons say "EASY slower" and "PRO faster", so nobody has to guess.
- The leaderboard keeps the top 20 of every level and day, so a busy NORMAL board cannot push out EASY or PRO.

### Tests: 58 of 58 pass (Node 24, Windows 11)

Bots, 200 seeded sessions each. The targets are for NORMAL:

| Level | Bot | Mean OVR (min-max) | AIM | GAME SENSE | DISCIPLINE | Target |
|---|---|---:|---:|---:|---:|---|
| NORMAL | random | 0.1 (0-2) | 0.2 | 0.0 | 0.5 | below 15 |
| NORMAL | realFirstTimer | 46.3 (30-60) | 45.2 | 43.7 | 50.2 | 40-55 |
| NORMAL | good | 72.4 (54-82) | 69.2 | 71.6 | 76.5 | 62-78 |
| NORMAL | pro | 91.0 (79-94) | 90.6 | 91.9 | 90.4 | 86-96 |
| EASY | random | 0.2 (0-1) | 0.4 | 0.0 | 0.7 | |
| EASY | realFirstTimer | 43.8 (32-55) | 43.0 | 38.8 | 49.4 | |
| EASY | good | 64.0 (51-71) | 62.8 | 63.9 | 65.2 | |
| EASY | pro | 78.4 (69-81) | 79.6 | 78.4 | 77.3 | |
| PRO | random | 0.1 (0-1) | 0.1 | 0.0 | 0.3 | |
| PRO | realFirstTimer | 41.2 (24-65) | 32.0 | 45.7 | 45.8 | |
| PRO | good | 75.3 (54-87) | 67.5 | 76.8 | 81.5 | |
| PRO | pro | 96.9 (86-99) | 95.8 | 97.7 | 97.3 | |

EASY scores a little low for strong players (a "good" bot gets 64 on EASY and 72 on NORMAL): the x0.85 takes away more
than the easier drills give back.

Soak, 500 full sessions in a row on mixed levels (12.9 hours of play): heap after garbage collection 7.7 MB at the start, 8.1 MB
at session 250, 8.2 MB at the end.
Storage 42.5 KB with the 300-row cap reached, no timers created, at most 84 of 240 effects alive.

First run with all demos: 93.5 s on NORMAL (95.7 EASY, 91.4 PRO) up to the card. PLAY AGAIN is about 11 s shorter.

File size: `dist/scouted.html` is 169.1 KB, 23 modules, no external files, no network calls.

### Checked in a real browser (headless Chrome, built file opened from `file://`)

- Speed at 1920x1080 on the same laptop as v2 (integrated AMD Radeon), 11 s of each drill and 6 s of the card:

| | FLICK | SMOKE | HOLD | Card reveal |
|---|---:|---:|---:|---:|
| v2 | 141 fps | 138 fps | 135 fps | not measured |
| v2.1 | 128 fps | 129 fps | 132 fps | 138 fps |

  15 of 5,104 frames took longer than 25 ms. The first version of the new smoke ran at 103 fps, so the smoke is now
  drawn at half size and the bloom in one pass. Before the half-size change, one run that probably overlapped
  the test suite fell to 83 fps in SMOKE, so close other heavy programs on the booth laptop.
- Two windows with real mouse events at 1366x768: the PRO button starts PRO and is not a shot, a click skips a
  demo, two FLICK shots landed 0.2 px from the aim point, 4/5 on time shown correctly, the score went to the PRO
  board and the PRO TOP 3 box on the second screen, M mutes the music. No console messages.
- Sound: every effect and the music were rendered offline and measured. The loudest mix (rapid fire over music)
  peaks at 0.94 of full scale, so nothing clips.
- Screenshots looked at: title, intro, all three demos, all three drills, wipe, card, boards, second screen.

### Not checked

- No real person has played v2.1. The ratings are still tuned only on bots.
- Nobody has listened to the new sounds or music; only their levels were measured.
- Not tried on another laptop, a physical second monitor, a touchpad or in full screen.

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
