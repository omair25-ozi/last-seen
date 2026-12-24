# Task 12 (Junie in WebStorm): test what the tests do not see yet

Run with Junie in WebStorm, on the branch `v3.5-polish`. Do not touch `main`. Do not push.

Goal: close the biggest holes in the tests of v3.5.1 before the contest deadline, with WebStorm's own tools.
**The game must not change for the player:** same rules, same scores, same texts, same pictures.

## Where we are (measured on 24 Dec 2026, Node 24, `node --test --experimental-test-coverage`)
The files the tests load: 88.6% of lines. **With the two files no test loads (`main.js`, `soakview.js`): 83.9% of `src/`.**
Always report the second number too; it is the honest one. The holes:

| File | Lines covered | What is missing |
|---|---|---|
| `src/main.js` | 0% (never loaded) | the start: address options, first screen, resize, hidden tab |
| `src/ui.js` | 23% | title screen, level buttons, initials entry, SKIP, the result card's buttons, NEXT PLAYER |
| `src/cardfx.js` | 28% | the count-up on the card |
| `src/recorder.js` | 37% | the case "this browser cannot record" and stopping early |
| `src/skin.js` | 70% | loading a sponsor picture, a broken picture, back to the normal look |
| `src/input.js` | 80% | right click, leaving the window, a tap on a touch screen |
| `src/operator.js` | 83% | the panel's buttons when they are pressed twice or too late |

## 1. Look first
- Run the tests with coverage from WebStorm (Run with Coverage, if this WebStorm offers it for the Node test runner;
  if not, use the command above in WebStorm's terminal and say so in BUILD_LOG).
- Run Code > Inspect Code on `src/` and `tests/`. Write the number of problems per kind into BUILD_LOG.

## 2. Write the tests
- New file `tests/ui.test.js` (and more files if it is clearer). Use the fake page in `tests/helpers.js`; extend it if needed.
  No new packages: the project has zero dependencies and must stay so.
- Each test checks something a fan or a booth worker would notice. For example: SKIP saves the run without a name;
  initials accept three letters only; Enter does not start a new run while somebody types a name; NEXT PLAYER clears the name.
- Do not write tests that only call a function to raise the number.
- Goal: `ui.js` above 80%, all of `src/` (unloaded files counted) above 90%. If a part is not worth testing, say which and why.

## 3. If a test finds a bug
Fix it with the smallest change, keep the test, and write one line about it in BUILD_LOG ("found by a new test: ...").

## 4. Check
`node --test`, `node build.mjs`, `npm run package` pass. `dist/last-seen.html` stays under 250 KB.
The SHA-256 bot check (BUILD_LOG "v3.1.1") must give the same result as before.

## When done
- BUILD_LOG section "v3.5.2 test pass" with the coverage before and after, and the line
  "v3.5.2 test pass built by Junie in WebStorm, directed by Mohammed Omair."
- Update the numbers in `docs/JETBRAINS.md`.
- Commit (no push): `v3.5.2: tests for screens, input and operator panel (Junie)`.
