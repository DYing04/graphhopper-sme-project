. "$PSScriptRoot\common.ps1"
$Host.UI.RawUI.WindowTitle = 'Tool 1 (static analysis): jdeps class-level dependencies'

$jdeps = 'C:\Users\den51\tools\jdk-25.0.4.1+1\bin\jdeps.exe'
$mods = 'web-api', 'core', 'web-bundle', 'navigation', 'web', 'reader-gtfs', 'client-hc', 'map-matching'
$dirs = $mods | ForEach-Object { "$_/target/classes" }
Show-Command "jdeps -verbose:class -filter:none <8 modules>/target/classes > jdeps.txt"
Write-Host "  modules: $($mods -join ', ')" -ForegroundColor DarkGray
$all = & $jdeps -verbose:class -filter:none @dirs 2>$null
Write-Host ("  {0:N0} class-to-class dependency lines" -f $all.Count) -ForegroundColor DarkGray

foreach ($target in 'com.graphhopper.util.RoundaboutInstruction', 'com.graphhopper.gpx.GpxConversions',
                    'com.graphhopper.navigation.NavigateResponseConverter', 'com.graphhopper.jackson.InstructionListSerializer',
                    'com.graphhopper.util.InstructionList') {
    Write-Host ""
    Show-Command "Select-String '-> $target ' jdeps.txt"
    $hits = $all | Where-Object { $_ -match "^\s+(\S+)\s+->\s+$([regex]::Escape($target))\s" } |
        ForEach-Object { ($_ -split '\s+')[1] } | Where-Object { $_ -notmatch '\$' } | Sort-Object -Unique
    if ($target -like '*.InstructionList') {
        Write-Host "  $($hits.Count) classes depend on InstructionList (too many to list, so jdeps alone over-estimates)" -ForegroundColor DarkGray
    } else {
        $hits | ForEach-Object { Write-Host "  $_ -> $target" }
    }
}
Save-Shot '02-tool1-jdeps.png'
