# Build log

## Contest video for v3.6: 26 Dec 2026

Made with Claude Code in the Claude desktop app, outside WebStorm, while Omair was away. He has not seen it yet. Not uploaded anywhere.

- New scenes, 17 s: the code on the card, the upright phone with the score to beat, the end of the duel, the result. New end card with a code
  that starts the clouds of the `pro` clip. `video/README.md` says which clip comes from which version.
- The duel in the film is a real run of the game, played by a simulated pro: 12,624 against 12,544. For the film 160 simulated runs were tried on
  these clouds first; 8 of them beat the booth run, and one of those was recorded. So the win is real, but picked.
- The phone is a drawing around a phone-sized browser window. No real phone was filmed.
- The game was not changed.

Checks: 2:54 long, 1920 x 1080, 60 fps, -16.1 LUFS, peak -2.2 dBFS, no black gap or silence. Both codes were read with OpenCV from frames of the
finished film, also at 854 x 480. `node --test`: 138 tests passed. Not checked: the sound by ear, a real camera on a real screen.

## v3.6 after a cold review: 25 Dec 2026, evening

Made with Claude Code in the Claude desktop app, outside WebStorm, on the same branch. A second Claude agent that had not built v3.6 got it with
the order to break it (about 30 runs in real Chrome). It gave the take-home part 6.5 to 7.5 out of 10. What it found, and what was done:

| Found in v3.6 | Now |
|---|---|
| An upright phone that cannot go full screen (an iPhone, a locked rotation) never got past TURN YOUR PHONE | An own upright start screen with the score to beat; the game turns its picture itself (`src/fit.js`) |
| With `?seed=finals` the QR code gave the tournament clouds to everybody in the queue | No code while a seed is fixed, on both screens |
| The loser read "2,978 MORE BEATS OMR", but the button started other clouds | REMATCH on the same clouds. The card says "Try 2" |
| A phone never got back to EASY and PRO, and had no sound button | NEW GAME leads to the title; SOUND on the title |
| The next visitor could take over the run of somebody who had left | Esc, and STOP RUN in the staff panel |
| The second click of a double click on SAVE copied the link | The code sleeps for 0.6 s, like PLAY AGAIN |
| The NEW #1 banner covered the code on the second screen for 9 s | It covers only the list. The code is a third bigger (306 px instead of 225; on the card 288) |
| After SAVE the second screen showed "---" for up to 1.4 s | The row travels with the message; the stored one takes over when it arrives |
| WWW did not fit in three places | Long words get smaller |
| "A new sequence for each player" was not true for the first run of a day: it was the same on every machine | Three random letters in every seed |
| Initials and score went to the web server as part of the address | They stand behind the `#`, which stays in the browser |
| On a phone the letters covered the result after 0.6 s | They wait 2.4 s longer, or for a tap |

Checks: `node --test`: 138 tests passed, 6 of them new. Whole duels with simulated taps on an upright phone without full screen (390 x 844 and
375 x 600: start screen, a tap on the enemy is a hit, letters, share, rematch, new game) and on a wide one (667 x 375 and 915 x 412). The codes
on the card and on the second screen were read with OpenCV from screenshots at 1920 px and at 60 percent of that size.
Not checked: a real phone, a real camera, sound on a phone. The game is not online in this version. (It went online on 27 Dec 2026.)

## v3.6 TAKE IT HOME: 25 Dec 2026

Made with Claude Code in the Claude desktop app, outside WebStorm, on the branch `v3.6-take-home`. Claude chose and built it while Omair was
away, because the 2025 winner had a card to take home and this game had none. Omair has not played it yet; it goes online only if he says so.

- A saved run becomes a QR code on the card and on the second screen. The link starts the same clouds with one name to beat.
- After such a duel the card says who won, shows both names and offers to send the same clouds on. The run after it has fresh clouds.
- The QR encoder is new code (`src/qr.js`): byte mode, level M, versions 1 to 10. A link needs version 5, 37 x 37 squares.
- With a code on the card the list beside it shows six places instead of ten; a run further down takes the last line with its real place.
- Phone view: big letters, TURN YOUR PHONE, full screen where the browser allows it, no time limit on the card.
- Small fault from before, fixed: rows in the list beside the card stuck out 16 px.

### Checks

- `node --test`: 132 tests passed, 10 of them new in `tests/duel.test.js`.
- QR codes for every length from 1 to 213 bytes were read back with OpenCV's reader: 210 at once, the other 3 after giving it the corners
  (its corner search failed, the content was right). The codes in screenshots of the card (1920, 1366 and 1280 px wide) and of the
  second screen (1920 and 1280) were read too; the one at 1280 on the card only after enlarging and softening the picture.
- A whole duel was played with simulated taps at 844 x 390 and 667 x 375. Letter keys are 52 x 44 px there (27 x 29 before).
- Soak in Node: 500 sessions, heap 8.2 MB at the start and 8.9 MB at the end, storage 61.5 KB with 300 rows (each row now keeps its seed).

### Not checked

- No real phone, no real camera, no iPhone.
- The link works only after this version is online: the public page still runs v3.5.1.

## v3.5.1 after a cold review: 24 Dec 2026

Made with Claude Code in the Claude desktop app, outside WebStorm. A second Claude agent that had not built the game got v3.5 with the
order to judge it like a strict stranger and to break it. Its score was 7.0 out of 10. What it found, and what was done:

| Found in v3.5 | v3.5.1 |
|---|---|
| The second screen showed score and title while the card was still counting them up | It waits for the card. Until then the run keeps its live row |
| NEW #1 stayed on the second screen when the player skipped or walked away, and could cover the next run | It goes at once, and at the latest with the first points of the next run |
| A skipped run took a place on the board as "---", so the card could say #1 while the list said 2 | Only runs with a name stand on a board. The player's own run is still marked in the list beside the card |
| A double click on SAVE started a new run | PLAY AGAIN sleeps for 0.6 s after SAVE |
| On an upright screen the browser's own colours showed above and below the floor | The floor fades into the dark |
| CLEAR TODAY'S BOARD left the old places and names to beat | Both start again |
| After midnight, or after a change to 6 reads, the title kept the old top five until somebody played | It changes by itself |
| EASY and PRO runs never appeared live on the second screen | The list follows the level being played |
| In the demo SHOOT NOW! was visible for two frames, because the ghost shoots right on time | It stays for 0.6 s. The count and its ring no longer slide under the bar |
| "Follow the rings" on the wave 2 card was wrong for enemies that brake | THEY TURN OR STOP. RING = TURN |
| PLAY AGAIN was the only way on, so the next person got the same level and no demo | NEXT PLAYER beside it goes back to the title |
| Full storage could drop the best run of all time | The best run of every board and the newest run are dropped last |
| Small: "1 decoys", WWW ran into the title, LATE BLOOMER quoted points nobody had seen, no reads column in the CSV | Fixed |

Also new: Enter starts a run on the title and plays again on the card, so a whole visit works from the keyboard.

### Checks

- `node --test`: 122 tests passed. 11 new ones in `tests/board.test.js` run a real game and a real second screen together; one old
  test was replaced by them, and 6 older ones were changed for the new rules.
- Soak: 500 sessions drawn in Chrome, 14.6 hours of play, 0 errors, heap 3 MB at session 100 and 3.3 MB at session 500,
  slowest second 64 fps.
- Looked at in headless Chrome: demo, wave 2 card, card with WWW, an upright 1080x1920 screen, and the second screen before the
  reveal, after it and after a skip. No errors in the console.
- `dist/last-seen.html`: 243.1 KB (limit 250).

### Not checked, and known

- No real person has played v3.5.1 yet, and nobody has listened to the new sounds.
- Not tried on a real touch screen or on two real monitors since v3.5.

## v3.5 CLOUD 9: 24 Dec 2026

Made with Claude Code in the Claude desktop app, outside WebStorm. Before it, v3.4.1 was played again and judged screen by screen as a
strict stranger. These were the weak points, and what was done about them:

| Weak point in v3.4.1 | v3.5 |
|---|---|
| Read 9 felt like read 4: the run just stopped | The last cloud is **CLOUD 9**: its own card, a sky blue cloud, a heartbeat under the count, double points |
| MISS still paid about 500 points | A MISS pays 0 and says how far off it was: 150 PX OFF |
| The first trick of wave 2 felt unfair, nobody had said that they turn | One short line on the wave cards: NOW THEY TURN: FOLLOW THE RINGS / DECOYS! DON'T TAKE THE BAIT |
| Nothing to chase during a run | The bar names the next player to beat on today's board, then PASSED KAI!, then YOU ARE #1 |
| The second screen only said WAVE 2 during a run | The run being played climbs the leaderboard as a live row |
| The lower half of the card was empty for three seconds | The replay calls out every read while the score grows, and the title lands at the end. Bigger marks |
| Six-read and nine-read runs shared one board | Separate boards, ranks and names to beat |
| After the initials there was no reason to play again | 1,485 MORE BEATS ZED above PLAY AGAIN |

### Scores change on purpose

The bot fingerprints of v3.1 to v3.4.1 no longer hold. 200 seeded runs each, mean score as % of the best possible 13,000 (was 11,500):

| Bot | EASY | NORMAL | PRO | NORMAL target |
|---|---:|---:|---:|---|
| random | 0.2 | 0.1 | 0.1 | below 10 |
| realFirstTimer | 32.6 | 31.7 | 31.2 | 28-45 (was 35-50) |
| good | 58.4 | 58.2 | 58.5 | 55-75 (was 60-75) |
| pro | 87.3 | 88.7 | 90.1 | 85-95 |

Two targets were lowered, because a MISS pays nothing now. Clicking at random is worth nothing at all, and the distance between a
first-timer, a good player and a pro is larger than before. The last cloud brings 11 to 21% of a score.

### Checks

- `node --test`: 112 tests passed (105 before, 7 new in `tests/finale.test.js`; 6 older ones were changed for the new rules).
- Soak: 500 sessions, 11.2 hours of play in one go, heap 8.1 MB at the start and 8.8 MB at the end.
- Played in headless Chrome: a full run on two seeds, a six-read run at 1280x720, the second screen, DEBUG MODE. No errors in the console.
- Looking at the pictures found three faults the tests did not: LAST CLOUD was wider than the screen, NOBODY YET. YOU? ran out of
  its box on the second screen, and the second screen said LAST CLOUD in a nine-read run. All fixed.
- The longest possible run was 0.2 s over the booth limit with cards of 2.4 s, so the cards are 2.2 s and the limit stayed.
- `dist/last-seen.html`: 238.1 KB (limit 250).

### Not checked, and known

- No real person has played v3.5 yet, and nobody has listened to the new sounds.
- Scores saved with v3.4.1 on the same computer stay on the board although the scale is new. CLEAR TODAY'S BOARD removes today's.

## v3.4.1 check by eye: 23 Dec 2026

Made with Claude Code outside WebStorm, after Junie's v3.4 pass. Junie's log says that no visual check in a browser was
possible, so v3.4 was played in one: a full run with the keyboard only, taps, the initials, the replay, the operator panel,
the CSV file and the second screen.

- Fixed: "ENTER YOUR INITIALS" on the second screen was drawn in the size meant for three letters. It broke into three
  lines and covered the leaderboard. It is now one line inside the banner.
- Fixed: the banner stayed for up to 45 seconds when staff cleared the board while a player was typing. It now goes at once.
- Fixed: a score of 0 on an empty board no longer gets a NEW #1 banner.
- The built file was 31 bytes under its own 250 KB test limit. The limit stays; the build now leaves whole-line code
  comments out of the download (they are all still in `src/`). `dist/last-seen.html`: 228.9 KB, web zip 68.2 KB.
- `node --test`: 105 tests passed. Both bot score fingerprints (6 and 9 reads, 2,400 runs each) are unchanged.
- Not checked: a real phone or touch screen (taps were simulated) and a real screen reader.

## v3.4 quality pass: 23 Dec 2026

v3.4 quality pass built by Junie in WebStorm, directed by Mohammed Omair.

### What changed

- Added Space/Enter shooting after mouse aim, primary touch-pointer input, visible keyboard focus rings, and explicit accessible names for the three numeric benchmark fields. No new motion was added; the existing `prefers-reduced-motion` rules remain in place.
- Every replay result now has its own marker shape as well as a legend label: star, ring, triangle, cross, horizontal dash, vertical dash, or diamond. The existing result words and color palette remain unchanged.
- The second-screen NEW #1 banner now shows an initials prompt while a new anonymous score is being named, then updates on save or score-specific skip. Scores are still persisted anonymously immediately.
- Leaderboard rows retain the title text shown when the score was saved; CSV keeps UTC and adds an ISO local timestamp with its offset. The clear-today confirmation label resets at expiry.
- Inspection cleanups cache repeated DOM lookups, remove an unused callback parameter, add the generic font fallback, and remove redundant closing-brace escapes from the bundler's import/export expressions.

### Colour-blind check

- Simulated full-severity deuteranopia by linearizing the `BAND_COLOR` sRGB values and applying the Machado 2009 matrix. Swatch outputs: HEAD `#FFC37A` → `#E6D47C`, HIT `#7BE3B0` → `#D1CAB3`, CLOSE `#9BE4FF` → `#C5D4FF`, MISS/LATE `#8FA3C8` → `#91A0C7`, EARLY `#FF4D5E` → `#AB9D59`, and BAITED `#FF5FD2` → `#99A7CE`.
- The transformed colors can converge, so the replay does not rely on hue: all seven outcomes have distinct geometric marks and text labels in the legend. This was a numerical color simulation, not a browser screenshot or a human color-vision assessment.

### WebStorm default-profile inspections

The whole project inspection covered 29 source modules, 15 test files, the three booth files, build/tool scripts, `index.html` and `styles.css`. The initial scan found 104 items; nine concrete warnings were fixed. A post-fix scan reports 95 remaining items:

| Inspection kind | Found | Fixed | Left | Why any remain |
|---|---:|---:|---:|---|
| Repeated DOM lookup (`JSJQueryEfficiency`) | 5 | 5 | 0 | Cached the repeated banner, live-status and recorder nodes. |
| Unused callback parameter (`JSUnusedLocalSymbols`) | 1 | 1 | 0 | Removed the unused `Array.from` map index. |
| Missing generic font fallback | 1 | 1 | 0 | Added `sans-serif` after the project font stack. |
| Redundant regex escapes | 2 | 2 | 0 | Removed unnecessary escapes before literal closing braces. |
| Bitwise operator (`JSBitwiseOperatorUsage`) | 1 | 0 | 1 | CRC32's ZIP checksum intentionally uses bitwise polynomial operations. |
| CSS function (`CssInvalidFunction`) | 1 | 0 | 1 | WebStorm flags the valid `polygon(evenodd, …)` fill-rule used for the card cutout. |
| Weak signature inference (`JSCheckFunctionSignatures`) | 57 | 0 | 57 | The default JavaScript model narrows mutable `null` defaults and callback parameters; the flagged calls are supported and exercised by tests. |
| Weak unresolved references (`JSUnresolvedReference`) | 36 | 0 | 36 | Mostly Node globals (`process`, `Buffer`) without Node typings, plus inferred array lengths and test event methods. |
| **Total** | **104** | **9** | **95** | No inspection was disabled. |

### Verification

- `node --test`: 105 tests passed, including the 500-session soak (8.7 MB ending heap; no timers or exceptions).
- Deterministic bot report SHA-256 checks: all 2,400 reports for each read count match unmodified `d446e26`; 6 reads `21539d0d374a349037a890d9959c853c79603278e30c6c6edeb1e73ac0c90a89`, 9 reads `81f68f7ecdc0dfc4aee149bcefed8cef09f9bfeb5fee916c93191754b6009cef`.
- `node build.mjs`: `dist\last-seen.html` is 250.0 KB with 29 modules, below the 270 KB limit.
- `npm run package`: succeeded; `release\web\index.html` is 250.0 KB and `release\last-seen-web.zip` is 77.5 KB.
- Keyboard, pointer, banner, labels, CSV and timeout behavior are covered by automated tests. No physical touch device, screen reader or manual browser visual pass was available; the deuteranopia check above is numerical.

## v3.3 merge: 22 Dec 2026

v3.3 merge made with Claude Code (Claude Opus 5.6) in a terminal outside WebStorm (started from the Claude desktop app), from task file 10.
It joins two pieces of work: v3.2 (operator panel, built by Junie in WebStorm) and v3.1.1 (design fixes, Claude Code). Branch
`v3.1-design` was merged into `v3-last-seen`; `main` was not touched and nothing was pushed.

### What conflicted and how it was combined

- **`src/ui.js`, the card:** the layout of v3.1.1 (big title, big score, initials in the bottom line) with the benchmark line of v3.2 (TIMING, READ
  and SCORE of the benchmark, not only its score).
- **`styles.css`, the card:** the rules of v3.1.1. The benchmark line keeps the 23 px of v3.2.
- **One change made by hand after the merge:** in one row, the longer benchmark line pushed the rank about 100 px past the end of the card's bottom
  line, over the edge of the card. The benchmark now stands on two lines, so all of it fits. No text was dropped.
- **`BUILD_LOG.md`:** both sections kept.
- `render.js`, `index.html` and `README.md` merged without a conflict. `package.json` is 3.3.0 and the README says 3.3.
- Operator panel: hidden until it is opened, so the title screen is the one of v3.1.1. While it is open it lies over the whole screen and the
  game stands still.
- Six-read runs use the same `callout.js` as nine reads. No second set of rules.

### Checks

- **Nine-read scores have not moved.** 200 seeds x 4 bots x 3 levels (2,400 runs), 600 PRO BOT lines and all their reads give the same SHA-256 in v3.1,
  v3.1.1, v3.2 and v3.3. The two fields that v3.2 added to the report (`readsPerWave`, `decoys`) were left out of the comparison.
- **Tests: 100 of 100 pass** (Node 24, Windows 11): 95 from v3.2, 4 more from v3.1.1, and 1 new one (every word in 3,600 six-read reads stays off
  the smoke or the truth). The Node soak of 500 sessions is one of them: 8.7 MB heap at the end.
- **Size:** `dist/last-seen.html` 246.4 KB, 29 modules (limit 250, so 3.6 KB are left). Web zip 76.5 KB. The page loaded nothing but itself.
- **Play-check** in headless Chrome 159 at 1920x1080 with real mouse and key events: title, one nine-read run, one six-read run, both cards with
  initials saved, the operator panel, `?screen=board`. No errors. Between them the runs showed all seven result words.
- **Operator panel:** opened with Ctrl+Shift+O and with five corner clicks, closed with CLOSE and with Esc, 6 READS chosen in it. In the middle of a
  read the clock stood still and then went on.
- **Card with the longest texts** (SAMPLE PRO, four-digit timing, WWW, #888 OF 1000): nothing is cut and nothing overlaps on the card.

### Speed at 1920x1080 (headless Chrome 159, 144 Hz, one pass without screenshots)

The graphics chip was not busy this time: 3 to 4 % in use before the pass and 3 % after it.

| | Title | Demo | Wave 1 | Wave 2 | Wave 3 | Card |
|---|---:|---:|---:|---:|---:|---:|
| Nine reads (first run) | 144 fps | 137 | 144 | 144 | 144 | 140 |
| Six reads (second run) | - | 144 | 144 | 144 | 144 | 144 |

144 is the limit of the screen. No frame during a read took longer than 25 ms. The first run had single pauses in the intro, the demo and on the card, the
longest 0.20 s. The title was measured after both runs; its first seconds, when words are painted ahead, were not.

### Not checked, and known

- No real person has played v3.3, and nobody has listened to it.
- Not tried in the browser: saving a benchmark by hand, RECORD CLIP, EXPORT CSV, CLEAR TODAY'S BOARD, SOUND, SKIN and OPEN BOARD WINDOW. The board was
  opened by its address, in the same browser. No second monitor.
- Only 1920x1080 and NORMAL were played. No browser soak with this version.
- Six-read and nine-read runs share one leaderboard. A six-read run can score less, so choose one length for the whole day.
- In the leaderboard beside the card, very wide initials (WWW) touch the title name. That list was not changed in this merge.
- The soak chart and numbers in `docs/` and the README are still the ones of v3.

## v3.2 operator panel

v3.2 operator panel built by Junie in WebStorm, directed by Mohammed Omair.

### What changed

- Added a mouse-first operator panel with keyboard and five-click corner access, pause/resume, sound and read-count settings, benchmark entry,
  today-only clearing, CSV export, session statistics, and the existing recording, board and skin hooks.
- Added six-read runs alongside the nine-read default, including generated reads, scoring thresholds, replay, and matching-length PRO benchmarks.
- Completed scores are persisted immediately as anonymous rows and updated in place when initials are submitted. Corrupt score JSON is backed up;
  quota failures retry after trimming the oldest entries, and failed writes are reported in the panel.

### Verification

- `node --test`: 95 tests passed, including the 500-session soak test.
- `node build.mjs`: built the offline `dist\last-seen.html` (239.7 KB, 29 modules).

## v3.1.1 design fixes: 22 Dec 2026

v3.1.1 changes made with Claude Code (Claude Opus 5.6) in a terminal outside WebStorm (started from the Claude desktop app), from task
file 08, in the worktree `last-seen-t08` on the branch `v3.1-design`. Junie and JetBrains Air made none of these changes.

### What changed

- **Title screen:** the attract footage plays in its own framed window on the left. CLICK TO PLAY (two lines, letters 128 px instead of 98),
  EASY / PRO and PRO TOP 3 stand beside it, TODAY'S TOP 5 below. The canvas outside the window stands still and is darker. The only thing
  that moves out there is the pulse of CLICK TO PLAY. The enemy in the footage is drawn at 56 % of its old size.
- **Result words:** `src/callout.js` now places all of them. TOO EARLY, BAITED and TOO LATE stand where SHOOT NOW! would, off the cloud, the
  marker, the running enemy and (BAITED) the decoy. HEADSHOT, HIT, CLOSE and MISS stand as near to the enemy as they can without
  covering it, the hidden path, the shot or the marker. The points and the streak follow the same rule. SHOOT NOW! has not moved: same place in all 5,400 reads.
- **Card:** title 128 px (was 78), score 128 px (was 50). Everything else on that screen is 100 px or less; the initials on the card went
  from 112 to 60 px and moved to the bottom line. The replay picture is unchanged and sits 10 px higher. No new texts.
- Nothing in the game logic was touched (`smoke`, `session`, `bots`, `results`, `levels`, `config`, `demo`, `rng`, `app`).

### Before and after

| | v3.1 | v3.1.1 |
|---|---:|---:|
| Bots: 200 runs x 4 bots x 3 levels, 600 PRO BOT lines, all reads | - | identical (same SHA-256 over every report) |
| TOO EARLY on the smoke | 4,237 of 5,400 reads | 0 |
| BAITED on the smoke | 1,083 of 1,200 | 0 |
| TOO LATE where the smoke was | 4,154 of 5,400 | 0 |
| HEADSHOT / HIT / CLOSE / MISS on the enemy or its path | 661 of 1,800 / 187 / 244 / 292 of 1,200 each | 0 |
| Pixels that change outside the window, 40 frames over 30 s | not measured | 0 at 1920x1080, 1366x768 and 1280x1024 |
| `dist/last-seen.html` | 215.8 KB | 222.4 KB (web zip 70.3 KB) |

"On the smoke" means on the part of the cloud the player has to search. TOO EARLY and TOO LATE get smaller when there is little room: 150 px
normally, 100 px at the least.

### Speed at 1920x1080, real time (headless Chrome 159, integrated AMD Radeon, 144 Hz, one full first run each, taken in turns)

**The 120 fps goal is not proven for this version.** The owner's own Chrome was using 60 to 90 % of the same graphics chip for most of the
session, and v3.1 did not reach 120 fps in the reads either. Read these as a comparison, not as what the game can do.

| | Title | Demo | Wave 1 | Wave 2 | Wave 3 | Card |
|---|---:|---:|---:|---:|---:|---:|
| v3.1 | 90, 86 fps | 105, 106 | 98, 108 | 98, 108 | 103, 110 | 133, 137 |
| v3.1.1 | 104, 112 fps | 113, 104 | 103, 108 | 110, 110 | 108, 107 | 137, 138 |

Title screen alone, without the first 3 s, three tries each: v3.1 91, 92, 92 fps; v3.1.1 121, 120, 120 fps. The still part of the screen is
painted once and copied. Both versions still have single pauses there while words are painted ahead (v3.1 up to 0.62 s, v3.1.1 up to 0.40 s).
An earlier set of four runs, before the still part was painted once and with the chip just as busy, gave 71 to 132 fps for v3.1 and 76 to 132 for v3.1.1.

### Tests: 87 of 87 pass (Node 24, Windows 11)

New in `tests/polish.test.js`: the three smoke words and the four timed words over 5,400 reads each, title layout (no overlap, nothing cut), card
sizes. Node soak: 500 sessions, 8.6 MB heap at the end. Browser soak, 60 sessions (`?autobot=60`): 0 errors, heap 1.8 to 3 MB, slowest second
30 fps (busy graphics chip, see above).

Screenshots looked at: title at 1920x1080, 1366x768 and 1280x1024, footage in the window, every result word, ghost demo, card at 1920x1080 and
1280x720, card with the longest texts and a three-digit rank, DEBUG MODE title and card, title with reduced motion.

### Not checked, and known

- 120+ fps on an idle graphics chip. Measure again with other programs closed.
- No real person has seen this version. "Reads in one second from 3 m" was judged from screenshots, not at a booth.
- On a 5:4 monitor nothing overlaps or is cut, but the picture is still 16:9, with plain floor above and below.
- In the window the smoke can look nearly white where the glow adds up, more than in the game.
- The clip recorder and the second screen were not run with this version. No second monitor.
- The soak chart and numbers in `docs/` and the README are still the ones of v3.

## v3.1 polish: 22 Dec 2026

v3.1 changes made with Claude Code (Claude Opus 5.6) in a terminal outside WebStorm (started from the Claude desktop app), from task file
07. The task was planned for Junie in WebStorm; Junie made none of these changes. Built on the branch `v3-last-seen`.

### What changed

- **Card:** the replay shows only the last read in full (hidden path, enemy, shot). The other eight are faint dots where the enemy was, in
  the colour of their result. The legend lists only the results that are in the picture.
- **SHOOT NOW! and 3-2-1 never cover the smoke.** They stand at the top if the cloud leaves room there, otherwise below it, otherwise
  beside it, in one or two lines (`src/callout.js`). The place depends only on the cloud and the run in the open, so it does not give a
  trick or a decoy away.
- **Debug handle:** `window.__lastSeen` exists only with `?debug=1` or `?autobot=`. The same goes for `window.__lastSeenBoard` on the
  second screen, which the task did not name.
- **Sound** is built on the first mouse move over the title screen; the click only starts it.
- **3D look**, drawing only: no position, time, score or read has changed. The bots score exactly what they scored in v3.

### Before and after

| | v3 | v3.1 |
|---|---|---|
| Enemy | flat colours, light turned with the body | round shading with the light always from the top left, dark rim at the bottom right, a side wall, cast shadow, smaller glow |
| Smoke | one layer over a dark base | four layers that drift at different speeds, lit upper left edge, dark core, bright tufts on top, softer shadow further away |
| Floor | thin tile edges | bevelled tiles, openings with a lower deck that slides slowly under them; the vignette is as before |
| Shots | a line, sparks that slow down | a bolt that narrows towards the floor, with its shadow; sparks and the empty case fall, bounce and have shadows; rings with a lit edge |
| Big words | HEADSHOT and the others flat, the title a CSS shadow | all extruded with bevel and shadow, painted ahead on the title screen |

With reduced motion the lower deck and the drift of the smoke layers stand still. The shimmer of the enemy through the smoke keeps its old, larger
glow; its body has the new shading.

### Speed at 1920x1080, real time (headless Chrome 159, integrated AMD Radeon, 144 Hz, two full first runs each, taken in turns)

| | Title | Demo | Wave 1 | Wave 2 | Wave 3 | Card |
|---|---:|---:|---:|---:|---:|---:|
| v3 | 134, 134 fps | 143, 143 | 144, 144 | 143, 141 | 143, 142 | 139, 139 |
| v3.1 | 123, 134 fps | 144, 143 | 144, 144 | 144, 141 | 143, 131 | 138, 138 |

No frame during a read took longer than 25 ms. On the title screen 7 to 9 did (v3: 5), the longest 0.32 s.
While another game was running on the same graphics chip both versions fell below 120 fps in most runs. Graphics time per frame in the smoke,
measured in that situation: 7.1 to 7.3 ms in v3, 5.9 to 6.0 ms in v3.1. The new drawing was paid for by painting the cloud at a lower resolution
and only every third frame at 144 Hz, and by adding the light beams together with the bloom.

Longest frame around the first click (two tries each): v3 0.36 s and 0.12 s, v3.1 0.035 s twice. The work moved to the first mouse move, where it
takes 0.08 to 0.10 s. The first shot had no pause in either version (14 to 21 ms).

File size: `dist/last-seen.html` is 215.8 KB (was 195.3), 28 modules.

### Tests: 83 of 83 pass (Node 24, Windows 11)

New: `tests/polish.test.js` (words against smoke over 5,400 reads, card, debug handle, input) and one audio test. The Node soak test (500
sessions) passes with 8.4 MB heap at the end.

Browser soak, 150 sessions (`?autobot=150`): 0 errors, heap after clean-up 2.8 MB at session 100 and 2.9 MB at 150, 111 to 123 fps on average, slowest
second 59 fps. That is a little slower than v3 (123 to 137 in its 500 sessions). The chart and numbers in `docs/` and the README are still
the ones of v3.

Screenshots looked at: title, attract, demo, intro, reads in all three waves, HEADSHOT, HIT, CLOSE, MISS, TOO EARLY, decoy, wave card, card, DEBUG
MODE, reduced motion, a 1400x1080 window.

### Not checked, and known

- No real person has seen the new look or played v3.1, and nobody has listened to it.
- TOO EARLY and BAITED still stand over the smoke. By then the shot of that read is gone.
- On the title screen the words between title and button can be as small as 95 px instead of 123 px, so that they miss the smoke there too.
- `release/` was not packaged again and the clip recorder was not run with the new drawing.

## v3 LAST SEEN: 22 Dec 2026

v3 changes made with Claude Code in a terminal outside WebStorm (started from the Claude desktop app), not in a JetBrains Air session,
from task file 06. Built on the branch `v3-last-seen`; SCOUTED v2.2 is commit 4701dd5 (branch `v2-scouted`); `main` is still v2.1. The session was interrupted once by an app restart.

### What changed

- One game instead of three drills: nine smoke reads in three waves. FLICK, HOLD, the ratings, roles and tiers are deleted.
- New in the smoke: the enemy can **double back**, and in wave 3 a **decoy** bursts out during 3-2-1. A shot at NOW still scores the
  real enemy; a shot before NOW while the decoy is out is BAITED.
- HEADSHOT, HIT, CLOSE, MISS, TOO EARLY, BAITED, TOO LATE, each with its own sound. Screen kick, shell, hit marker, footsteps.
  Streaks from three good reads, at most x1.5.
- After each read the smoke clears for 2 s and a dotted line shows the real path.
- The card shows the truth replay, TIMING, READ, SCORE, one of seven titles with its reason, initials, date and event name
  (`?event=NAME`, otherwise FAN BOOTH). The SAMPLE PRO placeholder is gone: the PRO BOT line is a bot that plays the same nine reads.
- New title screen with the smoke and the last-seen marker. Everything is renamed, storage keys start with `lastseen.`.
- Second screen: wave being played, average px off, NEW #1 banner.

### Choices made where the task left room

- **No read with two enemies.** It would break the one rule (one enemy, one NOW) just when the decoy arrives, and a first-timer would not
  know which one to shoot. It was left out by judgement, not tried on people.
- Two of the three reads in wave 3 have a decoy. Which one does not is random, so waiting is never a giveaway.
- Three hits in a row need errors under 60 px. The bands are 30 / 60 / 120 px.
- The 3-2-1 stands at the top of the screen. In the middle it covered the smoke and the decoy.
- A run now counts as abandoned after 18 s without a click or mouse movement (was 12 s without a click): on EASY two shots can be
  more than 15 s apart.
- The task names three things the repository did not have. The NEW #1 banner and the event name were built. There is no web
  manifest and no QR code or link, so there was nothing to rename or keep. The take-home card is the card on the screen (or in a
  recorded clip); it cannot be downloaded as a picture.

### Tests: 75 of 75 pass (Node 24, Windows 11)

Bots, 200 seeded runs each, mean score as % of the best possible 11,500 (min-max):

| Bot | EASY | NORMAL | PRO | NORMAL target |
|---|---:|---:|---:|---|
| random | 0.8 (0-8) | 0.8 (0-7) | 0.7 (0-8) | below 10 |
| realFirstTimer | 39.4 (14-58) | 39.2 (13-59) | 39.5 (14-60) | 35-50 |
| good | 61.6 (39-83) | 61.4 (40-84) | 62.0 (40-86) | 60-75 |
| pro | 88.3 (58-96) | 89.7 (59-98) | 91.0 (59-100) | 85-95 |

The "good" bot sits near the bottom of its band.

Run length up to the card, played by realFirstTimer:

| | EASY | NORMAL | PRO |
|---|---:|---:|---:|
| First run with the demo | 81.7 s | 77.6 s | 73.5 s |
| PLAY AGAIN | 75.8 s | 71.8 s | 67.7 s |
| First run without a single shot (the longest possible) | 92.8 s | 86.0 s | 80.2 s |

The limits (100 s and 90 s) hold. A repeat run on NORMAL and PRO is a little shorter than the 75-90 s the task had in mind.

### Soak: 500 full sessions in a row

| | Browser (`?autobot=500`, headless Chrome 159) | Node (`npm run soak`) |
|---|---:|---:|
| Play time / real time | 14.3 h / 6.7 min | 14.3 h / 27 s |
| Heap after clean-up | 2.6 MB at session 100, 2.9 MB at 500 | 7.0 MB at 100, 7.3 MB at 500 |
| Highest heap reading | 13.9 MB | - |
| Average fps per 50 sessions | 123 to 137 | - |
| Slowest second | 100.6 fps | - |
| Storage | 41.4 KB (300-row cap reached) | 44.3 KB |
| DOM nodes / listeners | 215-218 / 12 | - / 8 |
| Errors | 0 | - |

This is the complete run. Earlier attempts ended when the headless browser was closed from outside or the app restarted: one after about
270 sessions, one after 12 s with exit code 1. Neither left a crash report and what closed the browser was not found out. The complete
run used the same build. Chart: `docs/soak-chart.svg`.

### Speed at 1920x1080, real time (headless Chrome, integrated AMD Radeon, one full first run)

| Title | Demo | Wave 1 | Wave 2 | Wave 3 | Card |
|---:|---:|---:|---:|---:|---:|
| 112 fps | 138 fps | 139 fps | 138 fps | 135 fps | 138 fps |

10 of 12,935 frames took longer than 25 ms. None of them was during a read. The longest: 0.35 s on the title screen and 0.22 s when the
card appears.

File size: `dist/last-seen.html` is 195.3 KB, 27 modules; the web zip is 61.5 KB.

### Checked in a real browser (headless Chrome, built file opened from `file://`)

- Screenshots looked at: title, attract, demo, every kind of read, decoy, BAITED, wave card, replay, card with the longest texts,
  second screen, NEW #1 banner, DEBUG MODE.
- A recorded clip shows the replay on the card. Two windows: the board got the scores and the banner.

### Not checked, and known

- **No real person has played v3**, and nobody has listened to the new sounds. Whether the decoy and the double-back are fun and clear is
  open.
- No second monitor. `start-booth.bat` was renamed for v3 but not started again.
- The web build has not been tried inside another page again, and not uploaded.
- SHOOT NOW! can cover the top of a smoke cloud that is high on the screen.
- The first click still pauses the game for a moment while the sound starts.
- The debug handle `window.__lastSeen` is still in the game.

## v2.2 booth-ready: 22 Dec 2026

v2.2 changes made with Claude Code in a terminal outside WebStorm (started from the Claude desktop app), directed by Mohammed Omair.

### What changed

- Card: `_ _ _` and "TYPE YOUR INITIALS" instead of "???", on the card and on the second screen. The second screen now shows a
  new card while its owner is still typing.
- Ratings: the same bot now gets about the same OVR on every level (table below).
- `booth/start-booth.bat` and an 8-step staff guide, `booth/README-BOOTH.md`.
- `src/operator-hooks.js`: start and stop recording, open the board window, set the skin. Ctrl+Shift+R, B and K call them. The
  operator panel itself is not built here; it is a task for Junie.
- Clip recorder (Ctrl+Shift+R or `?rec=1`): 1920x1080 webm with sound, saved as `scouted-clip-<time>.webm`.
- `?autobot=N`, `npm run soak`, `npm run chart`; the Node soak test went from 500 to 1000 sessions.
- DEBUG MODE skin: purple look, bugs as targets, code in the smoke, developer role names.
- `npm run package`: `release/web/index.html` and `release/scouted-web.zip` for GitHub Pages and itch.io.
- WebStorm run configurations (Tests, Build, Serve, Soak) and `docs/JETBRAINS.md`.

### Choices made where the task left room

- **A curve instead of a multiplier.** No single PRO multiplier kept every bot within 3 points of NORMAL (x1.1 gave -5.2, +2.8 and
  +5.9). Each rating is now `99 * (rating / 99) ^ curve`, with 1.15 on EASY, 1 on NORMAL and 0.8 on PRO. NORMAL did not change.
  EASY and PRO scores saved before v2.2 keep their old values.
- While recording, the game is drawn at 60 fps instead of up to 144. Game time does not change.
- VP8 is tried before VP9, the other way round from the task: VP9 took the game down to 42-54 fps in the smoke.
- `?rec=1` starts with the first click or key, so picture and sound begin together.
- Inside another page (itch.io) the browser separates the storage of the game and the board window, so the game sends its scores to the
  board window it opened.

### Found and fixed on the way

- The v2.1 soak test said "mixed levels" but its pattern never picked EASY. It now plays all three.

### Tests: 70 of 70 pass (Node 24, Windows 11)

Bots, 200 seeded sessions each, mean OVR (min-max):

| Bot | EASY | NORMAL | PRO | NORMAL target |
|---|---:|---:|---:|---|
| random | 0.2 (0-1) | 0.1 (0-2) | 0.4 (0-2) | below 15 |
| realFirstTimer | 46.7 (33-61) | 46.3 (30-60) | 45.0 (29-65) | 40-55 |
| good | 72.3 (56-81) | 72.4 (54-82) | 73.5 (56-83) | 62-78 |
| pro | 91.2 (79-94) | 91.0 (79-94) | 91.1 (82-94) | 86-96 |

AIM / GAME SENSE / DISCIPLINE:

| Bot | EASY | NORMAL | PRO |
|---|---:|---:|---:|
| random | 0.3 / 0.0 / 0.7 | 0.2 / 0.0 / 0.5 | 0.3 / 0.0 / 0.9 |
| realFirstTimer | 45.6 / 41.1 / 53.6 | 45.2 / 43.7 / 50.2 | 37.1 / 48.8 / 49.0 |
| good | 70.8 / 72.3 / 73.8 | 69.2 / 71.6 / 76.5 | 67.5 / 74.7 / 78.4 |
| pro | 92.6 / 91.1 / 89.9 | 90.6 / 91.9 / 90.4 | 89.0 / 92.6 / 91.7 |

The OVR is even across the levels, but the single ratings are not: a first-timer's AIM is 8 points lower on PRO than on NORMAL.

### Soak: 1000 full sessions in a row

| | Browser (`?autobot=1000`, headless Chrome 159) | Node (`npm run soak`) |
|---|---:|---:|
| Play time / real time | 32.8 h / 17.8 min | 32.8 h / 44 s |
| Heap after clean-up | 2.4 MB at session 100, 2.6 MB at 1000 | 7.7 MB at 1000 |
| Highest heap reading | 14.7 MB | - |
| Average fps per 50 sessions | 81 to 138 | - |
| Storage | 45.1 KB (300-row cap reached) | 48.0 KB |
| DOM nodes / listeners | 239-241 / 13 | - / 9 |
| Errors | 0 | - |

After the first 50 sessions the slowest second ran at 57.2 fps. In the first 50 there was one frame of 1.56 s. It comes in the first
seconds after a fresh browser starts, and Chrome recorded no long script task for it. Chart: `docs/soak-chart.svg`.

File size: `dist/scouted.html` is 203.6 KB, 28 modules; the web zip is 63.0 KB.

### Checked in a real browser (headless Chrome unless noted)

- Recorder, 5 s per drill, three rounds: 59.8 to 60.1 fps while recording, 119 to 144 fps without. Earlier the same day, with other
  programs busy on the laptop, VP8 gave 55 to 60 fps. The clip has picture, card and sound; the red dot is not in it.
- Web build in an iframe from another site and at a sub-path: play, board window, live news, pending card, saved score, board reload.
- `start-booth.bat` in normal Chrome with one monitor: the game went full screen in about 10 s.
- Screenshots looked at: card with the hint, second screen, DEBUG MODE on every screen, autobot chart.

### Not checked, and known

- `start-booth.bat` with two monitors, and with Edge. Try it on the booth laptop before the event.
- The run configurations have not been opened in WebStorm.
- The web build has not been uploaded to itch.io or GitHub Pages.
- No real person has played v2.2 or listened to it.
- The first click after opening the page pauses the game for 0.2 to 0.3 s while the sound starts. v2.1 does the same (0.26 to 0.30 s).
- The debug handle `window.__scouted` is still in the game.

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
