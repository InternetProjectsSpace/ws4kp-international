# RECON.md: reconstituting Matt's WeatherStar Buenos Aires stack on a Raspberry Pi

Supplement to `ws4kp-mods` (MODS.md). Together the two packages hold every non-secret, non-copyrighted file of the running setup (snapshot of the Pi taken 2026-12-13). A coding agent should place this tree under `deploy/pi/` of the fork and write user docs from it.

Everything personal is replaced by a `<PLACEHOLDER>` (legend at the end). `deploy/pi/render.sh` substitutes them from a local, uncommitted `pi.env` and copies each file to its install path, so the files below are runnable after rendering.

## 1. What runs on the Pi

| Port / name | What | How it runs |
|---|---|---|
| :8093 `weatherstar-ba` | English Buenos Aires, ws4kp-international 12.1.1 + EN overrides | Docker (compose) |
| :8096 `weatherstar-ba-es` | Spanish (Rioplatense) edition; the YouTube broadcast's source page | Docker (compose) |
| :8094 `weatherstar-fl` | optional US edition (netbymatt/ws4kp) behind the Tampa Bay channel | Docker (compose); never needed for Buenos Aires |
| :8095 `weatherstar-channels` | channel chooser for TVs (nginx:alpine, static page + nginx proxying /ws-ba/, /ws-es/, /ws-fl/ and a JSON listing of the music folder) | Docker (compose) |
| :8098 | browser HLS player + HLS mirror of the broadcast (`serve_hls.py`, started by stream.sh) | child of weatherstar-youtube |
| `weatherstar-youtube.service` | Xvfb :99 (1280x720) + kiosk Chromium on :8096, ffmpeg x11grab 30 fps, `h264_v4l2m2m` hardware encode scaled to 1920x1080 (4.5 Mbps, GOP 30), AAC audio from the playlist, MPEG-TS pipe, tee to HLS and to a UDP hand-off, RTMP pusher to YouTube | systemd **user** unit (linger) |
| `weatherstar-chromium-refresh.timer` | 04:00 local daily: restart only Chromium behind the "Volvemos enseguida" slate | systemd user timer |
| cron every 2 min | `goes-ssa-fetch.py`: GOES-19 Band 13 frames for the Regional Satellite screen | user crontab |

Tested stack: Raspberry Pi 4B, Debian 13 "trixie" aarch64, ffmpeg 7.1.5 (Raspberry Pi build, has `h264_v4l2m2m`), Chromium 156, Docker 29 + compose v5, Python 3.13 (+ python3-tk, numpy 2.2, Pillow 11), NetworkManager, nginx and avahi (optional LAN names). Needed apt packages: `xvfb x11-utils chromium ffmpeg python3-tk python3-numpy python3-pil python3-requests curl util-linux network-manager docker-ce docker-compose-plugin` (+ `nginx avahi-daemon` for the optional names). The Pi's timezone is `America/Argentina/Buenos_Aires`; the music season switch uses the Pi's local date.

Data flow of the broadcast (stream.sh `run`): Xvfb -> Chromium (page URL is the single source of truth in stream.sh; refresh-chromium.sh re-reads it) -> ffmpeg #1 (x11grab + raw-PCM audio from a FIFO fed by `audio_feed` through `pcmbuf.py`, a 30 s elastic cushion) -> MPEG-TS pipe -> ffmpeg #2 `-c copy` tee to (a) `udp://127.0.0.1:5011` and (b) HLS in /tmp/ws4kp-hls (2 s segments, 6 in list) -> a separate self-reconnecting ffmpeg "pusher" reads the UDP feed and pushes FLV/RTMP to YouTube (watchdog kills it after 20 s without progress; 3 s later it reconnects). The pusher prefers eth1 (policy table 201), then wlan0 (table 200), else the default route.

## 2. File map (repo path under `deploy/pi/` -> install path)

| Repo path | Install path | Notes |
|---|---|---|
| `stream/stream.sh` | `<WEATHERSTAR_DIR>/stream-test/stream.sh` | `run` (systemd), `start/stop/frame/playlist`. Contains the season switch (Nov 26 - Dec 31 = holiday, else normal) and the CSPRNG shuffle with 15-position no-repeat gap |
| `stream/pcmbuf.py` | `.../stream-test/pcmbuf.py` | audio cushion |
| `stream/refresh-chromium.sh` | `.../stream-test/refresh-chromium.sh` | run by the timer |
| `stream/brb-overlay.sh`, `brb-overlay.py`, `brb-720p.png` | `.../stream-test/` | Tk full-screen slate shown while Chromium warms up (needs python3-tk). The PNG was rendered elsewhere; no generator exists on the Pi |
| `music/playlist-normal.txt`, `playlist-holiday.txt` | `.../stream-test/` | ffmpeg-concat style `file '<WEATHERSTAR_DIR>/stream-test/music/<normal|holiday>/X.mp3'` lines |
| `music/ATTRIBUTION.txt` | `.../stream-test/ATTRIBUTION.txt` | YouTube description credit text (some counts in its footer are stale) |
| `music/permanent-rotation.txt`, `holiday-second-rate.txt`, `holiday-deprecation-candidates.txt` | `<WEATHERSTAR_DIR>/music/` | curation registries. **No script reads them**; they are notes for whoever (human or bot) prunes the library |
| `music/MUSIC-MANIFEST.md/.json/.csv`, `fetch_music.py` | repo only | see section 5 |
| `systemd/user/weatherstar-youtube.service` | `~/.config/systemd/user/` | reads the key from `EnvironmentFile=~/.config/weatherstar/stream.env` |
| `systemd/user/weatherstar-chromium-refresh.{service,timer}` | `~/.config/systemd/user/` | |
| `env/stream.env.example` | `~/.config/weatherstar/stream.env` (you create it, chmod 600) | `STREAM_KEY=<YOUTUBE_STREAM_KEY>` |
| `cron/weatherstar.crontab` | append to the user crontab | goes-ssa-fetch every 2 min + @reboot |
| `hls-preview/serve_hls.py`, `index.html` | `<WEATHERSTAR_DIR>/hls-preview/` | stream.sh starts serve_hls.py itself; index.html embeds hls.js (Apache-2.0) |
| `optional/dev/start_preview.sh`, `stop_preview.sh` | `<WEATHERSTAR_DIR>/hls-preview/` | stand-alone preview using display :98 and the English :8093 page; stream.sh `run` calls stop_preview.sh |
| `channels/nginx.conf`, `channels/html/*`, `channels/README.md` | `<WEATHERSTAR_DIR>/channels/` | mounted by compose. The page's Status/Recipes/Mempool links point at Matt's other Pi sites: delete them (index.html + the IIFE at the end of channels.js) or point them elsewhere |
| `nginx/broadcast-local`, `weather-local` | `/etc/nginx/sites-available/` + symlink | optional vanity names |
| `network/setup-eth1-rtmp-route.example.sh`, `setup-wifi-rtmp-route.example.sh` | run once with sudo | **generic examples only**, see section 4 |
| `optional/bitcoind-lowprio.sh` | optional | only if the same Pi also runs bitcoind (Nice 19, idle IO, CPUWeight 20) |
| `optional/fl-us/ws.min.js` | `<WEATHERSTAR_DIR>/overrides/ws.min.js` | only for the US :8094 container: upstream netbymatt/ws4kp minified bundle with the hourly scroll slowed (scrollSpeed 50 -> 40 px/s). Skip it, or re-apply that one tweak to a fresh upstream build |
| `render.sh`, `pi.env.example` | run on the Pi | substitutes placeholders and copies files; does not start anything |

Already covered by `ws4kp-mods` (do not duplicate): `deploy/docker-compose.pi.yml` (identical to the live compose file; verified), `es-edition/`, `en-overrides/`, `satellite/` (the Pi's goes-ssa-fetch.py differs from the packaged one only by the two path constants), `font-build/`.

### How the mods land on the Pi (the part MODS.md leaves implicit)

The compose file bind-mounts **whole directories** over the Spanish container, so `<WEATHERSTAR_DIR>/intl-es/app-es/` must hold the complete upstream tree for those four folders, not just the changed files:
1. Check out upstream mwood77/ws4kp-international at 6a357df (tag 12.1.1).
2. Copy upstream `server/scripts`, `views`, `server/fonts`, `server/styles` to `<WEATHERSTAR_DIR>/intl-es/app-es/{server/scripts,views,server/fonts,server/styles}`.
3. Overlay `es-edition/` on top (same relative paths), then run `font-build/build_v2.py` to generate the -v2 fonts into `app-es/server/fonts/` (see the font warning in section 6).
4. English container: copy `en-overrides` files to `<WEATHERSTAR_DIR>/overrides/` under these names: `hourly.mjs`, `settings.mjs`, `ba-fetch.mjs` (utils/fetch.mjs), `ba-radar.mjs` (radar.mjs), `ba-radar.ejs` (radar.ejs).
5. `satellite/goes-ssa-fetch.py` -> `<WEATHERSTAR_DIR>/intl-es/goes-ssa-fetch.py`; `satellite/goes-assets/*.png` -> `<WEATHERSTAR_DIR>/intl-es/goes-assets/`; fix its `OUT`/`ASSETS` constants (the `<WEATHERSTAR_DIR>` placeholders). The frames land in `app-es/server/scripts/goes-ssa/`, which both BA containers mount.
6. `docker-compose.yml` = `deploy/docker-compose.pi.yml`, in `<WEATHERSTAR_DIR>`. Both BA containers use `ghcr.io/mwood77/ws4kp-international:latest`.

## 3. Install order

1. Flash Pi OS trixie, set timezone (`sudo timedatectl set-timezone America/Argentina/Buenos_Aires` or your own), install the apt packages above, install Docker. `sudo loginctl enable-linger $USER` (the broadcast is a user service).
2. `cp pi.env.example pi.env`, edit, `./render.sh --dry-run`, then `./render.sh`.
3. Mods and containers (previous section), then `cd <WEATHERSTAR_DIR> && docker compose up -d`. Check: `curl -sI http://127.0.0.1:8096/`, `:8093`, `:8095`.
4. Music: `python3 deploy/pi/music/fetch_music.py --dest <WEATHERSTAR_DIR>`, add your own legal copies of any licensed tracks you want (manifest lists them), keep ATTRIBUTION.txt in the stream description.
5. Satellite: `crontab -e`, paste `<WEATHERSTAR_DIR>/rendered/weatherstar.crontab`. Run `python3 <WEATHERSTAR_DIR>/intl-es/goes-ssa-fetch.py` once by hand; `app-es/server/scripts/goes-ssa/frames.json` should appear.
6. Stream key: `mkdir -p ~/.config/weatherstar && cp env/stream.env.example ~/.config/weatherstar/stream.env && chmod 600 ... && $EDITOR ...`. Without a key the service runs as a **dry run** (RTMP branch to /dev/null) and the LAN mirror still works, which is the safe first test.
7. `systemctl --user daemon-reload && systemctl --user enable --now weatherstar-youtube.service weatherstar-chromium-refresh.timer`. Watch `/tmp/stream-test/run.log`, `ffmpeg.log`, `rtmp.log` (stream.sh redacts the key in it). Preview: `http://<PI_LAN_IP>:8098/`.
8. Optional: nginx names, eth1/wlan0 routing, Tailscale path (section 4).

Verified runtime facts for troubleshooting: Chromium needs ~35 s warm-up (WARM); the hardware encoder needs SPS/PPS re-inserted at each keyframe (`dump_extra=freq=keyframe`), otherwise HLS segments are undecodable; running Chromium at 1280x720 and upscaling to 1080p in ffmpeg gave the smoothest scroll; `-re` must NOT be used on the PCM pipe; track deprecation and playlist regeneration take effect at the next `systemctl --user restart weatherstar-youtube` (the audio loop reads `/tmp/stream-test/playlist.txt` once per pass; a missing file just logs an ffmpeg error and skips).

## 4. Network examples (generic)

`network/*.example.sh` install a NetworkManager dispatcher that makes a second NIC (eth1 = USB Ethernet on a **second ISP**, table 201; or wlan0, table 200) carry only the RTMP push: traffic sourced from that NIC's IP uses its own routing table, via a policy rule (`ip rule add from <ip>/32 lookup 201`). The main routing table, the primary default route, Tailscale and Docker are untouched; the NM profile must have `ipv4.never-default=yes`. stream.sh checks rule, route and a 4 s TCP probe before binding ffmpeg (`-local_addr`) to that IP and falls back to the default route, re-evaluating at each reconnect; `RTMP_IFACE=eth0|eth1|wlan0` forces a choice. The eth1 script also enables 50 MB persistent journald. Review before running; they need root. Placeholders: `<ISP2_ROUTER_IP>` (its last-resort gateway guess), `<NM_PROFILE>`.

Optional LAN names: nginx sites `broadcast-local` and `weather-local` expect `broadcast.local` and `weather.local` to resolve to the Pi (Matt's Pi publishes per-interface mDNS aliases with a small compiled helper that is not included; use `avahi-publish -a -R broadcast.local <PI_LAN_IP>`, a router DNS record or hosts entries instead). Optional Tailscale path for the chooser: `tailscale serve --bg --set-path /weatherstar http://127.0.0.1:8095`.

## 5. Music

See `music/MUSIC-MANIFEST.md`. Summary: 159 distinct recordings = 81 licensed/commercial (manifest only), 69 CC BY and 3 CC0 (all with verified source links), 4 Suno non-commercial (upstream default bundle) and 2 custom arrangements (not included). Season switch and shuffle logic live in stream.sh; the chooser's own holiday gate is `channels/html/season.js`.

Track deprecation procedure used on the Pi (for a future maintenance bot): move the LAN copy from `music/shared/` to `music/deprecated/`; delete the broadcast copy in `stream-test/music/<season>/`; delete its line from `playlist-normal.txt`/`playlist-holiday.txt` and from `/tmp/stream-test/playlist.txt`; leave ATTRIBUTION.txt alone. Tracks listed in the permanent-rotation list must never be deprecated on a first request.

## 6. Things to know / gaps

- **Fonts.** The Star4000 -v2 fonts must not be in the public repo (licence). `ws4kp-mods.tar.gz` currently contains them in `es-edition/server/fonts/` (10 files named `Star4000*-v2.{ttf,woff2}`); remove them from the fork and keep only `font-build/build_v2.py`, which regenerates them from the user's own legally obtained fonts. `stream/brb-720p.png` is a rendered image that uses the same typeface; if that matters to you, regenerate the slate.
- `<WEATHERSTAR_DIR>/music/lan-holiday-permanent-rotation.txt` is referred to in Matt's notes but **does not exist on the Pi** (checked 2026-12-13), so it is not in this package.
- The channel page's "(YY)" release-year markers (`twc-years.js`) and `ATTRIBUTION.txt` mention commercial Weather Channel-era titles by name only; no audio is involved.
- ATTRIBUTION.txt says 63 normal-folder tracks; the folder actually holds 48 after later removals (Clean Soul, Funkorama and others were deprecated). The playlist files are the truth.
- Not included on purpose: all `*.bak*` files; `stream.sh.720up`; `stream-test/perf/`, `results*/`, `sampler.py`, `run-test.sh`, `revert-1080p.sh`, the 540p/1080p BRB images (tuning experiments); Plex IPTV files `plex/*`, `streams/`, `weatherstar-{ba,fl}-stream.service`, `weatherstar-plex.service` (retired 2026-12-08); `weatherscan-urls.txt` and `download-weatherscan.sh` (fetch commercial Weatherscan music from an archive); `sync-state/` (Mac sync state); Matt's Status/Recipes/Mempool sites, their nginx sites and cron jobs; the stale `intl-es/app` and `intl-src` snapshots; the `vanity-mdns` binary.
- Secrets handling: stream.sh never prints the key; the RTMP log pipe rewrites `live2/<key>` to `live2/[REDACTED]`. The literal `live2` that remains in stream.sh is the public YouTube ingest path (`rtmp://a.rtmp.youtube.com/live2/`), not a key.

## 7. Placeholder legend

| Placeholder | Meaning |
|---|---|
| `<YOUTUBE_STREAM_KEY>` | the YouTube stream key; only ever in the uncommitted `stream.env` |
| `<WEATHERSTAR_DIR>` | install folder on the Pi (Matt's was a folder named weatherstar in his home directory) |
| `<HOME>`, `<USER>` | home directory and Linux user running the stack |
| `<PI_LAN_IP>` | the Pi's LAN address |
| `<LAN_IP>` | any other private LAN address (none expected) |
| `<TAILSCALE_HOSTNAME>` | the Pi's tailnet name (only the chooser's optional links) |
| `<YOUTUBE_CHANNEL_LIVE_URL>` | the channel's /live URL shown on the chooser page |
| `<ISP2_ROUTER_IP>`, `<NM_PROFILE>` | second-ISP router and NetworkManager profile for the eth1 example |
