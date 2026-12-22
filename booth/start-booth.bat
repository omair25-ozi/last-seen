@echo off
rem Double-click me: opens LAST SEEN on monitor 1 and the leaderboard on monitor 2.
rem -ExecutionPolicy Bypass applies to this one start only; it changes no Windows setting.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0start-booth.ps1" %*
if errorlevel 1 pause
