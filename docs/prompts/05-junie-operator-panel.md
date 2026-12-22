# Task 05 (for Junie): operator panel and crash-safe storage

> Works for either version. If the current branch is `v3-last-seen` (LAST SEEN), use these instead of the
> SCOUTED fields below: PRO BENCHMARK = name + TIMING (ms) + READ (px) + SCORE; CSV columns = initials, score,
> timing ms, read px, baited, title, level, date-time; storage prefix `lastseen.` instead of `scouted.v1.`;
> DRILL LENGTH becomes READS PER RUN: 6 / 9 (default 9). Everything else is the same.

Run this in **Junie** inside WebStorm (JetBrains AI Ultimate). Approved plan: DECISIONS.md.
Read first: README.md, DECISIONS.md, BUILD_LOG.md, docs/prompts/03-scouted.md, docs/prompts/04-booth-ready.md,
src/ and tests/. Same hard rules: zero dependencies, offline, logic through update(dt), mouse-first, no logos,
readable from 3 m, do not push.

## What to build: operator panel (booth staff only)
- Open with Ctrl+Shift+O (keyboard) and also by clicking the bottom-left corner 5 times within 3 s
  (works with mouse only). Close with Esc or a big CLOSE button. The game pauses while it is open.
- Everything usable with the mouse. Big buttons.
- Functions:
  1. PRO BENCHMARK: set name (3 letters), AIM / GAME SENSE / DISCIPLINE (0-99) and OVR (auto), and a
     "real pro" vs "sample" switch. Sample is labelled "SAMPLE PRO (placeholder)" everywhere it shows.
  2. CLEAR TODAY'S BOARD: needs a second confirm click. Keeps all-time.
  3. EXPORT CSV: downloads today's and all-time scores (initials, OVR, three ratings, role, tier, date-time).
     No personal data exists, so none is exported.
  4. SOUND on/off. DRILL LENGTH: 20 s / 25 s (default 25).
  5. STATS: sessions today, average session length, abandoned sessions, storage used (KB).
  6. SKIN: CLASSIC / DEBUG MODE (see 4). If you skip DEBUG MODE, hide this row.
- Settings persist in storage (under the scouted.v1. prefix) and survive a reload.

- The panel calls the functions in `src/operator-hooks.js` (record clip, open board window, skin) made in task 04.

## Crash-safe storage
- Write scores after every session. On storage quota errors, prune the oldest all-time entries and retry.
- On corrupt JSON, move it to a `scouted.v1.corrupt-<time>` backup key and start clean.

## Tests (node --test)
- Operator settings persist across reload; clear-today keeps all-time; CSV header + rows with commas and quotes
  escaped; pro row labelled sample vs real everywhere; quota and corrupt-storage recovery; the 5-click corner
  gesture opens the panel only when the 5 clicks are within 3 s; the game is paused while the panel is open.

## Finish
- README: an "Operator panel" section. BUILD_LOG: "v2.2 operator panel" section with the line
  "v2.2 operator panel built by Junie in WebStorm, directed by Mohammed Omair."
- `node --test` and `node build.mjs` pass. Commit (no push): `v2.2: operator panel and crash-safe storage (Junie)`.
