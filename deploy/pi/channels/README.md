# WeatherStar browser channels (set up 2026-12-08)

## On the Pi (<PI_LAN_IP>)
- Channels container: `weatherstar-channels` (nginx:alpine, port 8095), defined in ~/weatherstar/docker-compose.yml
  (backup: docker-compose.yml.bak-20261208). Restart policy unless-stopped, so it comes back on boot.
- Pages: ~/weatherstar/channels/html (index.html, channels.js, channels.css); nginx: ~/weatherstar/channels/nginx.conf
- Shared playlist (both channels): ~/weatherstar/music/shared (30 MP3s, hard links to music/default + intl-src/server/music/weatherscan).
  Add or remove .mp3 files there; the pages pick them up on next load, with no restart.
- Proxies: /ws-fl/ -> weatherstar-fl (ws4kp 8.2.1, NWS, port 8094); /ws-ba/ -> weatherstar-ba (ws4kp-international 12.1.1, Open-Meteo, port 8093)

## URLs
- Menu:       http://<PI_LAN_IP>:8095/
- Tampa Bay:  http://<PI_LAN_IP>:8095/#tampa   (Palm Harbor > Clearwater > Oldsmar > Tampa > St. Petersburg, one full loop each, about 2.7 min)
- Buenos Aires: http://<PI_LAN_IP>:8095/#ba
- Tailnet (after the sudo tailscale command): https://<TAILSCALE_HOSTNAME>/weatherstar/  (+ #tampa / #ba)
- Options: ?dwell=N forces N seconds per city; ?volume=0.5; ?caption=0 hides the city caption; ?fs=0 stops the fullscreen request.
- Remote: UP/DOWN + OK in the menu; in a channel, LEFT/RIGHT skips city, BACK returns to the menu.

## TV apps
- tv-apps/*.ipk : LG webOS hosted-app shells (menu, Tampa, BA) that open the URLs above. Install via Developer Mode + webOS Dev Manager.
- tv-apps/windows-make-shortcuts.ps1 : Edge kiosk shortcuts for the Windows HTPC.

## Music shuffle + skip (2026-12-10)
- Playback is one <audio> in the menu page (html/channels.js); the city iframes are muted, so skip/history carry over into channels.
- Random start, then Fisher-Yates shuffle (crypto.getRandomValues, rejection sampling); full pass with no repeats, then reshuffle (never starts with the song just played).
- The first song of the previous session is remembered (localStorage key ws.lastFirst + cookie wslf) and never opens the next session.
- Menu now-playing row has prev/next arrowheads (#skip-back / #skip-next), D-pad reachable under the Status/Recipes links. History stack: back walks the played list, forward replays it before drawing new tracks.
- Backups: html/*.bak-20261210shuffle. Cache-bust: ?v=20261210shuffle in index.html.
