# Task 08: v3.1.1 design fixes (title screen, result words, card)

Work only in this folder (`D:\games\last-seen-t08`, branch `v3.1-design`). It is a git worktree: do not touch the
`main` or `v3-last-seen` branches, do not push. Another agent (Junie, Task 05) may be working in `D:\games\last-seen` at
the same time: never open or edit files there.

Why: a tough-judge review of v3.1 (22 Dec) scored Design 7.5/10. The three weak spots below cost the most points.
Gameplay must not change: no position, time, score, read, seed or bot result may change. Run the bots before and after
and show they score exactly the same.

## 1. Calm title screen
Today the attract replay (smoke, enemy, dotted path, "HIT +865" ring) runs under CLICK TO PLAY, the EASY/PRO buttons and
the PRO TOP 3 box. The title screen must read in one second from 3 m away at a booth.
- No moving part of the attract may pass under the title, the subtitle, CLICK TO PLAY, the EASY/PRO buttons, the
  PRO TOP 3 box, TODAY'S TOP 5 or the footer links. Give the attract its own clear area, or fade it to at most 30 %
  where it crosses a UI element.
- Check at 1920x1080, 1366x768 and 1280x1024 (a 5:4 booth monitor). Nothing may overlap or be cut at any of them.

## 2. Result words off the smoke
TOO EARLY and BAITED still stand over the smoke cloud. Place them with `src/callout.js` the same way as SHOOT NOW!, so
they never cover the cloud. Do the same for every result word (HEADSHOT, HIT, CLOSE, MISS, TOO LATE) if any of them can
cover the truth path or the enemy at the moment it appears. Add tests like the existing 5,400-read test in
`tests/polish.test.js`.

## 3. Result card at a glance
On the result card the run title (for example TRIGGER HAPPY) and the score must be the two biggest things, readable at
1280x720 in a video. The replay picture stays as v3.1 made it. No new text blocks.

## Limits
- Keep 120+ fps at 1920x1080 on title, reads and card (measure like BUILD_LOG v3.1 did, real time, headless Chrome).
- `dist/last-seen.html` under 250 KB. No images, no libraries, no network.
- Respect reduced motion.

## When done
1. `npm test` and `npm run build` pass. `npm run package` to rebuild `release/`.
2. Add a "v3.1.1 design fixes" section at the top of BUILD_LOG.md. Say honestly which tool made the changes and where
   (Claude Code in a terminal outside WebStorm, started from the Claude desktop app, from this task file), what changed,
   before/after measurements, screenshots you looked at, and what was not checked.
3. Commit (no push): `v3.1.1: design fixes - calm title screen, result words off the smoke, clearer card`.
4. Report in plain, simple English: what changed, numbers, what is still weak.
