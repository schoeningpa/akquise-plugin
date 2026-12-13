# Mobile view of a company's start page for Modul 2 (Windows PowerShell).
# Usage: powershell -ExecutionPolicy Bypass -File handyansicht.ps1 <domain> <id>
# Prints only short facts, never page content (same lines as handyansicht.sh).
param([string]$Domain = '', [string]$Id = '')
$ErrorActionPreference = 'SilentlyContinue'

if ($Domain -cmatch '[^a-z0-9.-]' -or $Id -cmatch '[^a-z0-9-]') { 'fehler: eingabe ungültig'; exit 2 }
if ($Domain -cnotmatch '^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$') { 'fehler: domain ungültig'; exit 2 }
if ($Domain -match '^[0-9.]+$' -or $Domain -match '(^|\.)(localhost|local|internal|lan|home|intranet|fritz\.box)$' -or ($Domain.Split('.')[-1] -match '^[0-9]+$')) { 'fehler: domain nicht erlaubt'; exit 2 }
if ($Id -cnotmatch '^[a-z0-9][a-z0-9-]{0,79}$') { 'fehler: id ungültig'; exit 2 }

$ua = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1'
$ziel = Join-Path (Get-Location) 'akquise\ansichten'
New-Item -ItemType Directory -Force -Path $ziel | Out-Null
$bild = Join-Path $ziel "$Id-handy.png"

function Hole([string]$url) {
  try { (Invoke-WebRequest -Uri $url -UserAgent $ua -TimeoutSec 15 -MaximumRedirection 5 -UseBasicParsing).Content } catch { '' }
}
$html = Hole "https://$Domain/"
if ($html) { $https = 'ja' } else { $html = Hole "http://$Domain/"; if ($html) { $https = 'nein' } else { $https = 'unbekannt' } }
if (-not $html) { $viewport = 'unbekannt'; $google = 'unbekannt' } else {
  if ($html -match '<meta[^>]+name=["'']?viewport') { $viewport = 'ja' } else { $viewport = 'nein' }
  if ($html -match 'g\.page/|maps\.app\.goo\.gl|google\.[a-z.]+/maps|search\.google\.com/local') { $google = 'ja' } else { $google = 'nein' }
}

$kandidaten = @(
  "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
  "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
  "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe",
  "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe"
)
$browser = $kandidaten | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1

Remove-Item -Force $bild
# One headless browser run with a time limit. With -Ausgabe, what the browser prints goes into that file.
function Lauf([string]$Dir, [int]$Frist, [string]$Extra, [string]$Ausgabe = '') {
  $a = "--headless=new --disable-gpu --hide-scrollbars --no-first-run --no-default-browser-check --disable-extensions " +
    "--user-data-dir=`"$Dir`" --force-device-scale-factor=2 $Extra"
  if ($Ausgabe) { $p = Start-Process -FilePath $browser -ArgumentList $a -PassThru -NoNewWindow -RedirectStandardOutput $Ausgabe }
  else { $p = Start-Process -FilePath $browser -ArgumentList $a -PassThru -WindowStyle Hidden }
  if ($p -and -not $p.WaitForExit($Frist * 1000)) { $p.Kill() }
}

# Width in CSS px the browser really renders, measured on a local test page (no company page involved).
function Messen([string]$Dir, [string]$Fenster) {
  $aus = Join-Path $profil ('probe-' + (Split-Path -Leaf $Dir) + '.txt')
  Lauf $Dir 20 "--window-size=$Fenster --virtual-time-budget=2000 --dump-dom `"$probeUrl`"" $aus
  $text = Get-Content -Raw -Path $aus
  if ($text -match 'breite=(\d{2,4})') { [int]$Matches[1] } else { 0 }
}

$breite = 'unbekannt'
if ($browser) {
  $profil = Join-Path ([IO.Path]::GetTempPath()) ('handyansicht-' + [guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Force -Path $profil | Out-Null
  $probe = Join-Path $profil 'probe.html'
  Set-Content -Path $probe -Encoding ASCII -Value '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><body><script>document.body.textContent="breite="+window.innerWidth</script>'
  $probeUrl = ([Uri]$probe).AbsoluteUri
  $scheme = if ($https -eq 'nein') { 'http' } else { 'https' }
  # HttpsUpgrades off only for http-only sites: otherwise Chrome/Edge turn http:// into https:// and block them (9.12.).
  $nurHttp = if ($https -eq 'nein') { '--disable-features=HttpsUpgrades,HttpsFirstBalancedModeAutoEnable,HttpsFirstModeV2ForEngagedSites ' } else { '' }
  # Headless Chrome and Edge keep a minimum window width (about 500 px), so a 390 px window still
  # lays the page out wider and the picture is cut off on the right (Simone's test 1.12.).
  # Fix: open a wider window and zoom the page so that exactly 390 px fit, like on a phone.
  $fb = 390; $fh = 844; $dir = Join-Path $profil 'a'
  $w = Messen $dir '390,844'
  if ($w -gt 390 -and $w -le 1200) {
    $fb = $w; $fh = [int][math]::Round(844 * $w / 390); $dir = Join-Path $profil 'b'
    New-Item -ItemType Directory -Force -Path (Join-Path $dir 'Default') | Out-Null
    $x = ([math]::Log($w / 390) / [math]::Log(1.2)).ToString('0.000000', [Globalization.CultureInfo]::InvariantCulture)
    Set-Content -Path (Join-Path $dir 'Default\Preferences') -Encoding ASCII -Value ('{"partition":{"default_zoom_level":{"x":' + $x + '}}}')
    $w = Messen $dir "$fb,$fh"
  }
  if ($w -gt 0) { $breite = "$w" }
  Lauf $dir 45 "--window-size=$fb,$fh --user-agent=`"$ua`" --virtual-time-budget=8000 $nurHttp--screenshot=`"$bild`" $($scheme)://$Domain/"
  Remove-Item -Recurse -Force $profil
}

"viewport: $viewport"
"https: $https"
"google_link: $google"
"breite: $breite"
if ((Test-Path $bild) -and ((Get-Item $bild).Length -gt 0)) { "bild: akquise/ansichten/$Id-handy.png" }
elseif (-not $browser) { 'bild: fehlt (kein Chrome oder Edge gefunden)' }
else { 'bild: fehlt' }
