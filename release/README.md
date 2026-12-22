# Web release

Everything else in this folder is made by a script and not committed:

```bash
npm run package
```

- `release/web/index.html`: the whole game in one file. For **GitHub Pages**, publish this folder; it works at any
  sub-path because the file loads nothing else.
- `release/last-seen-web.zip`: the same file at the root of a zip. For **itch.io**, upload it as an HTML game, tick "This
  file will be played in the browser", set 1280 x 720 or larger and allow full screen.

On a web page the browser keeps the game's storage separate from the leaderboard window's. The game then sends the
scores to the window it opened, so open the second screen from the game (2ND SCREEN or B), not from a bookmark.
