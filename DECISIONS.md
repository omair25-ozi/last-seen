# Decisions by Mohammed Omair

This log records the decisions Omair made as director of the project, in his own words where possible.
The code is mostly written by AI coding agents (Claude Code), directed and play-tested by Omair.

## 21 Dec 2026: the idea
- Chose the idea "Last Seen" for Cloud9 x JetBrains, Category 3 (Event Mini Game): an enemy vanishes into fog, you predict where it is now.

## 22 Dec 2026: v1 prototype
- Approved building v1 ("do the build, make sure it is perfect, we need to win").
- v1 was written by Claude Code outside WebStorm. From now on, changes are made in WebStorm, through the Claude Code terminal (Claude Max plan).

## 22 Dec 2026: first play-test of v1 (Omair)
- Result: "i dont understand it". The creator could not understand the rules (ring segments = dot gaps) by playing.
- Omair asked for: "make intro first or tutorial".
- Omair chose the fix "Eyes + countdown": no counting. After the enemy vanishes, a big 3-2-1 countdown with beeps; the player keeps following it with their eyes and clicks on it at NOW. Round 1 is guided (enemy faintly visible in the fog), round 2 is half guided, round 3 onwards fully hidden.
- Task for the WebStorm agent: docs/prompts/02-tutorial-and-countdown.md

## 22 Dec 2026: look and feel (Omair)
- Omair's verdict on v1 visuals: "game look suck who will play this".
- Omair chose the direction "Smoke shooter": same prediction skill, but it must look and feel like an esports shooter
  (neon top-down arena, glowing enemy agent with footsteps, real smoke clouds, the click is a sniper shot with a crosshair,
  hit effects, "HEADSHOT" text, combos, screen shake, faster rounds, up to 3 enemies later). Tutorial + countdown stay.

## 22 Dec 2026: research before building more (Omair)
- Omair: "we need to win make your research create something that we can win".
- Task 02 is ON HOLD until research on this year's judging, last year's winning games and esports booth games is done.
  The concept may change based on that research; Omair makes the final choice.

## 22 Dec 2026: research done, SCOUTED chosen (Omair)
- Research (three reports in D:\games\research\) found: the brief says "no tutorial"; judges may score from the
  video and text alone; last year's winner was a complete booth package (3 short games, combined score,
  souvenir card, leaderboard); plain aim trainers did not win; an offline second-screen leaderboard is a
  "massive plus"; Cloud9 left VALORANT on 4 Dec 2026, so no VALORANT look.
- Recommended plan: SCOUTED, three 25-second mouse-only drills (FLICK aim, READ THE SMOKE game sense, HOLD
  discipline) and a pro-style scouting card, with the live leaderboard on a second screen. Full plan:
  D:\games\research\WINNING PLAN.md. Alternatives offered: "smoke only" (one deep game).
- Omair's reply: "we create to day and submit it as soon as possible". Taken as the go-ahead to build SCOUTED today.
- Task 02 is superseded. New task for the WebStorm agent: docs/prompts/03-scouted.md

## 22 Dec 2026: first play-test of SCOUTED v2 (Omair)
- Omair played v2 on his laptop at 06:39. Card: OVR 31, ROOKIE, ANCHOR (AIM 14: 676 ms, 41% accuracy;
  GAME SENSE 5: 176 px smoke error; DISCIPLINE 75, baited once).
- Omair: "slow the count down".
- Decided: slower 3-2-1 (0.75 s beats), longer shot window, small grace before NOW; FLICK targets live longer and
  are bigger; ratings recalibrated on human-like bots so a real first-timer lands around 40-55 OVR.
- Task for the WebStorm agent: docs/prompts/03b-playtest-fixes.md
- Omair also asked: "first time show the intro or tutorial" and "increase the graphics if possible make visual and
  sound more good". Because the brief says "no tutorial", the intro is a 3-second wordless ghost demo before each drill
  on a player's first run (skippable). Added a full graphics and sound pass (all made in code, 60 fps kept).
- Omair also asked: "add difficulty level if possible". Added EASY / NORMAL / PRO: one click still starts NORMAL (booth
  speed), two small buttons pick EASY or PRO, one leaderboard per level, a badge on the card.

## 22 Dec 2026: play-test 2 of SCOUTED v2.1 (Omair)
- Played EASY: OVR 50, SHOT CALLER, RANKED (was OVR 31, ROOKIE in play-test 1). AIM 34 (778 ms, 100%),
  GAME SENSE 62 (57 px), DISCIPLINE 53, 0 times baited.
- Fixes queued in Task 04 section 0: "???" initials placeholder looks like a bug; EASY multiplier under-rates players.

## 22 Dec 2026: LAST SEEN, the smoke read as the whole game (recommendation, NOT yet decided by Omair)
- A scan of the contest showed that the "combine drills + scouting card + second-screen board" format is already used by 10+
  entries in Category 3, and a separate "hold the angle / don't shoot fake peeks" drill by 3-4 more. The least crowded piece of
  this project is the smoke read: predict WHERE a hidden enemy is, on a 3-2-1 beat (WHEN).
- Recommendation by Claude (manager role): make the smoke read the whole game, under the project's first name LAST SEEN (first
  commit "Last Seen v1", 21 Dec).
- Status: built as v3 on the branch `v3-last-seen` from docs/prompts/06-last-seen.md. SCOUTED v2.2 is commit 4701dd5 (branch `v2-scouted`); `main` is still v2.1 (69f2e59). Neither was changed.
  Waiting for Omair's play-test of both and his decision.

## 22 Dec 2026, ~12:00 IST: Omair picks LAST SEEN v3

- Omair played v3 and v2.2 and said: "this one is better" (v3).
- Decision: the contest entry is LAST SEEN v3. SCOUTED v2.2 stays on branch `v2-scouted` as history.
- v3 becomes `main` and is pushed, so the GitHub Pages demo shows LAST SEEN.
- Next: Junie Task 05 (operator panel) and Task 07 (polish) in WebStorm, typed by Omair.

## 22 Dec 2026, ~12:25 IST: cover images with Runway (outside the game)

- Omair asked for better graphics with Runway and approved ~30 credits. 6 images made (24 credits): 3 Devpost covers (3:2)
  and 3 YouTube thumbnails (16:9), styled from a screenshot of the real title screen. Saved in D:\UPLOAD-ME\3 Contest covers.
- Decision: AI images are used only for the cover and thumbnail, NOT inside the game. The game keeps its code-drawn art
  (small, offline, readable). The Devpost text will say the cover art is AI-generated.
- Omair also asked for a more 3D look inside the game: added to Task 07 for Junie in WebStorm (drawing only, same gameplay).

## 22 Dec 2026, ~12:50 IST: Task 07 runs outside WebStorm

- Omair could not use the computer ("i cant do anything right now"). To keep the 3D look moving, Task 07 runs in
  Claude Code (Claude Max) in a terminal outside WebStorm. Task 05 (operator panel) stays reserved for Junie in WebStorm.

## 22 Dec 2026, ~14:00: v3.1 (3D look) checked; Task 05 renamed to v3.2
- Task 07 committed 4d475b8 (v3.1). Re-checked outside the task: 83/83 tests, built file 215.8 KB, web zip 68.2 KB,
  `window.__lastSeen` only with ?debug or ?autobot, bot scores unchanged. Played one bot run in a browser: 3D title,
  shaded enemy, layered smoke, countdown placed beside the cloud, 0 errors.
- Not pushed to main yet: Omair has not played v3.1. It goes live after he plays it.
- Junie Task 05 now commits as v3.2 so the version numbers stay in order.

## 22 Dec 2026, 14:11-15:30: Junie built v3.2; v3.1.1 and v3.2 merged as v3.3
- Omair started Junie in WebStorm with "Do the task in docs/prompts/05-junie-operator-panel.md" (Claude opened the
  session and chose the already-connected JetBrains AI Ultimate licence; Omair sent the task). Junie committed v3.2.
- While Omair was at the computer, Claude approved Junie's prompts one by one after checking each: three clean-up
  commands for processes that had already ended, and the planned commit. "Always allow" was never chosen. No push.
- The design fixes (v3.1.1) were made in a separate worktree so Junie could work at the same time; task 10 merged both
  as v3.3. Nine-read bot scores are identical in v3.1, v3.1.1, v3.2 and v3.3.
- Omair's rule stays: nothing goes to `main` (the live page) until he has played the final version.

## 23 Dec 2026, 05:54 IST: v3.3 goes live
- Omair: "push". v3.3 (operator panel and design fixes) went to `main`, so the public page shows it.

## 23 Dec 2026: repository renamed
- Omair told Claude ("you do") to rename the GitHub repository from `scouted` to `last-seen`, so the address matches the game.
- Links in the README, the video and the contest text were changed. The game itself did not change.
- Next: Junie's quality and accessibility pass (docs/prompts/11-junie-quality-pass.md), as v3.4.

## 23 Dec 2026, 08:06-09:00 IST: Junie built v3.4; one visual bug fixed as v3.4.1
- Omair sent task 11 to Junie in WebStorm. Claude read and approved the permission questions one at a time. A driver download
  and two requests to run a database query were refused: the game has no database.
- Junie committed v3.4 (17 files, 105 tests). No push.
- Claude then played v3.4 in a browser and found the second-screen banner broken by its new long text. Fixed as v3.4.1.
- Omair's rule stays: v3.4.1 goes to `main` only after he has played it.

## 23 Dec 2026, 08:55-09:15 IST: v3.4.1 goes live; first outside players
- Omair: "push". v3.4.1 went to `main`, with the page for the bonus prize.
- Omair sent the link to people he knows. His report: five people played and said it is good; they are not gamers.
  No scores or written answers were collected.
- The video was cut again from v3.4.1 clips. The first try was thrown away: the recorder's own fake clicks were ignored
  by the new second-finger rule. Real mouse clicks were then checked on the live page and work.

## 24 Dec 2026: v3.5 CLOUD 9
- Omair: "start game". He let Claude look for the weak points and fix them alone while he was away. The choices below are Claude's
  and wait for his play-test.
- The ninth cloud became CLOUD 9 with double points. The name was already hiding in the design: nine reads, nine clouds. It gives the
  run an ending and the game a reason to stand at this booth and no other. The game still says that it is fan-made.
- A MISS pays nothing. It is the first change of the scoring since v3, and it is on purpose.
- The rule "two words, nothing to read" on the wave cards was given up for one short line. A trick nobody announced felt unfair.
- Omair's rule stays: v3.5 goes to `main` only after he has played it.
- v3.5.1: a cold review found faults on the second screen that every test had missed. Claude chose that a run without a name stands on
  no board. It is the only rule under which the place on the card, the list and the name to beat always agree.

## 25-27 Dec 2026: v3.6 TAKE IT HOME goes live
- Claude chose and built the QR code, the phone view and the duel while Omair was away. A second Claude agent reviewed it cold, and the
  faults it found were fixed. The new contest video was made from this version.
- 27 Dec, about 12:00 IST. Omair: "push 3.6". That covers three things he had been told before: the game on the public page, the new video on
  his YouTube channel, and the new text, link and picture on Devpost.
