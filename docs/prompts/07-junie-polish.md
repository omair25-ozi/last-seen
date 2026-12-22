# Task 07: v3 polish and 3D look

Work on branch `v3-last-seen`. Do not touch `main`. Do not push.
(Planned for Junie; Omair was not free on 22 Dec, so it runs in Claude Code outside WebStorm. Junie keeps Task 05.)
Small fixes found in the 22 Dec review. Keep each change small and covered by `npm test`.

1. Result card replay: draw only the LAST read's path in full; show the other 8 as faint dots
   (or one small thumbnail row) so the card reads in 2 seconds.
2. Remove `window.__lastSeen` from the normal build. Keep it only when `?debug=1` or `?autobot=` is in the URL.
3. "SHOOT NOW!" must never cover the smoke cloud: if the cloud is in the top third, draw the text below it.
4. Start the audio on the title-screen click (or first mouse move) so the first shot has no pause.
5. **Make it look more 3D (Omair asked for this), without changing how the game plays.** Keep the top-down view and
   every position exactly as it is (aiming must stay fair). Add depth with drawing only:
   - Enemy: shaded body (light from top-left, dark rim bottom-right), a soft drop shadow on the floor, a small glow.
   - Smoke: 3-4 layers at different depths that drift at different speeds, lit edges, a darker core, soft shadow on the floor.
   - Floor: subtle bevel on the tiles, a slow parallax background layer, light vignette.
   - Shots and hits: a short 3D-looking tracer, sparks that fall with gravity, a shockwave ring.
   - Title and big words (HEADSHOT, WAVE 3): extruded 3D text with a bevel and shadow.
   - Respect the existing reduced-motion option. Keep 120+ fps at 1920x1080 and the file under 250 KB. No images or libraries: canvas drawing only.
   Add a before/after note to BUILD_LOG.md.
6. Run `npm test` and `npm run build`. Add a short "v3.1 polish" section to BUILD_LOG.md that says honestly
   which tool made the changes and where it ran, then commit: `v3.1: polish - 3D look, clearer card replay, debug handle hidden, audio warm-up`.
