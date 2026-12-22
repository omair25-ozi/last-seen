# Task 06: LAST SEEN (v3) - the smoke read becomes the whole game

Run this in Claude Code (best: a JetBrains Air session in WebStorm; if it was started elsewhere, say so honestly in
BUILD_LOG.md). Read DECISIONS.md, BUILD_LOG.md, README.md, docs/prompts/03-scouted.md, 03b-playtest-fixes.md,
04-booth-ready.md, src/ and tests/ first. Same hard rules as task 03 (no dependencies, plain JS modules, canvas 2D,
WebAudio, one-file build, offline, no Riot IP, Cloud9 blue #00AEEF allowed as an accent only).

**Work on the branch `v3-last-seen` (already created and checked out from v2.2; it holds only this prompt commit). Do not touch `main`. Do not push.**
Omair will play both versions and choose. Keep everything working on the branch at every commit.

## Why (write this into DECISIONS.md as a dated note, plainly)
22 Dec 2026: a scan of the contest showed the "combine drills + scouting card + second-screen board" format is
already used by 10+ entries in Category 3, and a separate "hold the angle / don't shoot fake peeks" drill by 3-4
more. The least crowded piece of this project is the smoke read (predict WHERE a hidden enemy is, on a 3-2-1
beat, i.e. WHEN). Recommendation by Claude (manager role): make the smoke read the whole game, under the
project's first name LAST SEEN (first commit "Last Seen v1", 21 Dec). Status: built on a branch, waiting for
Omair's play-test and decision. Do not name or describe any other entry anywhere in the repo.

## 1. The game in one line
"The enemy ran into the smoke. Where are they NOW?" - watch a run, the smoke swallows it, 3-2-1, shoot where
the enemy is now. That is the only rule. No tutorial; the first-run ghost demo (already built) shows it once.

## 2. The run (about 75-90 s of play; first run with the demo at most 100 s)
- One run = **9 reads** in three waves of three, with a 2 s wave card between waves ("WAVE 2", no other text).
- Reuse src/smoke.js (enemyAt, smoke sizing that never gives the trick away, GRACE, REVEAL, levels).
- Escalation (exact mix is yours; keep it seeded and deterministic):
  - Wave 1: straight runs, getting faster; the first read may show a faint ghost (as now) so nobody is lost.
  - Wave 2: brakes and stops inside the smoke; turns once inside (both exist already); **new: doubles back**
    (runs in, reverses at a seeded time).
  - Wave 3: mixes, plus **the decoy**: during the 3-2-1 a decoy breaks out of the smoke (a running silhouette
    with no weapon and a hollow outline, plus a footstep sound) to bait an early shot. Shooting before NOW
    (outside GRACE) is already "TOO EARLY"; if the decoy was out, call it "BAITED" instead and show it.
    The real enemy is still in the smoke and is scored at NOW as normal. No new rule to learn: shoot on NOW.
  - Optional if it stays clear and inside the time budget: one read in wave 3 with two enemies entering
    different smokes, two beats apart (shoot each on its own NOW). Drop it if a first-time player would be
    confused; say in BUILD_LOG which way you went and why.
- Remove FLICK and HOLD as separate drills from the run (keep the code only if tests or the demo still need
  it; otherwise delete it cleanly). Aim still matters: the shot is a click on a spot.

## 3. Shooter feel (this must not look like a calm puzzle with dots and pins)
- Crosshair cursor, muzzle flash, small screen kick, shell sound, hit marker.
- Score bands per read, shown big and short: **HEADSHOT** (inside BULLSEYE_PX and on time), HIT, CLOSE, MISS,
  TOO EARLY, BAITED, TOO LATE. Each with its own sound.
- Streak: 3+ HEADSHOT/HIT reads in a row shows "x3 STREAK" and raises a small multiplier (max x1.5).
- The 3-2-1 is an audio beat as well as a visual one (already there); keep NOW / SHOOT strong.
- Footsteps on the enemy in the open; the decoy's footsteps are louder (that is the bait).
- After each read the smoke clears for REVEAL seconds and shows the enemy's real hidden path as a dotted line
  plus your shot mark: this is the "truth" moment. Keep it short.

## 4. The result: a TRUTH REPLAY instead of the scouting card
- Remove OVR, role, tier, AIM / GAME SENSE / DISCIPLINE and the radar. Keep the initials entry
  (with the task 04 fix: "_ _ _" and "TYPE YOUR INITIALS"), the auto-reset and "NEXT PLAYER IN".
- The result screen shows, in one picture: the arena with all 9 hidden paths (thin lines) and all 9 shots
  (marks coloured by band), animated in quickly one after another (about 3 s total, skippable by click).
- Two numbers only: **TIMING** (average ms off the beat, signed: "38 ms early") and **READ** (average px off,
  shown as a short word + number: "SHARP 41 px"). Plus the run SCORE for the leaderboard, and BAITED count if > 0.
- One title from the play, e.g. SMOKE READER (great reads), METRONOME (great timing, weaker reads),
  PATIENT (never baited in wave 3), TRIGGER HAPPY (early / baited), LATE BLOOMER (strong wave 3 after a weak
  wave 1). 5-7 titles, each with a one-line reason that quotes the player's own numbers.
- The take-home card (cardfx.js) becomes a LAST SEEN card: the replay picture, TIMING, READ, SCORE, title,
  initials, date, event name. Keep the QR/link if task 04 has one.
- SAMPLE PRO line stays only if it is honest (a seeded pro bot on the same seed), labelled "PRO BOT".

## 5. Keep (do not break)
Attract mode, first-run ghost demo, auto-reset between players, second-screen board (`?screen=board`, offline,
NEW #1 banner), EASY / NORMAL / PRO with fair multipliers, `?seed=word`, one-file build `node build.mjs`,
everything task 04 added (booth start file, autobot soak, clip recorder, operator hooks, web package).
Use new storage keys (prefix `lastseen.`) so old SCOUTED scores do not mix in; the board has a reset anyway.

## 6. Rename
Title screen, index.html <title>, manifest, README, JETBRAINS.md, build output `dist/last-seen.html`
(keep `dist/scouted.html` out of the branch), board screen header. Title screen tagline:
"WHERE ARE THEY NOW?". Keep the colours and art style from v2.1; make the title screen show a smoke cloud
with an enemy silhouette's last-seen marker, so the first frame of the video explains the game.

## 7. Bots, tuning and tests
- Update bots.js: random, realFirstTimer (human timing: click on the beat +/-0.12 s, read error sd ~70 px,
  bites 40% of decoys), good, pro. Over 200 seeded runs each, mean run score as % of max should be roughly:
  random < 10, realFirstTimer 35-50, good 60-75, pro 85-95, on NORMAL; EASY and PRO bands within 3 points of
  NORMAL for the same bot after the level multiplier (same idea as task 04 section 0).
- Tests: every existing test must pass or be replaced by an honest equivalent; add tests for double-back,
  decoy -> BAITED, streak multiplier cap, title rules, determinism by seed, run length (first run with demo
  <= 100 s, repeat run <= 90 s), board storage keys, and the build (`dist/last-seen.html` exists, < 250 KB).
- Run the soak (500 runs) and the FPS check as in task 04; report heap and FPS.

## 8. Finish
- BUILD_LOG.md: new "v3 LAST SEEN" section: what changed, numbers (bot table, run length, soak, FPS, file
  size), what was NOT checked (no real person, nobody listened, no second monitor), and where the work ran
  (honestly: Air session / WebStorm terminal / a terminal outside WebStorm).
- Commit on `v3-last-seen`: "v3: LAST SEEN - one-mechanic smoke-read shooter, truth replay, decoys".
- Final message: 10 lines max: what changed, test count, bot table, run length, file size, anything you were
  unsure about, and what Omair should try first when he plays it.
