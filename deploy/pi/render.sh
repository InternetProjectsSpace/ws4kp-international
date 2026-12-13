#!/bin/bash
# render.sh -- turn this redacted tree into an installed WeatherStar stack on a Raspberry Pi (Debian 13 / Pi OS trixie, aarch64).
# Usage:  cp pi.env.example pi.env && $EDITOR pi.env && ./render.sh [--dry-run]
# It only COPIES files (substituting the <PLACEHOLDERS>); it never starts services, never touches Docker, never reads a stream key.
# Music MP3s are not part of the repo: fetch them as described in music/MUSIC-MANIFEST.md afterwards.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
[ -f "$HERE/pi.env" ] || { echo "create pi.env first (cp pi.env.example pi.env)"; exit 1; }
# shellcheck disable=SC1091
. "$HERE/pi.env"
DRY=0; [ "${1:-}" = "--dry-run" ] && DRY=1
W="$WEATHERSTAR_DIR"; H="${HOME_DIR:-$HOME}"
sub() { # sub <src> <dst>
  echo "  $1 -> $2"; [ $DRY = 1 ] && return 0
  mkdir -p "$(dirname "$2")"
  sed -e "s#<WEATHERSTAR_DIR>#$W#g" -e "s#<HOME>#$H#g" -e "s#<USER>#$USER#g" -e "s#<PI_LAN_IP>#$PI_LAN_IP#g" \
      -e "s#<TAILSCALE_HOSTNAME>#${TAILSCALE_HOSTNAME:-}#g" -e "s#<YOUTUBE_CHANNEL_LIVE_URL>#${YOUTUBE_CHANNEL_LIVE_URL:-https://www.youtube.com/}#g" \
      -e "s#<ISP2_ROUTER_IP>#${ISP2_ROUTER_IP:-}#g" -e "s#<NM_PROFILE>#${NM_PROFILE:-}#g" "$1" > "$2"
  [ -x "$1" ] && chmod +x "$2" || true
}
copy() { echo "  $1 -> $2"; [ $DRY = 1 ] || { mkdir -p "$(dirname "$2")"; cp -p "$1" "$2"; }; }
echo "== stream pipeline -> $W/stream-test"
for f in stream.sh pcmbuf.py refresh-chromium.sh brb-overlay.sh brb-overlay.py; do sub "$HERE/stream/$f" "$W/stream-test/$f"; done
copy "$HERE/stream/brb-720p.png" "$W/stream-test/brb-720p.png"
for f in playlist-normal.txt playlist-holiday.txt ATTRIBUTION.txt; do sub "$HERE/music/$f" "$W/stream-test/$f"; done
echo "== curation tier lists -> $W/music"
for f in permanent-rotation.txt holiday-second-rate.txt holiday-deprecation-candidates.txt; do copy "$HERE/music/$f" "$W/music/$f"; done
echo "== HLS mirror -> $W/hls-preview"
sub "$HERE/hls-preview/serve_hls.py" "$W/hls-preview/serve_hls.py"; copy "$HERE/hls-preview/index.html" "$W/hls-preview/index.html"
for f in start_preview.sh stop_preview.sh; do sub "$HERE/optional/dev/$f" "$W/hls-preview/$f"; done
echo "== channel chooser (:8095) -> $W/channels"
sub "$HERE/channels/nginx.conf" "$W/channels/nginx.conf"
for f in index.html channels.js channels.css season.js twc-years.js; do sub "$HERE/channels/html/$f" "$W/channels/html/$f"; done
copy "$HERE/channels/html/icons/pot_gold.png" "$W/channels/html/icons/pot_gold.png"; copy "$HERE/channels/html/icons/status.png" "$W/channels/html/icons/status.png"
echo "== systemd user units -> $H/.config/systemd/user"
for f in weatherstar-youtube.service weatherstar-chromium-refresh.service weatherstar-chromium-refresh.timer; do sub "$HERE/systemd/user/$f" "$H/.config/systemd/user/$f"; done
echo "== stream env example -> $H/.config/weatherstar/stream.env.example (create the real stream.env yourself)"
copy "$HERE/env/stream.env.example" "$H/.config/weatherstar/stream.env.example"
echo "== rendered crontab and nginx sites -> $W/rendered/ (install them by hand, see RECON.md)"
sub "$HERE/cron/weatherstar.crontab" "$W/rendered/weatherstar.crontab"
for f in broadcast-local weather-local; do sub "$HERE/nginx/$f" "$W/rendered/nginx/$f"; done
for f in setup-eth1-rtmp-route.example.sh setup-wifi-rtmp-route.example.sh; do sub "$HERE/network/$f" "$W/rendered/network/$f"; done
echo "done. Next: see RECON.md step list (docker compose, mods, music, systemctl --user enable --now ...)."
