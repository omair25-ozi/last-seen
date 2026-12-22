# LAST SEEN: how JetBrains tools were used

Only what the repository shows is filled in. Rows marked **[OMAIR TO CONFIRM]** need Omair's own knowledge or a screenshot.

| Tool | What it did | Where to see it |
|---|---|---|
| WebStorm (project) | The project is a WebStorm project; the shared settings are committed | `.idea/` |
| WebStorm (run configurations) | Tests, Build, Serve and Soak start from the Run menu. The files were written by Claude Code in v2.2 | `.idea/runConfigurations/` |
| WebStorm terminal + Claude Code | v2 (SCOUTED, the version before LAST SEEN: three drills and the card), from task file 03 | `docs/prompts/03-scouted.md`, "v2" in `BUILD_LOG.md` |
| WebStorm terminal + Claude Code | v2.1 (play-test fixes, levels, graphics, sound), from task file 03b | `docs/prompts/03b-playtest-fixes.md`, "v2.1" in `BUILD_LOG.md` |
| WebStorm (editing, debugging, Git by hand) | **[OMAIR TO CONFIRM]** | **[OMAIR TO CONFIRM]** |
| JetBrains Air | **[OMAIR TO CONFIRM]** which sessions, on which task. `BUILD_LOG.md` names Air only as a plan (v1 section) | **[OMAIR TO CONFIRM]** screenshot |
| Junie in WebStorm (JetBrains AI Ultimate licence; the panel showed the model GPT-6.1 Terra) | v3.2, from task file 05, on 22 Dec 2026: the operator panel, six-read runs, crash-safe score storage and 12 new tests (83 to 95). Omair sent the task in WebStorm at about 14:11. Junie used its 75-step limit once and was allowed 75 more; its shell commands (three clean-ups of already-ended processes) and the commit were approved one by one. Nothing was pushed by Junie | commit `f2fc938` (trailer `Co-authored-by: Junie`), `docs/prompts/05-junie-operator-panel.md`, "v3.2" in `BUILD_LOG.md`, `video/stills/webstorm-junie-v3.2-done.jpg` |

## Not made with JetBrains tools

| Part | Made with |
|---|---|
| v1 "Last Seen" prototype | Claude Code outside WebStorm (see "v1" in `BUILD_LOG.md`) |
| v2.2 booth-ready (task file 04) | Claude Code in a terminal outside WebStorm, started from the Claude desktop app |
| v3 LAST SEEN (task file 06) | Claude Code in a terminal outside WebStorm, started from the Claude desktop app |
| v3.1 3D look and polish (task file 07) | Claude Code in a terminal outside WebStorm, started from the Claude desktop app |
| v3.1.1 design fixes (task file 08) | Claude Code in a terminal outside WebStorm, in the worktree `last-seen-t08` |
| v3.3 merge of v3.1.1 and v3.2 (task file 10) | Claude Code in a terminal outside WebStorm, started from the Claude desktop app |

Task file 02 was put on hold and replaced by 03, so no code came from it (see `DECISIONS.md`).

## Screenshots

- **[OMAIR TO CONFIRM]** WebStorm with the project open and the run configurations visible
- **[OMAIR TO CONFIRM]** the Air session
- Junie's finished v3.2 session in WebStorm (changed files, JetBrains AI): `video/stills/webstorm-junie-v3.2-done.jpg`
