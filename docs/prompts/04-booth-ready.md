# Task 04: booth-ready SCOUTED (one-click booth start, clip recorder, soak proof, web package, JetBrains proof)

Run this in Claude Code (best: a JetBrains Air session in WebStorm; if it was started elsewhere, say so). Approved plan: DECISIONS.md and
D:\games\research\WINNING PLAN.md. Task 03 (v2) and Task 03b (v2.1) are already committed.

Read first: DECISIONS.md, BUILD_LOG.md (v2 section), README.md, docs/prompts/03-scouted.md, src/, tests/.
Same hard rules as task 03: zero dependencies, offline, deterministic logic through update(dt), no IP,
no logos, mouse-first, readable from 3 m, 60 fps, do not push.

The contest brief says the game must "reset cleanly between players" and "remain responsive during sustained
use", and calls an offline second-screen leaderboard "a massive plus". The Cloud9 events manager is a judge.
This task proves those points so they can be shown in the video.


## 0. Small fixes from Omair's play-test 2 (22 Dec 2026, EASY, OVR 50 SHOT CALLER)
- On the card, the initials spot shows "???" before initials are typed. Players read it as a bug. Show "_ _ _"
  with a small "TYPE YOUR INITIALS" hint instead (both screens).
- EASY under-rates players: in the v2.1 bot table a "good" bot gets 64 on EASY but 72 on NORMAL. Tune the EASY
  multiplier (now x0.85) so the same bot gets about the same OVR on EASY and NORMAL (within 3 points). Same check
  for PRO (x1.1). Update the tests and the BUILD_LOG bot table.

## 1. Operator panel
Built separately by Junie (task docs/prompts/05-junie-operator-panel.md), because the Devpost form asks how much Junie was used. Do NOT build the operator panel here. Where this task needs a panel button (REC CLIP, open leaderboard window, skin switch), expose a small function in `src/operator-hooks.js` (e.g. `startRecording()`, `openBoardWindow()`, `setSkin(name)`) that the panel will call, and make each one reachable by a keyboard shortcut for now: Ctrl+Shift+R record, Ctrl+Shift+B board window, Ctrl+Shift+K skin.

## 2. One-click booth start (Windows)
- `booth/start-booth.bat`: double-click opens the built game in Chrome (fallback Edge) as an app window,
  full screen, on monitor 1, and the leaderboard (`?screen=board`) full screen on monitor 2. Both windows must
  share one browser profile (a dedicated `--user-data-dir` under `booth/profile`, gitignored) so storage and
  BroadcastChannel sync work. If only one monitor exists, open the board as a second window the staff can drag.
- `booth/README-BOOTH.md`: 8 short steps for booth staff (set up, start, reset, export scores, end of day).
- The game must also still work by opening the single dist file directly.

## 3. Proof of sustained use (for the README and video)
- Browser autobot: `?autobot=N` (default 1000) plays N full sessions with bot input at the fastest stable
  speed (logic time-scaled, rendering still on), through attract -> 3 drills -> card -> initials ->
  leaderboard -> attract. Every 50 sessions log: FPS avg/min, JS heap MB (performance.memory where available),
  DOM node count, storage KB, listener count if you track them. Show a small live chart overlay.
  At the end show a summary and a "Download soak-report.json" button.
- Node soak test raised to 1000 sessions (keep it under ~60 s; if slower, keep 500 in the default test run
  and add `npm run soak` for 1000).
- `tools/soak-chart.mjs`: turns soak-report.json into `docs/soak-chart.svg` (heap MB and FPS vs session count)
  with no dependencies. Run it on a real browser report if one exists in `docs/`, else on the Node run.
- Crash safety is done in the Junie task, not here.

## 4. DEBUG MODE skin (stretch, do it last, skip if it risks quality)
- Same drills, JetBrains-developer flavour, original art only, no logos: targets are bugs, the enemy is a
  scuttling bug, smoke is "fog of code" (drifting faded code-like glyphs), colours a purple-pink-orange
  gradient. Card roles renamed: ENTRY FRAGGER -> HOTFIXER, SHOT CALLER -> ARCHITECT, ANCHOR -> CODE REVIEWER,
  FLEX -> FULL STACK. Scores and leaderboard shared.

## 4a. Built-in clip recorder (for the contest video)
- Operator panel button "REC CLIP" and URL flag `?rec=1`: records the game canvas plus the game's own WebAudio
  sound with `canvas.captureStream(60)` + a `MediaStreamAudioDestinationNode` + `MediaRecorder`
  (vp9/opus webm, fall back to vp8). A small red dot shows while recording (not drawn into the recording).
  Stop with the same button or Ctrl+Shift+R; the file downloads as `scouted-clip-<time>.webm`.
- Works for the board screen too (`?screen=board&rec=1`), video only.
- Must not change game timing or slow it below 60 fps. No test needed beyond "recorder module loads and
  does nothing when MediaRecorder is missing" in Node.

## 4b. Web release package
- `npm run package` (plain Node script, no dependencies) creates:
  - `release/web/index.html`: the single-file build, renamed for itch.io and GitHub Pages;
  - `release/scouted-web.zip` with `index.html` at the zip root (itch.io needs this). Use a small zip writer
    in the script (store or deflate with node:zlib); do not add packages.
- The web build must work when embedded in an iframe (itch.io) and at a GitHub Pages sub-path.
  The second screen opens from a small "Booth: open leaderboard window" link in the operator panel.
- `release/` is gitignored except a `release/README.md` explaining how to make it.

## 5. Make the JetBrains work visible
- `.gitignore`: commit the shared `.idea` files (project settings, run configurations, code style), keep
  per-user files ignored (workspace.xml, usage.statistics.xml, shelf/, tasks.xml, dataSources.local.xml).
- Add WebStorm run configurations in `.idea/runConfigurations/`: "Tests" (node --test), "Build"
  (node build.mjs), "Serve" (node serve.mjs 5173), "Soak" (npm run soak).
- `docs/JETBRAINS.md`: honest table of which JetBrains tool did what. Fill in what you know from the repo
  (task files in docs/prompts/, BUILD_LOG). Leave clearly marked [OMAIR TO CONFIRM] rows for Air sessions,
  Junie work and screenshots. Do not invent anything.

## Tests
- All existing tests pass. New: autobot completes N sessions in Node with the same flow; operator hooks exist
  and are safe to call twice; packaging makes a zip with index.html at the root; DEBUG MODE (if built) changes
  only visuals and names.

## Finish
- README: add "Booth setup" (two screens, start-booth.bat, operator panel) and the soak chart.
- BUILD_LOG: "v2.2 booth-ready" section with numbers (soak results, file size), and the line
  "v2.2 changes made with Claude Code in <say honestly where: a JetBrains Air session in WebStorm, WebStorm's terminal, or a terminal outside WebStorm>, directed by Mohammed Omair."
- `node --test` and `node build.mjs` pass. Commit (no push):
  `v2.2: booth-ready - one-click booth start, clip recorder, soak proof, web package`.
- Final message: list anything skipped or unsure.
