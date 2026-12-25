# LAST SEEN: booth guide for staff

You need: a Windows laptop with Chrome (or Edge), a mouse, and a second monitor for the leaderboard. No internet.

1. **Connect** the second monitor and the mouse. In Windows, press Win+P and choose **Extend**.
2. **Start:** double-click `start-booth.bat` in this folder. The game fills monitor 1 (the main display) and the
   leaderboard fills monitor 2. Do not touch the mouse or keyboard until both are open (about 10 seconds).
3. **Only one monitor?** The leaderboard opens as a second window behind the game. Press Alt+Tab, drag it where
   you want it and press F11.
4. **Check:** the title screen moves by itself and you hear music. **M** turns the music on or off. If a window is not
   full screen, click it and press F11.
5. **Between players: usually nothing to do.** The card goes back to the title after 20 seconds, or after 30 while it shows a QR
   code. If someone walks away in the middle of a run, the game resets after 18 seconds and saves nothing. Is the next fan
   already there? Press **Esc** for a fresh start (or staff panel, step 7: **STOP RUN**).
   A saved run shows a QR code, on the card and on the second screen: fans scan it with their own phone and own connection to
   play the same clouds at home. To switch it off: staff panel (step 7), **QR CODE: ON**.
6. **New day:** the TODAY board starts empty at midnight by itself. All-time scores stay.
7. **Keep the scores:** close both windows, then copy the folder `booth\profile` to a USB stick: it holds every score.
   To start with empty boards, close both windows and delete `booth\profile`.
   The staff panel (Ctrl+Shift+O, or five quick clicks in the bottom-left corner) can also save the scores as a CSV file
   and clear today's board.
8. **End of day:** press Alt+F4 in each window, copy the scores (step 7), switch off.

**If something goes wrong:** close both windows with Alt+F4 and start again. The scores are safe.
Windows may ask whether to run the .bat file the first time: choose "Run anyway" only if the folder came from your own team.

Shortcuts for staff: F full screen, B leaderboard window, M music, Ctrl+Shift+R record a clip (again to stop and save),
Ctrl+Shift+K switch the look to DEBUG MODE and back.

Setting up on a new laptop: copy the whole project folder, including `dist\last-seen.html`. If that file is missing, install
Node 20 or newer and the start file builds it.
