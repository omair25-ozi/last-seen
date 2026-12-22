# Task 09: record and cut the LAST SEEN contest video (v3.3)

The final build v3.3 is merged (commit 6bc04e4 and the docs commit after it). Work on branch `v3-last-seen`.


Goal: one MP4, 1920x1080, 30 or 60 fps, **under 3:00 (aim 2:40)**, for YouTube. Plan, shot list and captions:
`D:\games\research\next-tasks\video-last-seen.md` (follow it; update every number from the final BUILD_LOG, never invent one).

## Rules
- Captions only, no voice. Music and sound: the game's own audio only. No stock footage, no AI video.
- Never use Omair's own Chrome profile. If you start Chrome, use a new empty `--user-data-dir` in a temp folder, and
  open only the local game file (`dist/last-seen.html`). No network, no sign-in.
- Do not edit game code. If a shot needs a change in the game, stop and say so.
- WebStorm shots: Claude (the desktop session) supplies still PNGs in `video/stills/`. Do not try to control WebStorm.
- Save everything under `D:\games\last-seen\video\` (add `video/raw/` and the big files to `.gitignore`;
  commit only the script and the caption file).

## Steps
1. Record game clips with the game's own recorder (`?rec`, 1920x1080 webm with game audio). Use `?autobot=4&seed=...`
   for runs: session 1 random, 2 first-timer, 3 good, 4 pro. Use the pro run for HEADSHOT shots and the
   first-timer run for MISS / BAITED / TOO EARLY. Try a few seeds and pick the clearest.
   Also record: title screen 8 s, the second screen (`?screen=board`) updating, the result card.
2. Cut with ffmpeg (path in BUILD_LOG or `where ffmpeg`): scenes in the order of the shot list, captions burned in
   (white bold text, dark band, bottom third, readable at 1280x720), short fades, end card with name and play link.
3. Check: length under 3:00, audio not clipping (`ebur128` loudness about -16 LUFS), no frozen frames, captions match
   what is on screen, every number matches BUILD_LOG.
4. Write `video/README.md`: how it was made, which tool did what, which numbers come from where.
5. Commit (no push): `video: contest cut v1 (Claude Code + ffmpeg)`. Report in simple English with the file path,
   length, and anything weak.

## Notes for v3.3
- Only one WebStorm still exists so far (`video/stills/webstorm-junie-v3.2-done.jpg`). Where the shot list needs a
  WebStorm still that is missing, put a dark card with the caption and the words "WebStorm still to add" in small
  text, and list it in `video/README.md`. Claude will add the real stills later and re-run your script.
- Make the cut reproducible: one script (`video/make-video.mjs` or `.ps1`) that builds the MP4 from `video/raw/`,
  `video/stills/` and `video/captions.json`, so a new still or caption only needs a re-run.
- The operator panel opens with Ctrl+Shift+O or five clicks in a corner (see BUILD_LOG v3.2 / v3.3).
