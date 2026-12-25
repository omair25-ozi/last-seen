# LAST SEEN: how JetBrains tools were used

Only what the repository and the screenshots show is listed here.

| Tool | What it did | Where to see it |
|---|---|---|
| WebStorm (project) | The project is a WebStorm project; the shared settings are committed | `.idea/` |
| WebStorm (run configurations) | Tests, Build, Serve and Soak start from the Run menu. The files were written by Claude Code in v2.2 | `.idea/runConfigurations/` |
| WebStorm terminal + Claude Code | v2 (SCOUTED, the version before LAST SEEN: three drills and the card), from task file 03 | `docs/prompts/03-scouted.md`, "v2" in `BUILD_LOG.md` |
| WebStorm terminal + Claude Code | v2.1 (play-test fixes, levels, graphics, sound), from task file 03b | `docs/prompts/03b-playtest-fixes.md`, "v2.1" in `BUILD_LOG.md` |
| JetBrains Air in WebStorm (the Air plugin built into WebStorm 2026.3) | The workspace the Junie session of 22 Dec 2026 ran in, as a local session in an editor tab: the task was sent there, the steps were followed and approved there, and the 19 changed files were listed there. Air's own session list marks it as launched by Air (`session-261222-141009-wf4c`). Claude Code was not run through Air | `video/stills/webstorm-junie-v3.2-commit.jpg` (the session tab and the New Session button) |
| Junie in WebStorm (JetBrains AI Ultimate licence; the panel showed the model GPT-6.1 Terra) | v3.2, from task file 05, on 22 Dec 2026: the operator panel, six-read runs, crash-safe score storage and 12 new tests (83 to 95). Omair sent the task in WebStorm at about 14:11. Junie used its 75-step limit once and was allowed 75 more; its shell commands (three clean-ups of already-ended processes) and the commit were approved one by one. Nothing was pushed by Junie | commit `f2fc938` (trailer `Co-authored-by: Junie`), `docs/prompts/05-junie-operator-panel.md`, "v3.2" in `BUILD_LOG.md`, `video/stills/webstorm-junie-v3.2-done.jpg` |
| Junie in WebStorm, in a JetBrains Air session tab (JetBrains AI, model GPT-6.1 Terra) | v3.4, from task file 11, on 23 Dec 2026, about 08:06 to 08:46: keyboard shooting, a different replay mark for every result, focus rings, the second-screen initials prompt, clearer CSV and 5 new tests (100 to 105). Omair sent the task. Its permission questions were read and approved one at a time by Claude, working as his assistant; three requests of a database tool the game does not need were refused. It used its 75-step limit once and was allowed 75 more. Nothing was pushed by Junie | commit `bd455fe` (trailer `Co-authored-by: Junie`), `docs/prompts/11-junie-quality-pass.md`, "v3.4" in `BUILD_LOG.md`, `video/stills/webstorm-junie-v3.4-done.jpg` |
| WebStorm code inspections | Run by Junie through the IDE on the source, tests, build scripts, page and styles: 104 findings with the default profile, 9 fixed, 95 left with the reason for each kind | the table under "WebStorm default-profile inspections" in `BUILD_LOG.md` |

## Not made with JetBrains tools

| Part | Made with |
|---|---|
| v1 "Last Seen" prototype | Claude Code outside WebStorm (see "v1" in `BUILD_LOG.md`) |
| v2.2 booth-ready (task file 04) | Claude Code in a terminal outside WebStorm, started from the Claude desktop app |
| v3 LAST SEEN (task file 06) | Claude Code in a terminal outside WebStorm, started from the Claude desktop app |
| v3.1 3D look and polish (task file 07) | Claude Code in a terminal outside WebStorm, started from the Claude desktop app |
| v3.1.1 design fixes (task file 08) | Claude Code in a terminal outside WebStorm, in the worktree `last-seen-t08` |
| v3.3 merge of v3.1.1 and v3.2 (task file 10) | Claude Code in a terminal outside WebStorm, started from the Claude desktop app |
| v3.4.1 check by eye: second-screen banner, build size | Claude Code in the Claude desktop app |
| v3.5 CLOUD 9, live second screen, names to beat, separate boards | Claude Code in the Claude desktop app |
| v3.5.1 fixes after a cold review: second screen, boards, upright screens | Claude Code in the Claude desktop app |
| v3.6 take it home: QR code, duel link, phone view | Claude Code in the Claude desktop app |

Task file 02 was put on hold and replaced by 03, so no code came from it (see `DECISIONS.md`).

## Screenshots

- The project open in WebStorm: `video/stills/webstorm-project.png`
- WebStorm's Git log with Junie's commit f2fc938 selected (`Co-authored-by: Junie`): `video/stills/webstorm-commit-v3.2.jpg`
- Junie's own summary of v3.2 (95 tests passed, 19 files changed, commit f2fc938): `video/stills/webstorm-junie-v3.2-commit.jpg`
- `DECISIONS.md` open in WebStorm: `video/stills/webstorm-decisions.jpg`
- Junie's finished v3.2 session in WebStorm (changed files, JetBrains AI): `video/stills/webstorm-junie-v3.2-done.jpg`
- Junie's own summary of v3.4 (105 tests, score comparison, remaining inspection findings): `video/stills/webstorm-junie-v3.4-done.jpg`
