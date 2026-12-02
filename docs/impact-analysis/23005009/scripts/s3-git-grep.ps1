. "$PSScriptRoot\common.ps1"
$Host.UI.RawUI.WindowTitle = 'Tool 2 (data dependency): git grep - who calls getTurnDescription(), who reads the roundabout keys'

Show-Command "git grep -n 'getTurnDescription(' -- '*/src/main/*.java'"
git grep -n 'getTurnDescription(' -- '*/src/main/*.java' |
    ForEach-Object { $p = $_ -split ':', 3; Write-Host ("  {0}:{1}  {2}" -f (Short $p[0]), $p[1], ((Short $p[2]).Trim() -replace '^(.{70}).*$', '$1...')) }

Write-Host ""
Show-Command "git grep -n 'roundabout_exit' -- '*/src/main/*.java'"
git grep -n 'roundabout_exit' -- '*/src/main/*.java' |
    ForEach-Object { $p = $_ -split ':', 3; Write-Host ("  {0}:{1}  {2}" -f (Short $p[0]), $p[1], ((Short $p[2]).Trim() -replace '^(.{70}).*$', '$1...')) }
Save-Shot '03-tool2-git-grep-callers.png'
