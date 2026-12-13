#!/usr/bin/env bash
# Mobile view of a company's start page for Modul 2 (macOS, Linux).
# Usage: bash handyansicht.sh <domain> <id>
# Prints only short facts, never page content:
#   viewport: ja|nein|unbekannt
#   https: ja|nein|unbekannt
#   google_link: ja|nein|unbekannt
#   breite: <width in CSS px the browser really laid the page out at> | unbekannt
#   bild: akquise/ansichten/<id>-handy.png | fehlt
# The picture shows a phone only when breite is about 390.
set -u

domain="${1:-}"
id="${2:-}"

# Strict input checks: only plain ASCII hostnames, no IPs, no local names.
# grep checks line by line, so first reject any character outside the allowed set (also newlines).
case "$domain" in ""|*[!abcdefghijklmnopqrstuvwxyz0123456789.-]*) echo "fehler: domain ungültig"; exit 2 ;; esac
case "$id" in ""|*[!abcdefghijklmnopqrstuvwxyz0123456789-]*) echo "fehler: id ungültig"; exit 2 ;; esac
if ! printf '%s' "$domain" | grep -Eq '^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$'; then
  echo "fehler: domain ungültig"; exit 2
fi
if printf '%s' "$domain" | grep -Eq '^[0-9.]+$|(^|\.)(localhost|local|internal|lan|home|intranet|fritz\.box)$'; then
  echo "fehler: domain nicht erlaubt"; exit 2
fi
if printf '%s' "${domain##*.}" | grep -Eq '^[0-9]+$'; then
  echo "fehler: domain nicht erlaubt"; exit 2
fi
if ! printf '%s' "$id" | grep -Eq '^[a-z0-9][a-z0-9-]{0,79}$'; then
  echo "fehler: id ungültig"; exit 2
fi

ua="Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1"
ziel="akquise/ansichten"
bild="$ziel/$id-handy.png"
mkdir -p "$ziel" || { echo "fehler: ordner $ziel nicht anlegbar"; exit 3; }

# Page facts via curl, limited in time, size and redirects. Only yes/no leaves this script.
holen() {
  curl -sL --max-time 15 --max-redirs 5 --max-filesize 3000000 --proto '=http,https' -A "$ua" "$1" 2>/dev/null | head -c 3000000
}
html="$(holen "https://$domain/")"
# One retry, so a single https hiccup does not end up as "https: nein" in a letter.
[ -z "$html" ] && html="$(holen "https://$domain/")"
if [ -n "$html" ]; then
  https="ja"
else
  html="$(holen "http://$domain/")"
  if [ -n "$html" ]; then https="nein"; else https="unbekannt"; fi
fi
if [ -z "$html" ]; then
  viewport="unbekannt"; google="unbekannt"
else
  if printf '%s' "$html" | grep -Eiq "<meta[^>]+name=[\"']?viewport"; then viewport="ja"; else viewport="nein"; fi
  if printf '%s' "$html" | grep -Eiq 'g\.page/|maps\.app\.goo\.gl|google\.[a-z.]+/maps|search\.google\.com/local'; then google="ja"; else google="nein"; fi
fi

# Screenshot with a Chromium browser at phone size, fresh temporary profile (no cookies kept).
browser=""
for b in \
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
  "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge" \
  "/Applications/Chromium.app/Contents/MacOS/Chromium" \
  "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser" \
  "$(command -v google-chrome 2>/dev/null)" \
  "$(command -v chromium 2>/dev/null)" \
  "$(command -v chromium-browser 2>/dev/null)" \
  "$(command -v microsoft-edge 2>/dev/null)"; do
  if [ -n "$b" ] && [ -x "$b" ]; then browser="$b"; break; fi
done

# lauf <profile dir> <seconds> <more args...>: one headless browser run with a time limit.
# Chrome upgrades http:// to https:// on its own and blocks the page when https fails
# (ERR_BLOCKED_BY_CLIENT, seen on 9.12.), so http-only sites gave no picture. The screenshot run
# turns that off, but only when curl found the site reachable via http alone.
lauf() {
  local dir="$1" frist="$2" pid waechter
  shift 2
  "$browser" --headless=new --disable-gpu --hide-scrollbars --no-first-run --no-default-browser-check \
    --disable-extensions --user-data-dir="$dir" --force-device-scale-factor=2 "$@" 2>/dev/null &
  pid=$!
  ( sleep "$frist"; kill "$pid" 2>/dev/null ) >/dev/null 2>&1 &
  waechter=$!
  wait "$pid" 2>/dev/null
  { kill "$waechter"; wait "$waechter"; } 2>/dev/null
}

# messen <profile dir> <window size>: width in CSS px the browser really renders, measured on a
# local test page (no company page involved). Prints a number or nothing.
messen() {
  lauf "$1" 20 --window-size="$2" --virtual-time-budget=2000 --dump-dom "file://$profil/probe.html" >"$profil/probe.txt"
  grep -Eo 'breite=[0-9]{2,4}' "$profil/probe.txt" | head -n 1 | cut -d= -f2
}

rm -f "$bild"
breite="unbekannt"
if [ -n "$browser" ]; then
  profil="$(mktemp -d 2>/dev/null || mktemp -d -t handyansicht)"
  scheme="https"; nur_http=""
  [ "$https" = "nein" ] && { scheme="http"; nur_http="--disable-features=HttpsUpgrades,HttpsFirstBalancedModeAutoEnable,HttpsFirstModeV2ForEngagedSites"; }
  printf '%s\n' '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><body><script>document.body.textContent="breite="+window.innerWidth</script>' >"$profil/probe.html"
  # Headless Chrome keeps a minimum window width (about 500 px in Chrome 158 on macOS), so a
  # 390 px window still lays the page out wider and the picture is cut off on the right.
  # Fix: open a wider window and zoom the page so that exactly 390 px fit, like on a phone.
  fenster_b=390; fenster_h=844; dir="$profil/a"
  w="$(messen "$dir" 390,844)"
  if [ -n "$w" ] && [ "$w" -gt 390 ] && [ "$w" -le 1200 ]; then
    fenster_b="$w"; fenster_h=$(( (844 * w + 195) / 390 )); dir="$profil/b"
    mkdir -p "$dir/Default"
    awk -v w="$w" 'BEGIN { printf "{\"partition\":{\"default_zoom_level\":{\"x\":%.6f}}}\n", log(w / 390) / log(1.2) }' >"$dir/Default/Preferences"
    w="$(messen "$dir" "$fenster_b,$fenster_h")"
  fi
  [ -n "$w" ] && breite="$w"
  lauf "$dir" 45 --window-size="$fenster_b,$fenster_h" --user-agent="$ua" --virtual-time-budget=8000 \
    ${nur_http:+"$nur_http"} --screenshot="$bild" "$scheme://$domain/" >/dev/null
  case "$profil" in
    */tmp*|*/T/*|*/var/folders/*) rm -rf "$profil" ;;
  esac
fi

echo "viewport: $viewport"
echo "https: $https"
echo "google_link: $google"
echo "breite: $breite"
if [ -s "$bild" ]; then echo "bild: $bild"; elif [ -z "$browser" ]; then echo "bild: fehlt (kein Chrome, Edge, Chromium oder Brave gefunden)"; else echo "bild: fehlt"; fi
