# Task 03b: Omair play-test 1 fixes: slower countdown, fair for real people, show-me demos, better graphics and sound, difficulty levels

Approved by Omair on 22 Dec 2026 (see DECISIONS.md). Read DECISIONS.md, BUILD_LOG.md (v2 section),
docs/prompts/03-scouted.md, src/ and tests/ first. Same hard rules as task 03. Do not push.

## What happened
Omair played v2 on a laptop at 06:39 on 22 Dec. His card: **OVR 31, ROOKIE, ANCHOR**.
- AIM 14: 676 ms average reaction, 41% accuracy
- GAME SENSE 5: 176 px average smoke error
- DISCIPLINE 75: baited once

His words: **"slow the count down"**.
Reading: the drills and ratings were tuned on bots that are faster than real first-time players. A real
first-timer should land around 40-55 OVR and feel good; ROOKIE is for really poor play only.

## 1. SMOKE: slower countdown (Omair's request)
- Each beat ("3", "2", "1") lasts 0.75 s instead of 0.45 s, with a beep on each beat. Then NOW / SHOOT.
- Keep the hidden distance about the same as now, so the smoke does not become huge: scale the enemy
  speeds down to match (about x0.6). Make WATCH 1.4 s instead of 1.0 s, so the player can read the speed.
- The shot window after NOW becomes 1.0 s instead of 0.7 s.
- Grace: a click up to 0.15 s before NOW counts as on time. Score it against the enemy's position at NOW.
  TOO EARLY only applies before that.
- If needed to keep the drill at 32 s or less, use 5 reads instead of 6: ghost 35% on read 1, ghost 15% on
  read 2, the stop on read 4, the turn on read 5.

## 2. FLICK: fair for real people (mouse or laptop touchpad)
- Target lifetime goes from 1.3 -> 0.6 s to **2.0 -> 1.0 s**. Radius goes from 50 -> 26 px to **60 -> 34 px**.
- Keep the shrink, so good players still separate from beginners.

## 3. Recalibrate the ratings with human-like bots
- Add a bot `realFirstTimer` based on real human timing:
  - FLICK click time = reaction ~300 ms + mouse travel using Fitts' law
    (150 ms + 120 ms x log2(distance / target width + 1)), aim noise 12 px;
  - SMOKE prediction error noise about 70 px (sd), click timing on the beat +/-0.12 s;
  - HOLD reaction 420 ms, bites 40% of fakes.
- Over 200 seeded sessions each, the mean OVR targets are:
  - random < 15
  - realFirstTimer 40-55
  - good 62-78
  - pro 86-96
- Adjust the **rating curves** to meet these targets. Do not make the drills easier than section 1 and 2 say.
  Ratings stay integers 0-99 and never get worse when a bot gets better.
- Print the new table in the test output. Copy it into BUILD_LOG.

## 4. Card: make a low GAME SENSE make sense
- When some smoke reads were TOO EARLY or TOO LATE, show them next to SMOKE ERROR, for example
  "176 px, 3/5 on time". Today "176 px" next to GAME SENSE 5 looks wrong.

## 5. Show-me demo before each drill (Omair: "first time show the intro or tutorial")
The contest brief says controls must be understood "instantly with **no tutorial**", so this is a short animated demo
with **no reading**, not a tutorial screen:
- Before each drill, after the intro card, play a **3-second ghost demo** of that drill. A semi-transparent ghost
  hand/cursor does the action, with a "WATCH" label and the same sounds:
  - FLICK: two targets pop up, the ghost cursor flicks to each one, then "HEADSHOT".
  - SMOKE: the enemy runs into the smoke, 3-2-1, the ghost cursor clicks where the enemy is at NOW, the smoke clears,
    then "BULLSEYE".
  - HOLD: a fake shadow appears and the ghost does NOT shoot (a big "X" with the word "FAKE"); then the real peek
    comes and the ghost shoots ("HIT").
- Then "YOUR TURN" and 3-2-1-GO. Any click skips the demo, but that click is never a shot.
- Show the demos on a player's **first run** after the title screen. "PLAY AGAIN" from the card skips them.
- The 12-second walk-away timer does not run during demos. Tests: demos never create shots or scores; skipping works;
  PLAY AGAIN skips them; session length with demos stays under 2 minutes 30 seconds for a bot.

## 6. Better graphics (Omair: "increase the graphics ... make visual and sound more good")
Everything is still drawn in code, with no image files from outside. Keep 60 fps at 1920x1080 on a mid laptop
(measure it like v2; if any effect drops frames, reduce it).
- **Arena:** a top-down floor with depth: subtle tiled panels, faint scuff marks, a soft vignette, slowly moving
  light sweeps, and a light glow (bloom-like) on bright things. Walls and the HOLD doorway get a beveled
  edge with a highlight and a shadow.
- **Enemy:** a better top-down character: shoulders, head, a weapon silhouette, arms and legs that swing while
  running, a soft drop shadow, and an orange rim light. It turns smoothly. Footprints fade out.
- **FLICK targets:** layered rings with a glowing core and a short spawn "pop". When hit, they shatter into
  shards, show a ring shockwave and play the HEADSHOT flash. When a target expires it fades out with a small
  "whiff".
- **Smoke:** denser layered puffs with soft light from one side, slow swirl, and edges that drift. The reveal
  blows the smoke outward with a shockwave and a short slow-motion (0.25 s at half speed) on a BULLSEYE.
- **Countdown:** big 3D-looking numbers that punch in with a scale bounce and a ring pulse, then "NOW!" flashes.
- **Card reveal:** the card slides in, a shine sweeps across it, the bars fill with sparks at the tips, the OVR
  number counts up, and confetti appears for SEMI-PRO and above.
- **Transitions:** quick wipes between drills (0.3 s), never slow.

## 7. Better sound (all generated with WebAudio, no sound files)
- **Gunshot:** layered from a sharp noise crack, a low thump (a sine pitch drop) and a short room tail
  (a generated impulse response with a ConvolverNode). Small random pitch changes so shots don't sound identical.
- **Hit:** a bright metallic "ting" plus a soft thud. **HEADSHOT/BULLSEYE:** an extra rising chime.
- **Countdown:** beeps that rise in pitch each beat, and a stronger "NOW" tone.
- **Smoke:** a soft hiss when the smoke appears and a whoosh on the reveal.
- **HOLD:** footsteps, a shadow-flicker swish, and a "BAITED" buzzer.
- **Music:** a light, original synthwave loop made in code (bass, pads, hi-hats, about 110 BPM). It plays quietly
  on the title screen, ducks under the sound effects during drills, and gets a short victory sting on the card.
  Add an M key to mute the music only.
- Master limiter (a DynamicsCompressorNode) so nothing clips. Default volume at a comfortable level.

## 8. Difficulty levels (Omair: "add difficulty level if possible")
Keep the booth line fast: **one click anywhere on the title screen still starts NORMAL**. Two smaller buttons under
the big "CLICK TO GET SCOUTED" bar choose **EASY** or **PRO** (big enough to click easily, clearly labelled).
- NORMAL = the values from sections 1 and 2 of this task.
- EASY: FLICK life 2.6 -> 1.4 s, radius 70 -> 44 px; SMOKE beats 0.9 s, ghost on reads 1-3, shot window 1.3 s;
  HOLD fakes about 25%, real peek stays up to 1.0 s.
- PRO: FLICK life 1.4 -> 0.7 s, radius 50 -> 26 px; SMOKE beats 0.6 s, ghost only on read 1, shot window 0.8 s;
  HOLD fakes about 50%, real peek 0.55 -> 0.4 s.
- The same rating curves for all levels, then EASY x0.85 and PRO x1.1 (still integers, capped 0-99), so an OVR
  means about the same skill on every level.
- The card shows a difficulty badge (EASY / NORMAL / PRO). The leaderboard has **one board per level**. The game
  screen and the second screen show NORMAL by default, plus a small "PRO TOP 3" box. On the card, the
  "today you are #N" line uses the board of the level played.
- Store the level with each score. Old scores without a level count as NORMAL.
- The demo bot on the title screen plays NORMAL.
- Tests: each level is deterministic; EASY is never harder than NORMAL and NORMAL never harder than PRO (per
  parameter); a bot of the same skill scores EASY >= NORMAL >= PRO before the multipliers; one click starts NORMAL;
  the EASY/PRO buttons start their level and that click is not a shot; boards are separate.
- Add the bot table per level to the BUILD_LOG (the targets in section 3 are for NORMAL).

## 9. Finish
- Update the tests to the new timings. All tests pass, `node build.mjs` passes, and the soak stays flat.
- BUILD_LOG: add a "v2.1 play-test fixes" section (with new fps numbers) with the new bot table, and say honestly where you ran:
  "Changes made in WebStorm via a JetBrains Air session (Claude Code)" or "...in WebStorm's terminal",
  then ", directed by Mohammed Omair after his play-test."
- Commit (no push): `v2.1: slower countdown, fairer drills, show-me demos, better graphics and sound, difficulty levels (Omair play-test 1)`.
- Final message: list anything you could not do or are unsure about.
