# Contest video: how it was made

`last-seen-contest-v3-draft.mp4`: 2:54, 1920x1080, 60 fps, about -16 LUFS, for v3.6. Captions only, no voice. The MP4 and the raw clips are not in Git.

What is new against v2 (2:39, from v3.5.1): the scenes about the take-home code, and an end card with a real code. It starts the nine clouds of the `pro` clip,
of which the video shows six (seed `v1941`), with 4,484 points to beat, a run of the game's simulated first-timer (`BOTS.realFirstTimer`, bot seed `q0`).
The booth clip, the second screen and the operator panel were recorded again from v3.6. Title, both runs on fixed seeds and the `?seed=` board are
still the clips from v3.5.1: v3.6 looks the same there. These scenes were made on 26 Dec 2026 with Claude Code in the Claude desktop app, outside WebStorm.

The first cut (`last-seen-contest-v1.mp4`, 2:30, from v3.3 and v3.4.1) mixed two brightness ranges: screencast scenes were full range, the
others TV range, so some players could show scenes too dark or too bright. Since v2 every part leaves the cutter in the same range (BT.709, TV).

## Tools

| Part | Tool |
|---|---|
| Script, recording and cut | Claude Code (Claude Opus 5.6), from task file `docs/prompts/09-video.md` |
| Game picture and sound | the game's own clip recorder, in headless Chrome with a new empty profile and no network |
| Second screen (NEW #1), level buttons, operator panel | Chrome's screencast. The clip recorder does not paint the panel, and two recorders at once gave black pictures. The mouse pointer and click rings are added by `record.mjs`; the red recording dot is hidden |
| Cut, captions, cards, loudness | ffmpeg |
| WebStorm still | supplied in `stills/`, not made here |

No stock footage and no AI video. Music and effects are the game's own. The game code was not changed for the video. `booth`, `board`, `panel`, `phoneup` and `phone` are from the built v3.6 file, `title`, `pro`, `first` and `seed` from the built v3.5.1 file.

## Who plays

Nobody real. The players are the game's own simulated players (`src/bots.js`), aiming and clicking with mouse events in real time; the end card says so.
AAA, BOT, BBB and so on are sample initials, and the runs already on the board were simulated before recording.
`?autobot=4` from the task was not used: it plays many times faster than real time, has no sound and shows a chart over the game.

| Clip | What it is |
|---|---|
| `pro` | pro bot, seed `v1941`: HEADSHOTs, turn, brake, decoy ignored, CLOUD 9 |
| `first` | first-timer bot, seed `v541`: double-back MISS, BAITED, TRIGGER HAPPY card |
| `booth` + `board` | one pro bot run on a normal booth day, and the second screen during that run |
| `panel` | level buttons, five corner clicks, 6 READS, a six-read run |
| `seed` | second screen with `?seed=FINALS` |
| `phoneup`, `phone` | the code of the booth run opened in a phone-sized browser window (390 x 844, then 844 x 390, taps by script): start screen, then the whole duel by a pro bot that wins on these clouds. The phone around it is a drawing |
| `title` | title screen; its music also runs under the cards and stills |

## Numbers

| On screen | From `BUILD_LOG.md` |
|---|---|
| 32% / 58% / 89% | v3.5, bot table, NORMAL (31.7, 58.2, 88.7) |
| 138 of 138 tests, 500-run soak | v3.6 |
| 144 fps in play | v3.3, "Speed": waves 1 to 3, headless Chrome, 144 Hz limit. Title, demo and card had 137 to 144 |
| about 80 s a run | v3.5: first run with the demo, NORMAL, 80.2 s up to the card, simulated |
| commit f2fc938, v3.4 inspections | Git log, `BUILD_LOG.md` and `docs/JETBRAINS.md` |

Scores inside the game pictures are whatever that run scored.

## Changed from the shot list

- "about 72 s a player" is now "about 80 s a run". A new fan gets the demo; PLAY AGAIN without it is about 74 s.
- "every path, every shot" is now "where every enemy really was". Since v3.1 the card shows only the last read with path and shot, the others as dots.
- v3 only: LEVELS, `?seed=`, the staff panel and the numbers are 0.6 to 2 s shorter, to make room for the phone. The end card is 2 s longer.
- "They brake. They turn." is now turn first, then brake: the order in the recorded run.

## Stills

Real WebStorm screenshots, not made by a script. A missing one becomes a dark card with "WebStorm still to add".

- `webstorm-project`: project tree, branch and Junie's changed files (2x crop)
- `webstorm-commit-v3.2`: the Git log with Junie's commit f2fc938 (23 Dec)
- `webstorm-decisions`: DECISIONS.md open in WebStorm (23 Dec)

## Build it again

```
node build.mjs                    # dist/last-seen.html
node video/record.mjs             # raw clips, about 11 minutes; or only some: node video/record.mjs pro first
node video/make-video.mjs         # the MP4, about 4 minutes; or only some scenes: node video/make-video.mjs end numbers
```

Needs Node 22 or newer, Chrome and ffmpeg on Windows (Segoe UI fonts). Texts, order and lengths are in `captions.json`. Cuts are tied to game events
("read 3", "card"), so they still fit after a new recording. A new recording can differ by a few points.
