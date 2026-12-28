# Shared setup for the impact-analysis screenshot scripts: console size, encoding, prompt echo, screenshot.
$ErrorActionPreference = 'Continue'
$repo = 'C:\Users\den51\SME Grasshopper'
$outDir = Join-Path $repo 'docs\impact-analysis\23005009'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
try {
    $max = $Host.UI.RawUI.MaxPhysicalWindowSize
    $Host.UI.RawUI.BufferSize = New-Object Management.Automation.Host.Size($max.Width, 3000)
    $Host.UI.RawUI.WindowSize = New-Object Management.Automation.Host.Size($max.Width, ($max.Height - 1))
} catch { Write-Warning "Could not resize console: $_" }

# Shortens repo paths so each line fits on screen: core/src/main/java/com/graphhopper/X -> core/.../X
function Short([string]$s) { $s -replace '/src/(main|test)/java/com/graphhopper/', '/.../' -replace '\s{2,}', ' ' }

# Reads a GraphHopper JSON response as UTF-8 (Invoke-RestMethod in PowerShell 5.1 garbles umlauts)
function Get-Json([string]$url) {
    $tmp = Join-Path $env:TEMP 'gh-ia.json'
    curl.exe -s -o $tmp $url
    [IO.File]::ReadAllText($tmp, [Text.Encoding]::UTF8) | ConvertFrom-Json
}
Set-Location $repo
Clear-Host

function Show-Command([string]$Text) {
    Write-Host "PS $repo> " -NoNewline -ForegroundColor Gray
    Write-Host $Text -ForegroundColor Yellow
}

function Save-Shot([string]$Name) {
    . 'C:\Users\den51\SME-Report-Dennis\scripts\capture.ps1'
    Start-Sleep -Milliseconds 400
    Save-WindowScreenshot ([WinCap]::GetConsoleWindow()) (Join-Path $outDir $Name)
}
