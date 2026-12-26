. "$PSScriptRoot\common.ps1"
$Host.UI.RawUI.WindowTitle = 'Tool 3 (version history): the latest roundabout change and the modules it touched'

Show-Command "git show --stat=120 --format='%h %ad %s' --date=short a8547d7a4"
git show --stat=120 --format='%h %ad %s' --date=short a8547d7a4 | ForEach-Object { Write-Host "  $_" }
Save-Shot '06-tool3-git-show-3180.png'
