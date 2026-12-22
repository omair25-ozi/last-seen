# Task 03: turn Last Seen into SCOUTED, "get scouted in 90 seconds"

Approved by Omair on 22 Dec 2026 (see DECISIONS.md). Plan and sources: D:\games\research\WINNING PLAN.md.
This is for the Cloud9 x JetBrains contest, Category 3 "Event Mini Game" (a booth game).

Read first: DECISIONS.md, BUILD_LOG.md, README.md, src/app.js, src/game.js, src/board.js, src/leaderboard.js,
src/sync.js, src/render.js, src/audio.js, tests/. Reuse what fits; replace what doesn't.

## The product in one paragraph
A fan walks up to a booth laptop, clicks once, and plays three 25-second mouse-only drills: FLICK (aim),
SMOKE READ (game sense) and HOLD (discipline). Then they get a pro-style **scouting card**: three ratings
(0-99), an overall rating (OVR), a role and a tier. They type 3 initials and their card goes on the live
leaderboard on a second screen. The game then resets itself for the next fan. One full session is about
90-110 seconds. It must be understood with **no tutorial** (the contest brief says this word for word).

## Hard rules
- Zero npm dependencies. Plain JS modules, canvas 2D, WebAudio. Works fully offline, including from
  `file://` after `node build.mjs` (single-file dist, no external src/href, no network requests).
- All art and sound drawn or generated in code. No fonts downloaded; use system fonts.
- **No Riot/Valve/Activision IP**: no VALORANT, LoL, CS names, agents, weapons, maps, HUD look or sounds.
  Generic esports words are fine (smoke, peek, headshot, clutch, entry, anchor).
- No Cloud9 or JetBrains logos in this task. Colours only. Small footer text on the attract screen:
  "Fan-made booth game. Not affiliated with or endorsed by Cloud9 or JetBrains."
- Mouse only (left click). The click that starts a session from attract must not count as a shot.
- Change STORAGE_PREFIX to `'scouted.v1.'` so old Last Seen scores never mix in.
- Keep everything deterministic from a seed (the Node tests depend on this). No setTimeout/setInterval
  inside game logic; logic advances through update(dt) like v1.
- 60 fps on a mid laptop at 1920x1080. Canvas sized with devicePixelRatio. Readable from 3 metres:
  scores and big words at least 48 px, nothing important under 24 px.
- Do not push. Do not add a remote.

## Look and feel (Omair said v1 "looks bad"; this matters as much as the logic)
- Dark navy arena (`#050B1E` to `#0A1A3A` gradient) with a faint neon grid; accents in sky blue `#00AEEF`
  and white; the enemy is a warm glowing orange `#FF7A1A` figure seen from above (body + head + direction).
- Custom crosshair cursor (hide the system cursor over the canvas). Every shot: muzzle flash at the
  crosshair, short tracer, sound. Hits: spark burst, small screen shake (max 6 px, 120 ms), a short hit-stop
  (about 60 ms), floating "+points" text. Big hits: "HEADSHOT" / "BULLSEYE" callout.
- Smoke = soft layered particle clouds that swirl slowly and burst outward on reveal.
- Drill intro card (1.4 s): a big icon + one word + max 4 small words, then "3-2-1-GO" in 0.9 s:
  - FLICK: "CLICK THE TARGETS"
  - READ THE SMOKE: "SHOOT WHERE IT IS"
  - HOLD: "SHOOT ONLY REAL PEEKS"
  That is the only instruction. No tutorial screens, no paragraphs.
- A thin top bar during play: drill name, time left as a draining bar, points. Big and simple.
- Sounds (WebAudio, generated): shot, hit, miss, countdown beeps (last beep higher), smoke burst,
  fake-peek footstep, card reveal fanfare. A mute key is not needed in this task.

## Drill 1: FLICK (aim), 25 s
- One target at a time at a seeded random position (keep 120 px from edges and away from the top bar).
  Target = glowing ring with a bright centre.
- Target lifetime shrinks from 1.3 s to 0.6 s over the drill; radius shrinks from 50 px to 26 px
  (in 1920x1080 design pixels; scale with the canvas).
- Hit = click inside the radius. Centre hits (inner 35%) = "HEADSHOT" bonus.
- Record per target: hit/miss/expired, reaction ms (spawn to click), distance from centre.
  A click that misses every target counts as a miss.
- Rating **AIM 0-99** from average hit reaction, accuracy (hits / (hits + misses + expired)) and headshot
  share. Tune with bots (see Tests) so the targets below are met.

## Drill 2: READ THE SMOKE (game sense), about 25 s, 6 reads
Each read:
1. WATCH (about 1.0 s): the orange enemy runs in a straight line across the open arena, leaving fading
   footprints.
2. SMOKE: it runs into a big smoke cloud and disappears.
3. COUNT: a huge "3 - 2 - 1" in the centre with beeps (0.45 s per beat). The enemy keeps moving hidden.
4. NOW: "SHOOT!" flashes. The player has 0.7 s to click where they think the enemy is right now.
   A click before NOW = "TOO EARLY", 0 points for that read. No click = "TOO LATE", 0 points.
5. REVEAL (about 0.8 s): smoke bursts, the enemy appears at its true position, a line joins the shot to
   the enemy, and a label shows BULLSEYE (< 30 px) / CLOSE (< 90 px) / MISS, with points.
- The smoke must fully cover the hidden path, so the answer is always inside the smoke.
- Read 1: a faint ghost of the enemy is visible in the smoke (35% opacity). Read 2: 15%.
  Reads 3-6: fully hidden. Read 5: the enemy visibly starts slowing down just before the smoke (that is the
  hint) and stops inside it. Read 6: the enemy turns once inside (a single footstep ripple at the smoke edge
  shows the turn direction). Speeds vary from slow to fast.
- Record per read: error in px, early/late, click time after NOW.
- Rating **GAME SENSE 0-99** from average error (and early/late reads count as large errors).

## Drill 3: HOLD (discipline), 25 s
- The view shows a corner/doorway edge in the arena. The crosshair is free (mouse), but the player only
  needs to click; the shot fires at the crosshair and the enemy appears near the crosshair line.
  Keep it simple: a hit is any click while the real peek is on screen.
- A seeded sequence of 6-8 events with random gaps (0.8-2.5 s): REAL PEEK (enemy steps out and stays up to
  0.7 s, shrinking to 0.45 s later) and FAKES (shadow flicker, footstep sound with a shadow, a 120 ms
  shoulder "jiggle"). About 40% fakes.
- Click during a real peek = hit, record reaction ms. Click during or after a fake (with no real peek up)
  = "BAITED!" (penalty). Real peek with no click = "MISSED".
- Rating **DISCIPLINE 0-99** from real-peek reaction speed, hit share and baited count.

## The scouting card (end screen, made to be photographed)
- Animated reveal: three bars (AIM, GAME SENSE, DISCIPLINE) fill up one by one with a sound, then a big OVR.
- OVR = round(mean of the three ratings).
- Role from the profile: highest rating AIM -> "ENTRY FRAGGER", GAME SENSE -> "SHOT CALLER",
  DISCIPLINE -> "ANCHOR"; if max - min <= 8 -> "FLEX".
- Tier from OVR: 0-49 ROOKIE, 50-69 RANKED, 70-84 SEMI-PRO, 85-99 PRO PROSPECT.
- Real stats in small text: avg reaction ms, accuracy %, avg smoke error px, baited count.
- One comparison line against a **PRO BENCHMARK** row clearly labelled "SAMPLE PRO (placeholder)" with
  a stored default (e.g. OVR 88) until booth staff set a real one in a later task.
- "Today you are #N of M" once initials are saved.
- Initials: 3 letters, existing sanitize + blocked-word logic from leaderboard.js, keyboard + on-screen
  letter buttons (mouse only must work). Skip button.

## Booth behaviour
- ATTRACT: a bot plays all three drills on a loop (short versions are fine) with a big pulsing
  "CLICK TO GET SCOUTED" and a top-5 ticker. Click anywhere to start.
- RESULTS/CARD: after 20 s with no input, back to ATTRACT (keep RESULTS_IDLE).
- **New: abandoned session reset.** If there is no click at all for 12 s during a drill, end the session
  without saving and go back to ATTRACT.
- Leaderboard ranks by OVR, then by total raw points, then earlier time. Keep TODAY / ALL-TIME tabs,
  pruning and caps from v1.
- Second screen (`?screen=board`): big TODAY board (rank, initials, OVR, role), latest card, a "NOW
  PLAYING: FLICK / SMOKE / HOLD" status line, today's players count and today's average reaction ms. Remove the
  old crowd heatmap if it no longer fits. Same sync as v1 (BroadcastChannel + storage events + polling).
- Keep `window.__lastSeen`-style debug hooks for now but rename them `window.__scouted` and
  `window.__scoutedBoard` (they will be removed before the final submission).

## Tests (Node, `node --test`) — must all pass
- Keep tests for modules you keep (leaderboard, sync, build). If you delete a module, delete its tests
  and say so in BUILD_LOG.
- New tests:
  1. Each drill is deterministic for a seed (same events, same scores for the same inputs).
  2. Ratings are always integers 0-99 and get better (never worse) as bot skill improves.
  3. Role and tier rules exactly as above, including the FLEX rule.
  4. Session flow: attract -> FLICK -> SMOKE -> HOLD -> card -> initials -> leaderboard -> attract.
  5. Starting click from attract is not a shot.
  6. Abandoned session (12 s no click) returns to attract and saves nothing.
  7. TOO EARLY / TOO LATE / BAITED / MISSED cases.
  8. **Bots separate**: build bots with skill parameters (reaction ms, aim noise px, prediction noise,
     bait chance). Over 200 seeded sessions each, mean OVR must be:
     random clicker < 15; "first-timer" (reaction ~420 ms, big noise, bites 40% of fakes) 40-58;
     "good gamer" (~300 ms, medium noise, bites 15%) 62-78; "pro-like" (~210 ms, small noise, bites 3%)
     86-96. Print the table in the test output and copy it into BUILD_LOG.
  9. Soak: 500 full bot sessions in a row in Node; heap stays flat (report start/end MB) and storage
     stays under its caps.
  10. Build: `node build.mjs` makes one file with no external src/href and no fetch/XHR/WebSocket.

## Finish
- Update README (what it is, how to run on one or two screens, controls: mouse only) and the attract/title
  text. Game name: **SCOUTED**. Tagline: "Get scouted in 90 seconds."
- BUILD_LOG: add a "v2 SCOUTED" section with what changed, the bot table, soak numbers, file size, and the
  line: "v2 changes made in WebStorm with Claude Code (terminal), directed by Mohammed Omair."
- Run `node --test` and `node build.mjs`; both must pass.
- Commit (do not push): `v2: SCOUTED - three booth drills and scouting card (Omair's approved plan)`.
- In your final message, list anything you could not do or are unsure about.
