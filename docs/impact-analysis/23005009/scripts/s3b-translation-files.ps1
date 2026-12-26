. "$PSScriptRoot\common.ps1"
$Host.UI.RawUI.WindowTitle = 'Tool 2 (data dependency): translation files that hold the roundabout wording'

$res = 'core/src/main/resources/com/graphhopper/util'
Show-Command "git grep -l '^roundabout_exit=' -- '$res/*.txt' | Measure-Object"
$files = git grep -l '^roundabout_exit=' -- "$res/*.txt"
Write-Host "  Count: $($files.Count) translation files define roundabout_exit"

Write-Host ""
Show-Command "git grep -h '^roundabout_exit' -- '$res/en_US.txt'"
git grep -h '^roundabout_exit' -- "$res/en_US.txt" | ForEach-Object { Write-Host "  $_" }

Write-Host ""
Show-Command "git grep '^roundabout_exit=' -- '$res/de_DE.txt' '$res/fr_FR.txt' '$res/es.txt' '$res/zh_CN.txt'"
git grep '^roundabout_exit=' -- "$res/de_DE.txt" "$res/fr_FR.txt" "$res/es.txt" "$res/zh_CN.txt" |
    ForEach-Object { Write-Host "  $(Short $_)" }

Write-Host ""
Show-Command "Get-Content $res/en_US.txt -TotalCount 1"
Write-Host "  $(Get-Content "$res/en_US.txt" -TotalCount 1 -Encoding UTF8)"

Write-Host ""
Show-Command "git grep -n 'LOCALES\|\.txt' -- core/src/main/java/com/graphhopper/util/TranslationMap.java"
git grep -n -e 'LOCALES' -e '\.txt' -- core/src/main/java/com/graphhopper/util/TranslationMap.java |
    ForEach-Object { $p = $_ -split ':', 3; Write-Host ("  {0}:{1}  {2}" -f (Short $p[0]), $p[1], ($p[2].Trim() -replace '^(.{80}).*$', '$1...')) }
Save-Shot '04-tool2-git-grep-translation-files.png'
