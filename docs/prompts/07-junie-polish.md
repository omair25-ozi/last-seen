# Task 07 (Junie in WebStorm): v3 polish

Run this with Junie inside WebStorm, on branch `v3-last-seen`. Do not touch `main`. Do not push.
Small fixes found in the 22 Dec review. Keep each change small and covered by `npm test`.

1. Result card replay: draw only the LAST read's path in full; show the other 8 as faint dots
   (or one small thumbnail row) so the card reads in 2 seconds.
2. Remove `window.__lastSeen` from the normal build. Keep it only when `?debug=1` or `?autobot=` is in the URL.
3. "SHOOT NOW!" must never cover the smoke cloud: if the cloud is in the top third, draw the text below it.
4. Start the audio on the title-screen click (or first mouse move) so the first shot has no pause.
5. Run `npm test` and `npm run build`. Add a short "v3.1 Junie polish" section to BUILD_LOG.md that says
   these changes were made by Junie in WebStorm, then commit: `v3.1: Junie polish - clearer card replay, debug handle hidden, audio warm-up`.
