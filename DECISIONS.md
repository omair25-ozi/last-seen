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
