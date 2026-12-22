# Task 10: merge the design fixes (v3.1.1) into v3.2 -> v3.3

Branch `v3-last-seen` (this folder) has v3.2 (Junie: operator panel, six-read runs, crash-safe storage, commit f2fc938).
Branch `v3.1-design` (worktree `D:\games\last-seen-t08`, commit 11b0f51) has v3.1.1 (calm title screen, result words off
the smoke, bigger card title and score). Merge `v3.1-design` into `v3-last-seen` here. Do not touch `main`. Do not push.
Do not edit files in `D:\games\last-seen-t08`.

## Rules
- Keep both: every feature and test of v3.2 AND every change and test of v3.1.1. When a file conflicts (likely
  render.js, ui.js, styles.css, index.html, README.md, BUILD_LOG.md, package.json), combine them by hand; never drop a side.
- The operator panel must not cover the title screen layout of v3.1.1, and the six-read mode must use the same result-word
  placement (callout.js) as nine reads.
- Gameplay check: for nine-read runs, bot scores must be the same as v3.1 (compare with the v3.1.1 SHA-256 check in its
  BUILD_LOG section, or rerun it on both branches). If Junie's changes moved nine-read scores, stop and report which
  file did it; do not "fix" it silently.
- `dist/last-seen.html` must stay under 250 KB. No images, libraries or network.
- package.json version 3.3.0.

## When done
1. `npm test`, `npm run build`, `npm run package` pass.
2. Play-check in headless Chrome at 1920x1080: title, one nine-read run, one six-read run, the card, the operator panel
   (open and close it), `?screen=board`. Note fps (say if the graphics chip was busy).
3. Add a "v3.3 merge" section at the top of BUILD_LOG.md: honest about tool and place (Claude Code in a terminal outside
   WebStorm, started from the Claude desktop app), what conflicted and how it was combined, test count, size, fps, what was not checked.
4. Commit (no push): `v3.3: merge design fixes (v3.1.1) with operator panel (v3.2)`.
5. Report in plain, simple English.
