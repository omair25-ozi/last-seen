# LAST SEEN

**The enemy ran into the smoke. Where are they NOW?**

LAST SEEN is a one-button mouse shooter for an esports booth, with one rule. You watch an enemy run. Smoke swallows it. 3, 2, 1:
shoot where the enemy is **now**. After six or nine reads the card shows the truth: where every enemy really went, where you shot, how
far off you were and how close to the beat. Three initials put you on the live leaderboard on a second screen, and the game
resets itself for the next fan.

**Play it in the browser: https://omair25-ozi.github.io/last-seen/** (leaderboard screen: https://omair25-ozi.github.io/last-seen/?screen=board)

Built for the Cloud9 x JetBrains hackathon, Category 3 "Event Mini Game". Version 3.6.

> Fan-made booth game. Not affiliated with or endorsed by Cloud9 or JetBrains.
> All art and sound is original and made in code. No third-party game names, maps, characters or assets are used.

---

## How it plays

Controls: **a mouse, left click.** (Space or Enter also shoots where the mouse points, for players who cannot click well.) There is no tutorial to read. On a fan's first run a ghost hand plays one read (WATCH), then
it is YOUR TURN. Any click skips the demo. After a run, PLAY AGAIN starts at once on the same level, and NEXT PLAYER goes back to the title with the demo and the choice of level. A first run takes about 80 seconds with the demo.

| Wave | What the enemy does in the smoke |
|---|---|
| **1** | Runs straight on, faster each time. In the first reads it shimmers through the smoke |
| **2** | Brakes and stops, turns off once, or **doubles back**. Each has a fair hint: footprints that bunch up, or a ripple where it is now heading |
| **3** | A mix, plus **decoys**: a hollow runner without a weapon bursts out during 3-2-1. Shoot it and you were BAITED. The real enemy is still in there |
| **CLOUD 9** | The ninth and last cloud is sky blue and pays **double**. A lost run can still be saved, a safe one can still be lost |

- One shot per read: HEADSHOT (under 30 px off), HIT (60), CLOSE (120), MISS. A MISS pays nothing and says how far off it was. Before NOW is TOO EARLY, after the window TOO LATE.
  A click up to 0.15 s before NOW still counts.
- A read is worth up to 1000 points: 850 for the place, 150 for the beat. Three good reads in a row start a streak: x1.1, rising to
  x1.5 at most. The last cloud counts twice. A perfect nine-read run on NORMAL is 13,000.
- The bar at the top names the next player to beat on today's board: BEAT KAI 6,400, then PASSED KAI!, up to YOU ARE #1.

**Difficulty**

One click anywhere on the title screen starts NORMAL. Two buttons under CLICK TO PLAY start EASY or PRO instead.

| | EASY | NORMAL | PRO |
|---|---|---|---|
| Count beat / shot window | 0.9 s / 1.3 s | 0.75 s / 1.0 s | 0.6 s / 0.8 s |
| Enemy shimmers through the smoke | reads 1-3 | reads 1-2 | read 1 |
| Score multiplier, so the same player gets about the same score | 0.98 | 1 | 1.02 |

Each level has its own leaderboard, quick runs of six reads have theirs, and the card carries a level badge.

**The card**

- The **truth replay**, three seconds long: the reads land one after another where the enemy really was. Each is called out (HIT +861)
  while the score grows, and CLOUD 9 is shown in full, with its hidden path and your shot. A click skips it.
- **TIMING**: average time off the beat over all shots, for example "38 ms early". **READ**: average distance from the enemy over the
  shots that were on time, for example "SHARP 41 px". **SCORE**, and BAITED if it happened.
- One title with the reason in your own numbers. The first rule that fits wins:

| Title | Rule |
|---|---|
| TRIGGER HAPPY | At least a third of shots before NOW (3 of 9, or 2 of 6) |
| COLD FEET | At least a third of reads without a shot (3 of 9, or 2 of 6) |
| SMOKE READER | 45 px or less off on average, at least 7 of 9 or 5 of 6 shots on time |
| METRONOME | 65 ms or less from the beat on average, at least 7 of 9 or 5 of 6 shots on time |
| LATE BLOOMER | a weak wave 1 and a better wave 3 |
| PATIENT | every shot of wave 3 on time, no decoy taken |
| GHOST CHASER | everybody else: shows the closest read |

- One line shows what the **PRO BOT** scored: a simulated player that really plays the same number of reads. It is not a real pro.

**Take it home**

A saved run gets a **QR code**, on the card and on the second screen, so a fan can scan it while the next one already plays. It opens the
game on a phone with **the same clouds** and one name to beat: TAP TO BEAT OMR. The card then says YOU BEAT OMR or OMR WINS, and a
button sends the same clouds on to the next friend. Who loses gets a **REMATCH** on the same clouds; the card then says "Try 2".
So one visit to the booth can travel further than the booth.

- The code is drawn by the game itself (`src/qr.js`), so the booth still needs no Wi-Fi. The fan's phone uses its own connection.
- The link holds three initials, the score, the level, the number of reads and the seed of the run. They stand behind the `#` of the address,
  which a browser does not send to the server. The game itself sends nothing anywhere. A phone keeps its own scores in its own browser.
- It leads to the address the game runs on. From a local file it leads to `PLAY_URL` in `src/config.js`: change that line for your own site.
- Anybody can edit a link. A score nobody can reach, a blocked name or a broken link starts the normal game.
- Staff can switch the code off in the operator panel (**QR CODE: ON**). With a fixed `?seed=` there is never a code: people in the queue could
  practise the clouds of the tournament with it.
- An upright phone gets its own start screen with the score to beat. The run then starts in full screen, turned sideways. Where a browser
  cannot do that (an iPhone, or a locked rotation) the game turns its own picture, and the player turns the phone.
- On a phone the letters are big and open after the result was seen, the card waits, and the title has a SOUND button.

---

## Booth setup (no Wi-Fi needed)

**Windows, two screens, one double-click:** run `booth/start-booth.bat`. It opens the game full screen on monitor 1 and
the leaderboard full screen on monitor 2, in Chrome or Edge, with one shared browser profile (`booth/profile`). With one
monitor the leaderboard opens as a window you can drag. Staff guide in 8 steps: [booth/README-BOOTH.md](booth/README-BOOTH.md).

**By hand, any system:**

1. On any machine with Node 20+: `node build.mjs`. This writes **`dist/last-seen.html`**: one file with
   everything inside. No server, no internet.
2. **One screen:** copy that file to the booth laptop and double-click it (tested in Chrome). Click
   **FULL SCREEN** (or press F).
3. **Two screens:** click **2ND SCREEN** on the title screen (or press B). Drag the new window to the second
   monitor and press F11. Both windows must be opened from the same file in the same browser.

**The second screen** shows today's top 10 (NORMAL, or the level that is being played right now), PRO TOP 3, the latest run (with
"TYPE YOUR INITIALS" while the player is still typing), the wave being played right now, today's player count and how many px off
they are on average. The run being played climbs the list as a live row. The result appears here only after the player has seen it on
the card. When somebody takes first place on any level, a **NEW #1** banner crosses the screen. Runs without a name stand on no board.

**Between players nothing needs doing in most cases:**

- the card returns to the title screen after 20 seconds without input, or after 30 while it shows a QR code,
- a run with no click and no mouse movement for 18 seconds is dropped and nothing is saved. If the next person takes the mouse before that, they get the old
  run: **Esc**, or **STOP RUN** in the operator panel, goes back to the title,
- the TODAY board starts fresh at midnight by itself, also when nobody is playing.

## Operator panel

Open with **Ctrl+Shift+O** or click the bottom-left corner five times within three seconds; close with
**Esc** or the large **CLOSE** button. The game freezes while it is open. The panel can set a real PRO benchmark (three-letter name,
TIMING, READ and SCORE) or use a clearly labelled **SAMPLE PRO (placeholder)**; select six or nine reads per run; turn sound on/off;
switch CLASSIC / DEBUG MODE; switch the take-home QR code on or off; stop the current run; record a clip; open the board window; export a CSV; and clear today's scores with a second confirmation
click. Clearing today keeps all-time entries. The CSV contains `initials, score, timing ms, read px, baited, title, level, reads, date-time UTC, local date-time`;
it excludes personal data. Sessions, average session length, abandonments and local storage use are shown in the panel. Settings
are saved under `lastseen.` and survive reloads.

The keyboard shortcuts for the existing booth actions are:

| Keys | What it does |
|---|---|
| Ctrl+Shift+R | Start recording a clip; again to stop and save it |
| Ctrl+Shift+B, or B | Open the leaderboard window |
| Ctrl+Shift+K | Switch to **DEBUG MODE** and back: purple look, a bug as the enemy, smoke full of code, developer titles. Scores and boards stay the same |
| M / F | Music on or off / full screen |
| Esc | One step back: from a run or a saved card to the title. (In full screen by F the first Esc only leaves full screen) |

(While initials are being typed, single letters are just letters.) Browsers allow sound only after the first click on the
page; `start-booth.bat` allows it from the start.

**Recording clips:** Ctrl+Shift+R, or add `?rec=1` to the address to start with the first click. The clip is a
1920 x 1080 webm with the game's sound and saves as `last-seen-clip-<time>.webm`. The red dot is not in the clip. Stop it before
closing the window, or the clip is lost. `?screen=board&rec=1` records the second screen, without sound.

**The name of the event on the card:** add `?event=City+Games` to the address. Without it the card says FAN BOOTH.

**Same reads for everyone (tournaments):** add `?seed=` and a word to the address. Everyone then gets
identical reads and that seed has its own board. Take a word nobody can guess, for example `finals-7kq2`: the game is public, so whoever
knows the word can practise. Without it, each player gets a new sequence, so people in
the queue cannot learn it by watching.

**Clearing the leaderboard:** scores live in the browser's localStorage under keys starting `lastseen.`.

---

## Built for a full booth day

`?autobot=500` makes a bot play 500 full sessions in the browser, about 110 times faster than real time, with every screen
drawn: title, nine reads, card, initials, leaderboard, title. It uses its own storage, so booth scores are safe.

![Heap size and frame rate over 500 sessions](docs/soak-chart.svg)

Measured with v3.5.1 in headless Chrome 159 on a laptop with integrated graphics, while another program was using the computer too:
14.6 hours of play in 8 minutes, 0 errors. The heap after clean-up was 3 MB at session 100 and 3.3 MB at session 500. The average was
92 to 126 fps in every stretch of 50 sessions, and the slowest second ran at 64 fps. Raw numbers: [docs/soak-report.json](docs/soak-report.json).

Repeat it: open `dist/last-seen.html?autobot=500` in Chrome started with `--enable-precise-memory-info` (without it Chrome rounds
the memory numbers), press **Download soak-report.json** at the end, put the file in `docs/` and run `npm run chart`.
`npm run soak` does the same 500 sessions in Node, without real drawing.

---

## Development

No dependencies. Node 20 or newer (tested on Node 24).

```bash
node serve.mjs                  # dev server: http://127.0.0.1:5173 (ES modules need http, not file://)
node --test "tests/*.test.js"   # or: npm test
node build.mjs                  # single offline file: dist/last-seen.html
npm run soak                    # 500 bot sessions in Node
npm run package                 # release/web/index.html and release/last-seen-web.zip (GitHub Pages, itch.io)
```

| File | What it does |
|---|---|
| `src/smoke.js` | The game: the nine reads, enemy and decoy movement, shots, points and streaks, as pure seeded logic |
| `src/levels.js`, `src/config.js` | EASY, NORMAL, PRO; shared timings and the 1920 x 1080 stage |
| `src/session.js`, `src/demo.js` | One run from intro to result; the ghost demo |
| `src/results.js`, `src/replay.js` | TIMING, READ and the titles; the truth replay |
| `src/bots.js` | Simulated players: calibrate the scoring, play the attract footage and the PRO BOT line |
| `src/app.js` | Booth state machine: attract, play, card, initials, idle and walk-away resets |
| `src/leaderboard.js`, `src/operator.js` | Local leaderboard, operator settings and stats, benchmark, crash recovery, CSV export and panel |
| `src/sync.js`, `src/board.js` | Messages between windows; the second screen |
| `src/duel.js`, `src/qr.js` | A run as a link and the duel that starts from it; the QR code encoder |
| `src/render.js`, `src/art.js`, `src/cardfx.js` | Scenes and effects; the painted art; confetti on the card |
| `src/callout.js` | Finds the place for 3-2-1, SHOOT NOW! and the result words where they cover neither the smoke nor the truth |
| `src/audio.js`, `src/music.js` | WebAudio sounds and mixer; the music loop |
| `src/operator-hooks.js` | Recorder, board and skin hooks used by the panel and keyboard shortcuts |
| `src/recorder.js` | Clip recorder |
| `src/skin.js` | DEBUG MODE colours and names |
| `src/autobot.js`, `src/soakview.js` | The bot that plays N sessions; its measurements and live chart |
| `tools/` | Web package, Node soak run, soak chart |
| `src/ui.js`, `src/input.js`, `src/main.js` | Card and initials, mouse, browser entry point |

Everything in a run advances through `update(dt)` from a seed: no timers, no DOM. That is how the tests
play thousands of sessions, and results are measured in stage pixels, so they do not depend on the monitor.

Test results, the bot table and soak numbers are in [BUILD_LOG.md](BUILD_LOG.md). How JetBrains tools were used:
[docs/JETBRAINS.md](docs/JETBRAINS.md).

## Known limits

- Scores and titles are calibrated against simulated players, not yet against real ones.
- The bad-word filter is a short fixed list of 3-letter strings.
- The leaderboard is local to one browser on one machine (by design: no network).
- Built for a mouse. The duel on a phone was played with simulated taps in Chrome's phone mode, upright and wide, not on a real phone. A finger is less exact
  than a mouse, so the friend at home has the harder job.
- Recording draws the game at 60 fps instead of the full screen rate, and can drop below 60 on a busy laptop (numbers in the build log).
- `booth/start-booth.bat` has been run with one monitor and Chrome only, not yet with two monitors or Edge.

## License

MIT. Copyright (c) 2026 Mohammed Omair. See [LICENSE](LICENSE).
