$ErrorActionPreference = "Stop"

$ffmpeg = "C:\Users\sharv\AppData\Local\Microsoft\WinGet\Packages\Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe\ffmpeg-9.1-full_build\bin\ffmpeg.exe"
$exePath = "C:\Users\sharv\Documents\Atmos\src-tauri\target\release\atmos-desktop.exe"
$outDir = "C:\Users\sharv\Documents\Atmos\ATMOS_WALKTHROUGH"
$shotDir = Join-Path $outDir "screenshots"
$videoPath = Join-Path $outDir "Atmos_Full_Walkthrough.mp4"

New-Item -ItemType Directory -Force -Path $shotDir | Out-Null
Get-Process atmos-desktop -ErrorAction SilentlyContinue | Stop-Process -Force
Start-Sleep -Seconds 1

Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName System.Windows.Forms
Add-Type @"
using System;
using System.Runtime.InteropServices;

public class AtmosWalkthroughWin32 {
    [StructLayout(LayoutKind.Sequential)]
    public struct RECT {
        public int Left;
        public int Top;
        public int Right;
        public int Bottom;
    }

    [StructLayout(LayoutKind.Sequential)]
    public struct POINT {
        public int X;
        public int Y;
    }

    [DllImport("user32.dll")]
    public static extern bool SetCursorPos(int X, int Y);

    [DllImport("user32.dll")]
    public static extern bool GetCursorPos(out POINT lpPoint);

    [DllImport("user32.dll")]
    public static extern void mouse_event(uint dwFlags, uint dx, uint dy, uint dwData, int dwExtraInfo);

    [DllImport("user32.dll")]
    public static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);

    [DllImport("user32.dll")]
    public static extern bool SetForegroundWindow(IntPtr hWnd);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    public static extern IntPtr FindWindow(string lpClassName, string lpWindowName);

    public const uint MOUSEEVENTF_LEFTDOWN = 0x0002;
    public const uint MOUSEEVENTF_LEFTUP = 0x0004;
}
"@

function Move-CursorSmooth([int]$targetX, [int]$targetY, [int]$steps = 28, [int]$stepMs = 14) {
    $pt = New-Object AtmosWalkthroughWin32+POINT
    [AtmosWalkthroughWin32]::GetCursorPos([ref]$pt) | Out-Null
    $startX = $pt.X
    $startY = $pt.Y
    for ($i = 1; $i -le $steps; $i++) {
        $t = $i / [double]$steps
        # Smoothstep ease
        $ease = $t * $t * (3.0 - 2.0 * $t)
        $nx = [int][Math]::Round($startX + ($targetX - $startX) * $ease)
        $ny = [int][Math]::Round($startY + ($targetY - $startY) * $ease)
        [AtmosWalkthroughWin32]::SetCursorPos($nx, $ny) | Out-Null
        Start-Sleep -Milliseconds $stepMs
    }
}

function Click-Smooth([int]$x, [int]$y, [int]$pauseAfterMs = 1200) {
    Move-CursorSmooth $x $y
    Start-Sleep -Milliseconds 140
    [AtmosWalkthroughWin32]::mouse_event([AtmosWalkthroughWin32]::MOUSEEVENTF_LEFTDOWN, 0, 0, 0, 0)
    Start-Sleep -Milliseconds 60
    [AtmosWalkthroughWin32]::mouse_event([AtmosWalkthroughWin32]::MOUSEEVENTF_LEFTUP, 0, 0, 0, 0)
    Start-Sleep -Milliseconds $pauseAfterMs
}

function Save-Screenshot([string]$filename) {
    $bounds = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
    $bmp = New-Object System.Drawing.Bitmap($bounds.Width, $bounds.Height)
    $gfx = [System.Drawing.Graphics]::FromImage($bmp)
    $gfx.CopyFromScreen($bounds.Location, [System.Drawing.Point]::Empty, $bounds.Size)
    $dest = Join-Path $shotDir $filename
    $bmp.Save($dest, [System.Drawing.Imaging.ImageFormat]::Png)
    $gfx.Dispose()
    $bmp.Dispose()
}

function Get-MainRect {
    $hwnd = [AtmosWalkthroughWin32]::FindWindow($null, "Atmos")
    if ($hwnd -eq [IntPtr]::Zero) {
        $proc = Get-Process atmos-desktop -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 } | Select-Object -First 1
        if ($proc) { $hwnd = $proc.MainWindowHandle }
    }
    $rect = New-Object AtmosWalkthroughWin32+RECT
    if ($hwnd -ne [IntPtr]::Zero) {
        [AtmosWalkthroughWin32]::SetForegroundWindow($hwnd) | Out-Null
        [AtmosWalkthroughWin32]::GetWindowRect($hwnd, [ref]$rect) | Out-Null
    } else {
        $rect.Left = 330; $rect.Top = 130; $rect.Right = 1590; $rect.Bottom = 950
    }
    return $rect
}

# Start FFmpeg recording 1920x1080 @ 60 FPS with mouse cursor visible
if (Test-Path $videoPath) { Remove-Item $videoPath -Force }
$psi = New-Object System.Diagnostics.ProcessStartInfo
$psi.FileName = $ffmpeg
$psi.Arguments = "-y -f gdigrab -framerate 60 -draw_mouse 1 -i desktop -c:v libx264 -preset veryfast -crf 20 -pix_fmt yuv420p `"$videoPath`""
$psi.UseShellExecute = $false
$psi.RedirectStandardInput = $true
$psi.RedirectStandardError = $true
$psi.CreateNoWindow = $true
$ffProc = [System.Diagnostics.Process]::Start($psi)

Start-Sleep -Seconds 2

# Part A: Launch Atmos & capture startup signature intro + initial load
$atmosProc = Start-Process -FilePath $exePath -PassThru
Start-Sleep -Seconds 8

$r = Get-MainRect
$navX = $r.Left + 108

# Part B: Home Screen
Start-Sleep -Seconds 6
Save-Screenshot "home.png"
Move-CursorSmooth ($r.Left + 460) ($r.Top + 260)
Start-Sleep -Seconds 4
Move-CursorSmooth ($r.Left + 920) ($r.Top + 260)
Start-Sleep -Seconds 4

# Part C: Atmosphere / Scene Engine (showcase all 5 scenes + sliders)
Click-Smooth $navX ($r.Top + 170) 3500
Save-Screenshot "atmosphere.png"
# Click through scenes inside Atmosphere grid (Drift -> Aurora -> Still -> Pulse -> Focus)
Click-Smooth ($r.Left + 340) ($r.Top + 240) 5500
Click-Smooth ($r.Left + 520) ($r.Top + 240) 6500
Click-Smooth ($r.Left + 700) ($r.Top + 240) 5500
Click-Smooth ($r.Left + 880) ($r.Top + 240) 6500
Click-Smooth ($r.Left + 1060) ($r.Top + 240) 5500
# Switch back to Aurora for rich ambient visuals
Click-Smooth ($r.Left + 520) ($r.Top + 240) 5000

# Part D: Pulse / Audio Engine
Click-Smooth $navX ($r.Top + 210) 4000
Save-Screenshot "pulse.png"
# Toggle Pulse button in top-right header area
Click-Smooth ($r.Right - 110) ($r.Top + 92) 7000
# Interact gently with sensitivity / band sliders area
Move-CursorSmooth ($r.Right - 180) ($r.Top + 420)
Start-Sleep -Seconds 5
Move-CursorSmooth ($r.Right - 180) ($r.Top + 520)
Start-Sleep -Seconds 5

# Part E & F: Lyrics + Widgets + Companion Orb
Click-Smooth $navX ($r.Top + 250) 4000
Save-Screenshot "lyrics.png"
# Preview a couple of lyrics motion presets
Move-CursorSmooth ($r.Left + 360) ($r.Top + 480)
Start-Sleep -Seconds 4
Click-Smooth ($r.Left + 360) ($r.Top + 480) 4000

Click-Smooth $navX ($r.Top + 290) 4000
Save-Screenshot "widgets.png"
# Click Auto Arrange button in Widgets header
Click-Smooth ($r.Right - 220) ($r.Top + 92) 3500
# Interact with Atmos Orb at top-center (x=960, y=48)
Click-Smooth 960 48 4500
Save-Screenshot "companion.png"
# Keep expanded orb visible, test scene click inside orb
Click-Smooth 920 156 4500
# Collapse orb back
Click-Smooth 960 48 3000

# Part G: Studio & Personalization
Click-Smooth $navX ($r.Top + 330) 4000
Save-Screenshot "studio.png"
# Switch to Crystal Glass theme in Studio Themes list
Click-Smooth ($r.Left + 360) ($r.Top + 345) 5500
# Switch back to Atmos Obsidian
Click-Smooth ($r.Left + 360) ($r.Top + 295) 4500

# Part H: Settings
Click-Smooth $navX ($r.Top + 370) 4000
Save-Screenshot "settings.png"
Start-Sleep -Seconds 5

# Quick Command Assistant (Ctrl+K)
[System.Windows.Forms.SendKeys]::SendWait("^k")
Start-Sleep -Seconds 3
[System.Windows.Forms.SendKeys]::SendWait("{ESC}")
Start-Sleep -Seconds 2

# Part I: Performance Demonstration (Task Manager + Orb Hide/Restore)
$tm = Start-Process "taskmgr.exe" -PassThru
Start-Sleep -Seconds 6
# Hide/Restore Atmos Orb via sidebar shortcut
$r = Get-MainRect
Click-Smooth $navX ($r.Bottom - 88) 3500
Click-Smooth $navX ($r.Bottom - 88) 4000
# Minimize & restore Atmos via tray click area or keep clean finish
Stop-Process -Id $tm.Id -Force -ErrorAction SilentlyContinue
Start-Sleep -Seconds 3

# Cleanly stop FFmpeg so MP4 header/moov atom is finalized
$ffProc.StandardInput.WriteLine("q")
$ffProc.StandardInput.Flush()
if (-not $ffProc.WaitForExit(15000)) {
    $ffProc.Kill()
}

Get-Process atmos-desktop -ErrorAction SilentlyContinue | Stop-Process -Force
Write-Output "RECORDING_DONE"
