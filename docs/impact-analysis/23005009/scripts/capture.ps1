# Window screenshot helper: dot-source this file, then call Save-WindowScreenshot.
Add-Type -AssemblyName System.Drawing
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class WinCap {
    [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
    [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
    [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
    [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr h, IntPtr hdc, uint flags);
    [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
    [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int cmd);
    [DllImport("kernel32.dll")] public static extern IntPtr GetConsoleWindow();
    [DllImport("dwmapi.dll")] public static extern int DwmGetWindowAttribute(IntPtr h, int attr, out RECT r, int size);
}
"@

function Test-BitmapMostlyBlack([System.Drawing.Bitmap]$Bmp) {
    $dark = 0; $samples = 0
    for ($x = 10; $x -lt $Bmp.Width; $x += [math]::Max(1, [int]($Bmp.Width / 20))) {
        for ($y = 10; $y -lt $Bmp.Height; $y += [math]::Max(1, [int]($Bmp.Height / 20))) {
            $p = $Bmp.GetPixel($x, $y); $samples++
            if (($p.R + $p.G + $p.B) -lt 15) { $dark++ }
        }
    }
    return ($samples -gt 0 -and ($dark / $samples) -gt 0.98)
}

function Get-WindowHandleByTitle([string]$TitlePattern) {
    $proc = Get-Process | Where-Object { $_.MainWindowHandle -ne [IntPtr]::Zero -and $_.MainWindowTitle -like $TitlePattern } | Select-Object -First 1
    if (-not $proc) { throw "No window with a title like '$TitlePattern' was found" }
    return $proc.MainWindowHandle
}

function Save-WindowScreenshot([IntPtr]$Handle, [string]$Path) {
    if ($Handle -eq [IntPtr]::Zero) { throw "Cannot screenshot: window handle is empty" }
    [void][WinCap]::SetProcessDPIAware()
    [void][WinCap]::ShowWindow($Handle, 9)   # SW_RESTORE
    $outer = New-Object WinCap+RECT
    if (-not [WinCap]::GetWindowRect($Handle, [ref]$outer)) { throw "GetWindowRect failed for handle $Handle" }
    $frame = New-Object WinCap+RECT
    if ([WinCap]::DwmGetWindowAttribute($Handle, 9, [ref]$frame, 16) -ne 0) { $frame = $outer }  # DWMWA_EXTENDED_FRAME_BOUNDS

    $w = $outer.Right - $outer.Left; $h = $outer.Bottom - $outer.Top
    $full = New-Object System.Drawing.Bitmap $w, $h
    $g = [System.Drawing.Graphics]::FromImage($full)
    $hdc = $g.GetHdc()
    [void][WinCap]::PrintWindow($Handle, $hdc, 2)   # PW_RENDERFULLCONTENT
    $g.ReleaseHdc($hdc); $g.Dispose()

    $crop = New-Object System.Drawing.Rectangle ($frame.Left - $outer.Left), ($frame.Top - $outer.Top), ($frame.Right - $frame.Left), ($frame.Bottom - $frame.Top)
    $shot = $full.Clone($crop, $full.PixelFormat)
    $full.Dispose()

    if (Test-BitmapMostlyBlack $shot) {
        # PrintWindow rendered nothing: fall back to copying the visible screen area of the window.
        $shot.Dispose()
        [void][WinCap]::SetForegroundWindow($Handle)
        Start-Sleep -Milliseconds 700
        $shot = New-Object System.Drawing.Bitmap $crop.Width, $crop.Height
        $g = [System.Drawing.Graphics]::FromImage($shot)
        $g.CopyFromScreen($frame.Left, $frame.Top, 0, 0, $shot.Size)
        $g.Dispose()
    }
    New-Item -ItemType Directory -Force (Split-Path $Path) | Out-Null
    $shot.Save($Path, [System.Drawing.Imaging.ImageFormat]::Png)
    $shot.Dispose()
}
