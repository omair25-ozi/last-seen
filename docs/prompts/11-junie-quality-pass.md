# Task 11 (Junie in WebStorm): quality and accessibility pass on v3.3

Run with Junie in WebStorm, on the branch `v3-last-seen` (v3.3 is merged). Do not touch `main`. Do not push.

Goal: make LAST SEEN easier for every fan at a booth to play, and clean, using WebStorm's own tools.
Gameplay must not change: bot scores for 6 and 9 reads must stay exactly the same (rerun the SHA-256 bot check
described in BUILD_LOG "v3.1.1").

## 1. WebStorm inspections
- Run Code > Inspect Code on the whole project with the project's default profile.
- Fix every real problem it finds in `src/`, `tests/` and `booth/` (unused code, possible null use, unreachable
  code, wrong JSDoc). Do not fix by turning inspections off.
- In BUILD_LOG write how many problems were found per kind, how many were fixed, and why any were left.

## 2. Colour-blind safe results
- Result colours must not be the only signal: every result word and every dot on the card replay must also differ by
  shape or label (for example a ring for HIT, a cross for MISS, a dash for TOO EARLY). Check with a red-green
  (deuteranopia) simulation and say how you checked.

## 3. More ways to play
- Keyboard: Space or Enter shoots at the crosshair centre after the mouse has aimed (for people who struggle to click
  at the beat). Touch: a tap on a touch screen works like a click (check with pointer events).
- All buttons on the title screen and in the operator panel reachable with Tab, with a visible focus ring.
- Respect `prefers-reduced-motion` everywhere new code adds motion.

## 4. Second-screen banner before initials
- Today the second screen shows "NEW #1 --- 11,110" while the player is still typing initials (the score is saved
  before the name; see the contest video at about 1:11). Show "NEW #1 - ENTER YOUR INITIALS" (or similar) until the
  initials are saved or skipped, then the initials. Keep crash-safe saving: the score must still be stored at once.
  Add a test.

## 5. Tests and build
- Add tests for each change. `node --test`, `node build.mjs`, `npm run package` pass.
- `dist/last-seen.html` stays under 270 KB (v3.3 is 246.4 KB); say the new size.

## When done
BUILD_LOG section "v3.4 quality pass" with the line "v3.4 quality pass built by Junie in WebStorm, directed by
Mohammed Omair." Commit (no push): `v3.4: quality and accessibility pass (Junie)`.
