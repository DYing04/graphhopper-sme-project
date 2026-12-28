. "$PSScriptRoot\common.ps1"
$Host.UI.RawUI.WindowTitle = 'CR #1087 - current behaviour of the /route API (Grosser Stern roundabout, Berlin)'

$cases = @(
    @{ To = '52.5096,13.3467'; Locale = 'en' },
    @{ To = '52.5187,13.3436'; Locale = 'en' },
    @{ To = '52.5131,13.3330'; Locale = 'en' },
    @{ To = '52.5096,13.3467'; Locale = 'de' },
    @{ To = '52.5096,13.3467'; Locale = 'fr' }
)
foreach ($c in $cases) {
    $url = "http://127.0.0.1:8989/route?point=52.5143,13.3560&point=$($c.To)&profile=car&locale=$($c.Locale)"
    Show-Command "curl '$url'"
    (Get-Json $url).paths[0].instructions | Where-Object { $_.sign -eq 6 } |
        ForEach-Object { Write-Host ("  sign=6  exit_number={0}  text=""{1}""" -f $_.exit_number, $_.text) }
}
Write-Host ""
Write-Host "Today the text uses a cardinal number ('take exit 4'). CR #1087 asks for an ordinal ('take the fourth exit')." -ForegroundColor Cyan
Save-Shot '01-current-behaviour-route-api.png'
