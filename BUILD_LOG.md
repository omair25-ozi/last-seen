# Build log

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
