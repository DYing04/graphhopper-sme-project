. "$PSScriptRoot\common.ps1"
$Host.UI.RawUI.WindowTitle = 'Tool 3 (version history): files that change together with RoundaboutInstruction.java'

$f = 'web-api/src/main/java/com/graphhopper/util/RoundaboutInstruction.java'
Show-Command "git log --follow --format=%h -- $f | Measure-Object"
$commits = git log --follow --format=%h -- $f
Write-Host "  Count: $($commits.Count) commits changed RoundaboutInstruction.java"

Write-Host ""
Show-Command "foreach (`$c in `$commits) { git show --name-only --format= `$c }   # count co-changed files"
Write-Host "  (commits with more than 60 files are skipped: they are project-wide reformatting)" -ForegroundColor DarkGray
$counts = @{}; $used = 0
foreach ($c in $commits) {
    $files = git show --name-only --format= $c | Where-Object { $_ }
    if ($files.Count -gt 60) { continue }
    $used++; $seen = @{}
    foreach ($x in $files) {
        if ($x -like '*RoundaboutInstruction.java') { continue }
        $k = Short ($x -replace '^.*/resources/com/graphhopper/util/[A-Za-z_]+\.txt$', '<any translation .txt file>')
        if (-not $seen[$k]) { $seen[$k] = 1; $counts[$k] = 1 + [int]$counts[$k] }
    }
}
Write-Host "  commits analysed: $used of $($commits.Count)" -ForegroundColor DarkGray
$counts.GetEnumerator() | Sort-Object Value -Descending | Select-Object -First 14 |
    ForEach-Object { Write-Host ("  {0,2}x  {1}" -f $_.Value, $_.Key) }
Write-Host ("  {0,2}x  {1}" -f $counts['<any translation .txt file>'], '<any translation .txt file>   (commit 1924fad75 "small refactoring of roundabout instructions": 24 .txt files)') -ForegroundColor Cyan
Save-Shot '05-tool3-git-cochange-counts.png'
