# Last Seen

**The enemy vanished into the fog. Where is it now?**

Last Seen is a 70-second browser mini game about prediction under fog of war. You watch an enemy
marker move on a top-down radar map. It goes dark. A ring counts how long it keeps moving.
You click where it will be when the ring closes. Then the game shows where it really went.

Built for the Cloud9 x JetBrains hackathon, Category 3 "Event Mini Game". Version 1.

> Independent fan project. Not made, endorsed or sponsored by Cloud9 or JetBrains.
> All names, map art and sounds are original. No third-party game names, maps, characters or assets are used.

---

## How to play

1. **Watch it move.** A dot drops on the map every tick (0.25 s), so the gap between dots shows its speed.
2. **It goes dark.** The ring at the last-seen point has one segment per tick it keeps moving.
3. **Click where it will be when the ring closes.** One click per round. Ten rounds.

Rule of thumb: *one ring segment = one dot gap, along the corridor.*

The ten rounds ramp up:

| Rounds | Name | What is new |
|---|---|---|
| 1-2 | OPEN LANE | Straight line, constant speed |
| 3-4 | CORNERS | It follows the corridors round corners |
| 5-6 | READ THE TARGET / LISTEN | A junction in the dark. Either it heads for the marked relay (shortest way), or a footstep ping (sound **and** a visible ring on the map) shows which branch it took |
| 7-8 | SPEED TELL | A SPRINT ×1.5 or WALK ×0.5 tag appears before it vanishes |
| 9-10 | TWO CONTACTS | Two enemies (orange circle, pink square). When the fog drops you are asked for one of them |

Every round is fair: a player who follows the rules can predict the exact spot (this is tested, see below).

**Scoring:** up to 1,000 points with a smooth Gaussian falloff, +250 for a PERFECT (within half a body-length),
and a streak bonus for consecutive hits. Grades: PERFECT, GREAT, GOOD, CLOSE, MISS.

**End screen:** total score, title (ROOKIE, SCOUT, TRACKER, HUNTER, ORACLE), today's position, a per-round
score card, and one personal insight worked out from your clicks, for example
*"You click behind fast enemies: aim ~1 body-length further ahead"* or
*"You guessed the wrong path at 2 of 2 junctions: watch the marked relay and the footstep ping."*

### Controls

| Input | Action |
|---|---|
| Click / tap | Play, place your guess, skip the reveal |
| Space / Enter | Start, play again, skip the reveal |
| Letter keys, Backspace, Enter | Initials (or use the on-screen keyboard) |
| M | Sound on / off |
| R | Reduced motion on / off (starts from the operating system setting) |
| F | Fullscreen |
| B | Open the second-screen leaderboard window |

---

## Booth setup (no Wi-Fi needed)

1. On any machine with Node 20+: `node build.mjs`. This writes **`dist/last-seen.html`**, one file with
   everything inside (HTML, CSS, JavaScript, synthesised sounds). No server, no internet.
2. Copy that one file to the booth laptop and double-click it (Chrome or Edge recommended). Press **F** for fullscreen.
3. **Second monitor:** click **2ND SCREEN** (or press **B**). A window opens with `?screen=board`.
   Drag it to the second monitor and press F11. It shows:
   - the live leaderboard (today and all-time),
   - the **crowd view**: every click made today on the most recent round, drawn as a heatmap against the
     enemy's true position, plus the median miss,
   - a live "NOW PLAYING · ROUND 4/10" ticker.

   The two windows talk through `BroadcastChannel` and `localStorage` events, with a 1.5-second polling
   fallback. Both must be opened from the same file path in the same browser.
4. Between players nothing needs doing: the results screen returns to the attract demo after 20 seconds idle,
   and every game starts from a fully reset state.

**Daily seed:** everyone who plays on the same day gets the same ten rounds in the same order (the seed is the
local date, for example `2026-12-22`). That is what makes the crowd heatmap meaningful. To run a custom
challenge add `?seed=anything` to the address, for example `last-seen.html?seed=finals`.

**Clearing the leaderboard:** scores live in the browser's localStorage under keys starting `lastseen.v1.`.
Clear them from the browser's developer tools (Application, Local Storage) if you want a fresh board.

---

## Development

No dependencies. Node 20 or newer (tested on Node 24).

```bash
node serve.mjs            # dev server: http://127.0.0.1:5173  (ES modules need http, not file://)
node --test "tests/*.test.js"   # or: npm test
node build.mjs            # single offline file: dist/last-seen.html
```

`index.html` loads `src/main.js` as ES modules, so open it through `serve.mjs`. The built
`dist/last-seen.html` works straight from `file://`.

### Code layout

| File | What it does |
|---|---|
| `src/config.js` | Shared constants (map size, tick length, timings) |
| `src/rng.js` | Seeded RNG, daily seed, `?seed=` |
| `src/geom.js` | Polyline maths |
| `src/map.js` | The corridor graph, mirrored variants, shortest paths |
| `src/enemy.js` | Path walking and the speed profile |
| `src/rounds.js` | Difficulty ramp and round generation (with fairness constraints) |
| `src/scoring.js` | Points, grades, streaks, titles |
| `src/insight.js` | Click analysis and the one personal tip |
| `src/players.js` | Simulated players (also drive the attract-mode demo) |
| `src/game.js` | One play-through as a pure state machine (`update(dt)`, `click(x, y)`) |
| `src/app.js` | Booth state machine: attract, play, results, initials, idle reset |
| `src/leaderboard.js` | Local leaderboard, bad-word filter, crowd clicks, storage caps |
| `src/sync.js` | Cross-window messages, no network |
| `src/render.js` | Canvas renderer (map units, scales to any screen) |
| `src/audio.js` | WebAudio synth, self-cleaning voices |
| `src/input.js`, `src/ui.js` | Pointer/keyboard, DOM overlays |
| `src/board.js` | Second-screen mode |
| `src/main.js` | Browser entry point |

All game logic (everything above `render.js` in the table) runs in Node with no DOM, which is how the tests
play thousands of games.

### Tests

`node --test "tests/*.test.js"` runs 42 tests. Results from the v1 run on 22 Dec 2026 (Node 24, Windows 11):

- **Determinism:** same seed gives identical rounds, paths and positions; 400 seeds generate every planned
  round type with zero fallbacks.
- **Fairness:** a predictor that only sees what is on screen (dots, ring, tag, relay, ping) and follows the
  rules lands within 0.000000 map units of the true position on all 3,600 enemies across 300 seeds.
- **Scoring:** monotonic in distance, bounded 0 to 1,250 per round, integer.
- **Skill matters** (200 daily seeds each, full games through the real state machine, max 14,000):

  | Simulated player | Mean total | SD |
  |---|---:|---:|
  | Ideal (knows every rule) | 14,000 | 0 |
  | Expert human model (8% distance error, 10-unit click jitter) | 11,329 | 714 |
  | Straight-line guesser (knows speed, ignores walls) | 4,898 | 995 |
  | Naive (clicks the last-seen point) | 936 | 89 |
  | Random clicker | 349 | 285 |

  Ideal is 15x naive; naive is 2.7x random.
- **Insight:** constructed click patterns produce the right tip (behind on fast enemies, wrong junction,
  ignored speed tag, wrong contact, aimed through walls, too late, praise).
- **Leaderboard:** sort, top-10 limit, daily filter, bad-word filter, size caps, corrupted storage.
- **Soak:** 500 full games back to back through the booth state machine (attract, play, results, initials,
  20 s idle reset), with the real renderer drawing into a fake canvas: no exceptions, listener counts constant,
  zero timers created, particles capped at 180 (peak 70), storage flat once its caps are reached (about 80 KB),
  heap about 14 MB at the end. 1.1 million frames (10.3 hours of play) in about 7 seconds.
- **Build:** one HTML file, no external references, bundle parses.

---

## Design notes

- **The skill is real.** Competitive players constantly predict where an enemy is from the last thing they
  saw or heard: speed, corridors, objectives, footsteps, rotations. Last Seen isolates that one skill into a
  ten-click test, and the end-screen insight turns a score into something you can practise.
- **Learnable rule, no tutorial.** The dots and the ring use the same unit (one tick), so "count the segments,
  step that many dot gaps along the corridor" is enough to be perfect. The reveal draws the hidden path with one
  hollow dot per segment, so players learn the rule from the first miss.
- **Fair by construction.** Round generation rejects any layout where the answer is not predictable from what is
  on screen (no hidden coin-flip junctions, junction choices must be clearly shortest, pings fire early enough
  to react). The fairness test proves it on every generated round.
- **Fast and booth-friendly.** About 6-7 seconds per round, 10 rounds, one click each. Attract demo, 20 s idle
  reset, no timers or listeners that can leak, single offline file.
- **Daily seed + crowd view.** Everyone gets the same rounds on the same day, so the second screen can show
  "where the crowd thought it was" against the truth. That is a talking point for people waiting in line.
- **Accessible.** Colour-blind-safe palette (orange vs sky blue vs pink) plus shape differences (circle vs square)
  and names in prompts; every sound cue (the footstep ping) has a matching visual ring; reduced-motion mode;
  mouse, touch and keyboard; text sized to read from 2 m on a 1080p monitor.

## Known limits (v1)

- One map layout ("FOUNDRY") with four mirrored variants chosen by the daily seed.
- The bad-word filter is a short fixed list of 3-letter strings.
- The leaderboard is local to one browser on one machine (by design: no network).

## License

MIT. Copyright (c) 2026 Mohammed Omair. See [LICENSE](LICENSE).
