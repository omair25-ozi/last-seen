# SCOUTED

**Get scouted in 90 seconds.**

SCOUTED is an esports booth game. A fan walks up, clicks once, and plays three 25-second mouse-only drills.
Then they get a pro-style **scouting card**: three ratings, an overall rating out of 99, a role and a tier.
They add three initials, their card goes on the live leaderboard on a second screen, and the game resets
itself for the next fan.

Built for the Cloud9 x JetBrains hackathon, Category 3 "Event Mini Game". Version 2.1 (v1 was "Last Seen").

> Fan-made booth game. Not affiliated with or endorsed by Cloud9 or JetBrains.
> All art and sound is original and made in code. No third-party game names, maps, characters or assets are used.

---

## How it plays

Controls: **mouse only, left click.** Each drill opens with one icon, one word and up to four small words.
There is no tutorial to read: on a fan's first run a ghost hand plays each drill for 3 seconds (WATCH), then it is
YOUR TURN. Any click skips the demo, and PLAY AGAIN leaves the demos out.

| Drill | On screen | What it measures |
|---|---|---|
| **FLICK** | CLICK THE TARGETS | **AIM**: reaction, accuracy, headshot share. Targets shrink (60 to 34 px) and die faster (2.0 to 1.0 s) |
| **READ THE SMOKE** | SHOOT WHERE IT IS | **GAME SENSE**: an enemy runs into smoke, 3-2-1, shoot where it is *now*. Five reads: ghost visible, fainter ghost, hidden, one that brakes, one that turns. A click up to 0.15 s before NOW still counts |
| **HOLD** | SHOOT ONLY REAL PEEKS | **DISCIPLINE**: shadows, footsteps and shoulder jiggles try to bait a shot. Only a full peek counts |

**Difficulty**

One click anywhere on the title screen starts NORMAL. Two buttons below start EASY or PRO instead.

| | EASY | NORMAL | PRO |
|---|---|---|---|
| FLICK target life | 2.6 to 1.4 s | 2.0 to 1.0 s | 1.4 to 0.7 s |
| FLICK target radius | 70 to 44 px | 60 to 34 px | 50 to 26 px |
| SMOKE count beat / shot window | 0.9 s / 1.3 s | 0.75 s / 1.0 s | 0.6 s / 0.8 s |
| SMOKE ghost shown on | reads 1-3 | reads 1-2 | read 1 |
| HOLD fakes | about 25% | about 40% | about 50% |
| HOLD real peek stays up | 1.0 to 0.7 s | 0.7 to 0.45 s | 0.55 to 0.4 s |
| Ratings multiplied by | 0.85 | 1 | 1.1 (max 99) |

Each level has its own leaderboard, and the card carries a level badge.

**The card**

- OVR = rounded mean of the three ratings (each 0-99).
- Role: highest rating wins. AIM = ENTRY FRAGGER, GAME SENSE = SHOT CALLER, DISCIPLINE = ANCHOR.
  If the ratings are within 8 of each other: FLEX.
- Tier: 0-49 ROOKIE, 50-69 RANKED, 70-84 SEMI-PRO, 85-99 PRO PROSPECT.
- Real stats: reaction (from seeing a target to hitting it, FLICK and HOLD), FLICK accuracy, average smoke error
  (with "3/5 on time" when some shots were too early or too late), times baited.
- One line against a pro benchmark. It is a **placeholder** ("SAMPLE PRO", 88 OVR), not a real player's score.

---

## Booth setup (no Wi-Fi needed)

1. On any machine with Node 20+: `node build.mjs`. This writes **`dist/scouted.html`**: one file with
   everything inside. No server, no internet.
2. **One screen:** copy that file to the booth laptop and double-click it (tested in Chrome). Click
   **FULL SCREEN** (or press F).
3. **Two screens:** click **2ND SCREEN** on the title screen (or press B). Drag the new window to the second
   monitor and press F11. It shows today's NORMAL top 10, PRO TOP 3, the latest card, what is being played right now, today's
   player count and today's average reaction. Both windows must be opened from the same file in the same browser.
4. **Music:** press **M** to turn the music on or off; the sound effects stay on. (While initials are being typed, M is
   just a letter.) Browsers allow sound only after the first click on the page, so click once after opening it.
5. Between players nothing needs doing:
   - the card returns to the title screen after 20 seconds without input,
   - a run with no click for 12 seconds during a drill is dropped and nothing is saved,
   - the TODAY board starts fresh at midnight by itself.

**Same drills for everyone (tournaments):** add `?seed=finals` (any word) to the address. Everyone then gets
identical drills and that seed has its own board. Without it, each player gets a new sequence, so people in
the queue cannot learn the fakes by watching.

**Clearing the leaderboard:** scores live in the browser's localStorage under keys starting `scouted.v1.`.

---

## Development

No dependencies. Node 20 or newer (tested on Node 24).

```bash
node serve.mjs                  # dev server: http://127.0.0.1:5173 (ES modules need http, not file://)
node --test "tests/*.test.js"   # or: npm test
node build.mjs                  # single offline file: dist/scouted.html
```

| File | What it does |
|---|---|
| `src/config.js` | Shared constants: 1920 x 1080 stage, timings, drill names |
| `src/flick.js`, `src/smoke.js`, `src/hold.js` | The three drills, as pure seeded logic |
| `src/levels.js` | EASY, NORMAL, PRO: every number that differs |
| `src/session.js` | One run: intro, ghost demo, 3-2-1-GO, drill, for each drill |
| `src/demo.js` | The 3-second ghost demos |
| `src/ratings.js` | Ratings, OVR, role, tier |
| `src/bots.js` | Simulated players: calibrate the ratings, play the attract demo |
| `src/app.js` | Booth state machine: attract, play, card, initials, idle and walk-away resets |
| `src/leaderboard.js` | Local leaderboard, day stats, bad-word filter, storage caps, pro benchmark |
| `src/sync.js`, `src/board.js` | Messages between windows; the second screen |
| `src/render.js`, `src/art.js`, `src/cardfx.js` | Scenes and effects; the painted art; sparks and confetti on the card |
| `src/audio.js`, `src/music.js` | WebAudio sounds and mixer; the music loop |
| `src/ui.js`, `src/input.js`, `src/main.js` | Card and initials, mouse, browser entry point |

Everything a drill does advances through `update(dt)` from a seed: no timers, no DOM. That is how the tests
play thousands of sessions, and results are measured in stage pixels, so they do not depend on the monitor.

Test results, the bot table and soak numbers are in [BUILD_LOG.md](BUILD_LOG.md).

## Known limits

- Ratings are calibrated against simulated players, not yet against real ones.
- The bad-word filter is a short fixed list of 3-letter strings.
- The leaderboard is local to one browser on one machine (by design: no network).
- Built for a mouse. Touch is not supported or tested.

## License

MIT. Copyright (c) 2026 Mohammed Omair. See [LICENSE](LICENSE).
