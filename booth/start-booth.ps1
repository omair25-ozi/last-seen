# Opens the built game full screen on monitor 1 and the leaderboard full screen on monitor 2.
# Both windows use one browser profile (booth\profile), so scores and live updates are shared.
# With one monitor the leaderboard opens as a normal window that can be dragged.
# Keep this file plain ASCII: Windows PowerShell 5 reads it without a byte order mark.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$userData = Join-Path $PSScriptRoot 'profile'

$game = @("$root\dist\last-seen.html", "$root\release\web\index.html", "$PSScriptRoot\last-seen.html") | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $game) {
  if (-not (Get-Command node -ErrorAction SilentlyContinue)) { Write-Host 'The game file dist\last-seen.html is missing. Copy it there, or install Node and run: node build.mjs'; exit 1 }
  & node "$root\build.mjs"
  if ($LASTEXITCODE -ne 0) { exit 1 }
  $game = "$root\dist\last-seen.html"
}
$url = ([System.Uri]$game).AbsoluteUri

$places = foreach ($base in $env:ProgramFiles, ${env:ProgramFiles(x86)}, $env:LOCALAPPDATA) { if ($base) { "$base\Google\Chrome\Application\chrome.exe" } }
$places += foreach ($base in ${env:ProgramFiles(x86)}, $env:ProgramFiles) { if ($base) { "$base\Microsoft\Edge\Application\msedge.exe" } }
$browser = $places | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $browser) { Write-Host 'Chrome or Edge was not found. Open this file in a browser instead:'; Write-Host $game; exit 1 }

Add-Type -AssemblyName System.Windows.Forms
Add-Type @'
using System; using System.Text; using System.Runtime.InteropServices; using System.Collections.Generic;
public static class Booth {
  delegate bool Each(IntPtr h, IntPtr p);
  [DllImport("user32.dll")] static extern bool EnumWindows(Each f, IntPtr p);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int w, int t, uint flags);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int cmd);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  public static IntPtr Find(string title) {
    IntPtr found = IntPtr.Zero;
    EnumWindows((h, p) => {
      if (!IsWindowVisible(h)) return true;
      var c = new StringBuilder(64); GetClassName(h, c, 64);
      if (!c.ToString().StartsWith("Chrome_WidgetWin")) return true;
      var s = new StringBuilder(256); GetWindowText(h, s, 256);
      if (s.ToString() != title) return true;
      found = h; return false;
    }, IntPtr.Zero);
    return found;
  }
}
'@

function Wait-Window($title) {
  for ($i = 0; $i -lt 60; $i++) {
    $h = [Booth]::Find($title)
    if ($h -ne [IntPtr]::Zero) { return $h }
    Start-Sleep -Milliseconds 250
  }
  return [IntPtr]::Zero
}

# Moves a window to a screen and makes it full screen with F11. Only ever types into that window.
function Show-FullScreen($h, $screen) {
  $a = $screen.WorkingArea
  [void][Booth]::ShowWindow($h, 9)
  [void][Booth]::SetWindowPos($h, [IntPtr]::Zero, $a.X + 40, $a.Y + 40, [Math]::Min(1280, $a.Width - 80), [Math]::Min(720, $a.Height - 80), 0x0040)
  Start-Sleep -Milliseconds 500
  for ($i = 0; $i -lt 8; $i++) {
    [void][Booth]::SetForegroundWindow($h)
    Start-Sleep -Milliseconds 200
    if ([Booth]::GetForegroundWindow() -eq $h) { [System.Windows.Forms.SendKeys]::SendWait('{F11}'); return $true }
  }
  return $false
}

if ([Booth]::Find('LAST SEEN') -ne [IntPtr]::Zero) { Write-Host 'LAST SEEN is already open. Close it first (Alt+F4 in each window).'; exit 1 }

$common = @("--user-data-dir=`"$userData`"", '--no-first-run', '--no-default-browser-check', '--disable-session-crashed-bubble', '--autoplay-policy=no-user-gesture-required')
$screens = @([System.Windows.Forms.Screen]::AllScreens | Sort-Object { -not $_.Primary }, { $_.Bounds.X })
$failed = $false

# Leaderboard first, so the game ends up in front and has the keyboard.
Start-Process $browser -ArgumentList ($common + "--app=`"${url}?screen=board`"" + '--window-size=1280,720')
$board = Wait-Window 'LAST SEEN BOARD'
if ($board -eq [IntPtr]::Zero) { Write-Host 'The leaderboard window did not open.'; $failed = $true }
elseif ($screens.Count -gt 1) { if (-not (Show-FullScreen $board $screens[1])) { Write-Host 'Click the leaderboard window and press F11.'; $failed = $true } }

Start-Process $browser -ArgumentList ($common + "--app=`"$url`"" + '--window-size=1280,720')
$play = Wait-Window 'LAST SEEN'
if ($play -eq [IntPtr]::Zero) { Write-Host 'The game window did not open.'; $failed = $true }
elseif (-not (Show-FullScreen $play $screens[0])) { Write-Host 'Click the game window and press F11.'; $failed = $true }

if ($screens.Count -lt 2) { Write-Host 'Only one monitor found. The leaderboard is a second window behind the game: press Alt+Tab, drag it to the other monitor, press F11.'; Start-Sleep 4 }
if ($failed) { exit 1 }
