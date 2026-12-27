# How one person built a booth game with Junie, WebStorm and JetBrains Air

A short case study for the "Best AI-Powered Workflow Story" bonus prize.
Project: [LAST SEEN](https://omair25-ozi.github.io/last-seen/), a one-button mini game for an esports booth.
Cloud9 x JetBrains "Sky's the Limit" 2026, Category 3.

I am one person, Mohammed Omair from India. AI agents wrote most of the code. My job was to choose the idea, play-test
it, say what was wrong and decide what happened next.

## The problem Junie solved

A game at a booth is run by staff, not by its programmer. By version 3.1 my game was fun, but staff could not
pause it, make the runs shorter when the line got long, or clear yesterday's scores. If the browser closed while a
player was typing their initials, that score was lost.

I gave that job to **Junie in WebStorm**, as one written task:
[docs/prompts/05-junie-operator-panel.md](docs/prompts/05-junie-operator-panel.md).

| | |
|---|---|
| Where it ran | A JetBrains Air session tab in WebStorm 2026.3, agent Junie, JetBrains AI Ultimate |
| What I sent | One line: "Do the task in docs/prompts/05-junie-operator-panel.md" |
| Time | About one hour, 14:11 to 15:15 on 22 December 2026 |
| Result | Commit `f2fc938`: 19 files changed, 834 lines added, 82 removed |
| Tests | 12 new ones, from 83 to 95, all passing |

What the game got from it:

- an operator panel for staff: pause, sound, 9 or 6 reads per run, today's numbers, CSV export;
- short 6-read runs for a long line;
- scores that are stored the moment a run ends, before the player types a name;
- a repair path if the stored scores are damaged or the storage is full.

![Junie's own summary of the work in WebStorm](video/stills/webstorm-junie-v3.2-commit.jpg)

## The second job: a quality pass

The next morning Junie got [task 11](docs/prompts/11-junie-quality-pass.md), again with one line, and finished in about
40 minutes (commit `bd455fe`, 17 files, tests from 100 to 105):

- the game can be played with a mouse to aim and Space or Enter to shoot, and keyboard focus is visible;
- every result in the replay has its own shape, so it does not depend on seeing colours;
- the second screen says "ENTER YOUR INITIALS" while a new number one is typing;
- **WebStorm's own inspections**, run by Junie through the IDE, gave 104 findings. Junie fixed 9 and wrote down why the
  other 95 stay, in a table in [BUILD_LOG.md](BUILD_LOG.md).

![Junie's own summary of the quality pass in WebStorm](video/stills/webstorm-junie-v3.4-done.jpg)

## The workflow

**1. Tasks are files, not chats.** Every job is a file in [docs/prompts](docs/prompts): what to build, what must not
change, which tests must pass. The agent gets one line that points to it. Anyone can read exactly what was asked.

**2. Nothing runs unchecked.** I started Junie myself, both times. Every permission question it asked was then read
and answered one at a time, by Claude working as my assistant on my computer. "Always allow" was never used. In the second
job, a driver download and database queries were refused, because the game has no database. Junie stopped at its step
limit once in each job and got 75 more steps. No new version of the game reaches the public page until I say so.

**3. Two agents, two folders.** While Junie worked in WebStorm, Claude Code fixed the design in a separate Git
worktree, so they never edited the same files at the same time. The two branches were then merged as v3.3.

**4. A fingerprint protects the game.** Seeded bots play 2,400 runs and the results become one hash. It was the same
before and after both of Junie's jobs and after the merge. So a big change to the booth side did not change the scoring. In v3.5 the
scoring was changed on purpose (a MISS pays nothing, the last cloud pays double), and the same bots showed what that does to a
beginner and to a pro.

**5. Review becomes the next task.** After the merge, every button in Junie's panel was tried in a real browser. All of
them worked, but three details were not good enough: a button label that stayed too long, number boxes without
labels for screen readers, and a CSV column with an internal code in it. They went into
[Junie's next task file](docs/prompts/11-junie-quality-pass.md). It worked in the other direction too: Junie's log
said that it could not check the second pass by eye, so that was done next, and one banner with text far too large was
found and fixed (v3.4.1).

**6. A judge who had not built it.** A second Claude agent got v3.5 with one order: judge it like a strict stranger and try to break
it. It scored the game 7 out of 10 and found faults that 112 passing tests had missed, the worst on the second screen: it showed a
result before the player had seen it. v3.5.1 fixes them, and 11 new tests run the game and the second screen together. v3.6, the QR code and the
phone duel, was reviewed the same way before it went online.

**7. My play-tests decide.** I could not understand the first version of my own game. My note was "i dont understand
it". That one line changed the design. [DECISIONS.md](DECISIONS.md) keeps these notes in my own words.

## What each tool did

| Tool | Work |
|---|---|
| **WebStorm** | Home of the project: run configurations for tests, build and server, the Git log, the code inspections, and the terminal where v2 and v2.1 were built with Claude Code |
| **JetBrains Air** | The session tabs where both Junie tasks were sent, followed and approved, and where the changed files were listed |
| **Junie** | v3.2: operator panel, 6-read runs, crash-safe scores, 12 tests. v3.4: keyboard play, colour-blind marks, inspections, 5 tests |
| **Claude Code** | Most of the other code. v2 and v2.1 in WebStorm's terminal; v1, v2.2, v3, v3.1, v3.1.1, v3.3, v3.4.1, v3.5, v3.5.1 and v3.6 outside WebStorm |

The full list, including what was not made with JetBrains tools, is in [docs/JETBRAINS.md](docs/JETBRAINS.md).

## What worked

- **One line was enough.** Junie needed no chat before it started, because the task file said the rest.
- **Tests came first.** The 83 older tests and the bot check were there before Junie's 834 new lines, ready to catch a
  change in the scoring.
- **Using it found more than testing it.** All tests passed, and the three details above were still there. They were
  found by pressing the buttons.
