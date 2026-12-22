> SUPERSEDED (22 Dec 2026): replaced by docs/prompts/03-scouted.md after the research. Do not run this task.

# Task 02: smoke-shooter look, intro and eyes-and-countdown (Omair play-test fixes)

Director: Mohammed Omair. Read DECISIONS.md first, then README.md and BUILD_LOG.md.
Context: in his first play-test of v1, Omair (the creator) did not understand the game. The "one ring segment = one dot gap"
rule is too much maths for a 70-second booth game. New players at an esports event must understand it in a few seconds
without reading. He chose: an intro/tutorial first, and "eyes + countdown" instead of counting.

## Goal
A stranger walks up, presses play, and within 10 seconds knows what to do: "watch it run, it hides, keep following it
with your eyes, click on it at NOW". No reading needed.

## Changes

### 0. New look and feel: "smoke shooter" (Omair's decision, most important)
Omair's verdict on v1: "game look suck who will play this". The radar look is too plain for an esports booth.
Keep the same skill (predict where a hidden enemy is), but make it look and feel like an exciting top-down esports
shooter. All art must be original and drawn in code (canvas): no images, no fonts or assets from other games, no
names or maps from real games.
- Arena: a neon top-down arena instead of the plain radar. Dark floor with subtle tiles/grid, walls with bright neon
  edges and soft glow, small details (crates, vents, floor markings) so it feels like a real map. Keep the corridors
  readable.
- Enemy: a glowing "agent" (body + direction wedge + pulsing core), with footstep sound and small dust puffs while
  visible. Bigger than v1 (readable from 2 m). Two-contact rounds: two clearly different colours/shapes.
- Smoke: when the enemy hides, a real-looking animated smoke cloud (layered soft particles, drifting) rolls over the
  area instead of the flat fog. The countdown sits above it.
- The click is a shot: a sniper crosshair follows the mouse during the fog; clicking fires (muzzle flash line from the
  edge of the screen or a scope "thump", bullet tracer to the point). The reveal then shows the enemy and the hit.
- Hit feedback ("juice"): PERFECT = "HEADSHOT!" big text, burst particles, short screen shake (off with reduced
  motion), satisfying sound; GREAT/GOOD = "HIT" with smaller effect; MISS = tracer misses, enemy shown with a dashed
  line to where it really was. Combo counter for consecutive hits (x2, x3...), with rising pitch.
- Pace: snappier transitions (shorter banners, quick round starts). Total game about 60-75 s.
- Later rounds: up to 3 enemies at once (you are asked to shoot one of them, highlighted when the smoke drops).
  Keep it fair and readable.
- HUD and screens in the same neon esports style (title "LAST SEEN", big score, combo, round x/10). Attract mode
  should look like gameplay footage so people walking past want to try it.
- Performance: steady 60 fps on a normal laptop at 1080p; cap particles; nothing may leak (the soak test must pass).

### 1. Countdown instead of ring segments
- Use a steady beat of 0.5 s. Every round's hidden time must be a whole number of beats: 2, 3 or 4 beats
  (1.0, 1.5 or 2.0 s). Ramp: early rounds 2-3 beats, later rounds 3-4 beats. Keep the hidden distances fair and similar
  to v1, so adjust speeds or visible times if needed.
- When the enemy vanishes, show a BIG countdown number near the top-centre of the map (readable from 2 m on a 1080p screen):
  e.g. for 3 beats show "3", then "2", then "1", then "NOW!" exactly when the hidden time ends. One beep per number and
  a higher, stronger beep at NOW. The last-seen point stays marked (small "last seen" marker), but remove the segmented
  ring and the hollow "hidden tick" dots, and remove any text about ring segments or dot gaps.
- The player may click at any time after it vanishes, up to NOW + the existing grace time. As in v1, the score compares
  the click with the enemy's true position at NOW. If the player clicks before NOW, lock their marker and keep the
  countdown running, then reveal at NOW. Clicks before the enemy vanishes are ignored (as now).
- On-screen prompt during the fog: "Follow it with your eyes. Click on it at NOW!" (short, large).
- The dot trail while it is visible can stay (it shows speed) but it is no longer explained as a rule.

### 2. Guided rounds (learning by doing)
- Round 1 "GUIDED": during the fog the enemy stays faintly visible (a ghost, about 35% opacity, no trail) all the way to NOW,
  plus a pulsing "tap here" ring on the ghost at NOW. Banner: "PRACTICE · follow the ghost".
- Round 2 "HALF GUIDED": the ghost is visible for the first half of the hidden time, then fades out.
- Rounds 3-10: fully hidden, as in v1 (corners, relay/objective, footstep ping, speed tags, two contacts keep working).
- Scoring for rounds 1-2 works normally (everyone gets easy points there).

### 3. Short intro before round 1 (every game; the booth always has new players)
- A wordless, animated 3-step intro, about 6-8 seconds total, skippable with a click, tap, Space or Enter:
  1. "WATCH IT RUN": the enemy runs along a corridor.
  2. "IT HIDES - KEEP FOLLOWING IT": fog drops, a dotted ghost keeps moving, countdown 3-2-1.
  3. "CLICK ON IT AT NOW!": an animated hand/cursor taps the ghost at NOW, with the perfect-hit effect.
- Big text, at most 5 words per step. Respect reduced motion (R): no shake, simpler fades.
- Attract screen: replace the 3 instruction lines with the same 3 steps ("Watch it run." / "It hides. Keep following it." /
  "Click on it at NOW."). Keep "CLICK TO PLAY".

### 4. Everything else that mentions the old rule
- Update round hints in src/rounds.js, the insight texts in src/insight.js, the late message ("click before the ring
  closes" becomes "click at NOW"), README "How to play", and the second-screen board legend if needed.
- The speed tag (SPRINT x1.5 / WALK x0.5), the footstep ping and the two-contact rounds must still be fair with the new
  timing. The two-contact question must appear clearly at the start of the fog.

## Rules for this task
- Zero dependencies, no network, no CDNs. Keep `dist/last-seen.html` a single offline file.
- Do not push anything to GitHub. Do not change files outside D:\games\last-seen.
- Keep the code style and the pure-logic / render split. Keep the debug hooks for now.
- Use high effort. Think about fairness: a perfect predictor that only uses what is on screen must still hit the exact spot.

## Tests (must all pass)
- Update the existing tests to the new timing. Keep: determinism, fairness (perfect predictor = 0 error on every round,
  many seeds), scoring, insight, leaderboard, the 500-game soak, and the build test.
- Add tests: every hidden time is a whole number of beats; the countdown shows N..1 then NOW at exactly the scoring time;
  round 1 ghost visible for the whole fog; round 2 ghost visible for exactly the first half; intro is skippable and
  never blocks the booth loop (attract -> play -> results -> attract).
- Simulated players must still separate: ideal >> expert-human model >> straight-line guesser >> naive >> random.
  Report the new means.
- Run: node --test "tests/*.test.js" and node build.mjs.

## Finish
- Append a "v2" section to BUILD_LOG.md: what changed, why (Omair's play-test), the test numbers, and the honest line:
  "v2 changes made in WebStorm with Claude Code (terminal), directed by Mohammed Omair."
- Commit with the message: "v2: smoke-shooter look, intro, guided rounds and countdown (Omair play-test fixes)". Do not push.
- Print a short summary of what changed and what still needs a human play-test.
