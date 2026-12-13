# Deploying this fork on a Raspberry Pi 4

This is a procedure for a coding agent setting up an unattended WeatherStar display. It does not include anyone's stream key, LAN address, hostname, or home directory. Wherever you see `<PLACEHOLDER>`, the operator supplies the value and it stays out of git.

The app itself is the normal Node server (`node index.js`, port 8080). Docker is the same image upstream builds. The satellite fetcher and the optional broadcast pipeline run on the host, next to the container, because they need Python imaging libraries, the Pi's display, and the Pi's hardware H.264 encoder.

The redacted files that rebuild the running Pi, minus personal and login details, are in `deploy/pi/`. [RECON.md](RECON.md) maps every file to its install path and the order to apply them. `deploy/pi/render.sh` fills the placeholders from an uncommitted `pi.env`. `<WEATHERSTAR_DIR>/music/lan-holiday-permanent-rotation.txt` is mentioned in notes but was not on the Pi, so it is not in this tree; treat it as optional and do not invent it. The compose file bind-mounts whole directories onto the Spanish container, so `<WEATHERSTAR_DIR>/intl-es/app-es/` needs the full upstream `server/scripts`, `views`, `server/fonts` and `server/styles` trees, with the Spanish edition overlaid, not only the files that differ. Generate the `-v2` fonts locally with `font-build/build_v2.py`; do not commit them.

## 1. WeatherStar in Docker

On the Pi, clone this repository to a directory you choose. Call that directory `<WEATHERSTAR_DIR>` below.

```bash
cd <WEATHERSTAR_DIR>
docker compose -f deploy/docker-compose.example.yml build
docker compose -f deploy/docker-compose.example.yml up -d
```

Before the first `up`, copy the example compose file and replace:

| Placeholder | What the operator puts there |
|---|---|
| `<TIMEZONE>` | IANA zone, for example `America/Argentina/Buenos_Aires` or `Europe/Madrid` |
| `<CITIES_FILE>` | Absolute path of a city JSON file. Use `server/configs/cities/argentina.json` or `spain.json` as a starting point, or omit the volume and `WS4KP_CITIES_FILE` to keep the built-in US lists. |
| `<SATELLITE_FRAMES_DIR>` | A host directory the fetcher writes and the container reads. Create it first. |

The container serves the site on port 8080. Publish a different host port in the compose file if 8080 is taken. Do not bake a private IP into the app.

A mounted `cities.json` is picked up by `GET /api/cities` without rebuilding the image. The same file can be chosen at runtime in the browser with `?cities=argentina` or `?cities=spain` (those names are the examples shipped in `server/configs/cities/`). A query string wins over the mounted file, so you can preview another country without restarting.

Language is a setting, not a second container. English is the default. `?settings-language-select=es` selects Spanish. Share links from the page include the current settings.

Kiosk mode is the existing Kiosk checkbox (`?settings-kiosk-checkbox=true`). Speed stays at Normal unless the operator picks Slow.

## 2. Regional Satellite, for any city in the Americas

The screen is off until the playlist checkbox is on. The container never calls NOAA. A host cron job downloads a GOES sector JPEG, crops a ground window, paints the retro palette over a basemap, and writes `frames.json` plus JPEGs into `<SATELLITE_FRAMES_DIR>`, mounted at `/app/server/scripts/goes-ssa`. The page loads `/scripts/goes-ssa/frames.json`.

The constant list (`SAT_MIN`, `CLEAR_T`, `CLOUD_MAX`, the LUT stops) and the geostationary math are in [SATELLITE.md](SATELLITE.md). This section is the procedure for a new city. Buenos Aires is the worked example, not a hard-coded crop.

Packages, on the Pi, outside the container:

```bash
sudo apt-get install -y python3-numpy python3-pil
```

### 2.1 Config

Copy `server/configs/satellite/buenos-aires.json` to `<SATELLITE_CONFIG>` and edit:

| Field | What to put |
|---|---|
| `satellite` | `GOES19` or `GOES16` (75.2° W, the Americas from the east) or `GOES18` / `GOES17` (about 137° W, the Pacific side). GOES does not see Europe, Africa, or Asia. |
| `sector` | NOAA sector code. `ssa` is calibrated (Southern South America, 3600×2160). Other codes (`eus`, `cam`, `wus`, …) need a `grid` block; see SATELLITE.md. |
| `product` | `13` for clean longwave IR. Leave this unless you know the band. |
| `center`, `widthKm`, `heightKm` | Centre of the view and its ground size at that centre, in kilometres. This replaces a pixel crop. The Buenos Aires numbers reproduce pixel crop `(1345, 908, 2065, 1217)` exactly. |
| `city` | `name`, `latitude`, `longitude` of the dot. The fetcher projects it; do not set pixel x/y. |
| `outputDir` | `<SATELLITE_FRAMES_DIR>`. |
| `assetsDir` | `satellite/goes-assets` for the shipped Buenos Aires art, or the directory you generate in the next step. |
| `framesPath` | `scripts/goes-ssa/` so the container URL matches the mount. |

Check the crop before downloading imagery:

```bash
python3 satellite/goes_geo.py
```

For the shipped example this prints crop `(1345, 908, 2065, 1217)` and city marker `(376, 191)`.

### 2.2 Basemap

The shipped `satellite/goes-assets/basemap.png` and `border.png` match the Buenos Aires window. For a different window:

```bash
python3 satellite/make_basemap.py --config <SATELLITE_CONFIG> --out <BASMAP_DIR>
```

Set `assetsDir` to `<BASMAP_DIR>`. The script pulls Natural Earth (public domain) and samples land `(124, 120, 100)`, water `(34, 60, 108)`, and white borders from the shipped PNGs. [satellite-basemap-compare.png](satellite-basemap-compare.png) is the shipped art beside a regeneration of the same Buenos Aires window (98.2% of pixels in the same land/water class).

### 2.3 Fetch, palette, manifest, cron

From `<WEATHERSTAR_DIR>`:

```bash
python3 satellite/goes-ssa-fetch.py --config <SATELLITE_CONFIG>
```

Each new scan is cropped, resized to 854×367, passed through `retro()` (stepped gray, then the green/yellow/orange/red storm ramp), then `composite()` (clear sky shows the basemap, thin cloud is a wisp at up to 70% opacity, cold tops use the ramp, borders stay white). Frames land as `<YYYYDDDHHMM>r3.jpg`. `frames.json` lists them with the city marker.

Cron, every two minutes, with `flock` so a slow download cannot overlap:

```cron
*/2 * * * * flock -n <WEATHERSTAR_DIR>/satellite/goes-ssa.lock python3 <WEATHERSTAR_DIR>/satellite/goes-ssa-fetch.py --config <SATELLITE_CONFIG> >> <WEATHERSTAR_DIR>/satellite/goes-ssa.log 2>&1
```

Enable the screen with `?satellite-checkbox=true`. `?satellite=buenos-aires` loads the example config's label and frame path. A stale or missing loop (newest frame older than three hours) skips the screen and retries. Local Radar is a separate checkbox and is unchanged.

`satellite/examples/frames.sample.json` is the manifest shape. Do not commit generated JPEGs.

Europe, Africa, and the west Pacific need EUMETSAT/Meteosat or Himawari, not this fetcher. That port is not in this tree; SATELLITE.md says what a later agent would read.

## 3. Optional 24/7 broadcast

This pipeline is for a Pi 4 that should push the kiosk to YouTube (or any RTMP endpoint) continuously. Nothing here is a private script. The operator writes it from this description and supplies `<YOUTUBE_STREAM_KEY>` at runtime, usually from a file such as `<STREAM_KEY_FILE>` with mode `600`. Never pass the key as a world-readable argument in a repo file, and never commit it.

Why the pieces are split this way:

1. **Xvfb** gives Chromium a real X display without a monitor. The capture is what the browser paints, including CSS scale, so the hourly scroll's whole-screen-pixel steps are the pixels that get encoded.
2. **Chromium kiosk at 1280×720** is the page at a size the Pi can composite. The WeatherStar layout is 640×480; kiosk mode scales it. 720p is enough for the browser and cheaper than compositing 1080p in Chromium on a Pi 4.
3. **ffmpeg x11grab at 30 fps** matches the hourly scroll clock (`baseDelay` 1000/30 at the default speed, one screen pixel per captured frame when Hourly scroll is 1 px). Grabbing the X display, not a tab's canvas, keeps the scan-line overlay and the page scale.
4. **h264_v4l2m2m** is the Pi's hardware encoder. A software x264 encode of 1080p will not hold 30 fps on a Pi 4. Scale with `scale=1920:1080:flags=bilinear` after the grab: bilinear is the cheap upscale from 720p, and the retro graphics do not benefit from a sharper kernel. `-g 30` is one keyframe per second at 30 fps, which is what YouTube's ingest expects for a clean recovery after a blip.
5. **Audio** is a separate playlist of local files decoded to raw PCM and clocked by an elastic buffer (`aresample=async=1`). Raw PCM from a concat demuxer does not depend on MP3 frame boundaries, so the next track starts on the same clock instead of inserting a gap. The elastic buffer absorbs the difference between the audio file clock and the 30 fps video clock so the two do not drift apart over a long stream.
6. **A watchdog** restarts Xvfb, Chromium, or ffmpeg when one of them exits. Check that ffmpeg is alive and has written a packet recently; restart the whole chain if either is stale. Back off between restarts so a bad key does not hot-loop.

Sketch of the process order. The operator fills the placeholders; do not commit the key.

```bash
Xvfb :99 -screen 0 1280x720x24 &
export DISPLAY=:99

chromium \
  --kiosk --no-first-run --disable-infobars --autoplay-policy=no-user-gesture-required \
  --window-size=1280,720 --window-position=0,0 \
  "<WEATHERSTAR_URL>" &

ffmpeg -nostdin -loglevel warning \
  -f x11grab -video_size 1280x720 -framerate 30 -i "$DISPLAY" \
  -thread_queue_size 1024 -f concat -safe 0 -stream_loop -1 -i "<AUDIO_PLAYLIST>" \
  -filter_complex "[0:v]scale=1920:1080:flags=bilinear,format=yuv420p[v];[1:a]aresample=async=1:first_pts=0[a]" \
  -map "[v]" -map "[a]" \
  -c:v h264_v4l2m2m -b:v 4500k -maxrate 4500k -bufsize 9000k -g 30 \
  -c:a aac -b:a 160k -ar 44100 -ac 2 \
  -f flv "rtmp://a.rtmp.youtube.com/live2/$(cat <STREAM_KEY_FILE>)"
```

`<WEATHERSTAR_URL>` is the Docker site, for example `http://127.0.0.1:8080/?settings-kiosk-checkbox=true`. `<AUDIO_PLAYLIST>` is an ffmpeg concat list (`file '<ABSOLUTE_AUDIO_PATH>'` per line) of files the operator owns. `<STREAM_KEY_FILE>` is created in YouTube Studio and stored by the operator. The same FLV H.264 + AAC shape works for any RTMP ingest; only the URL and the key change.

The watchdog is a systemd unit with `Restart=always` around each process, or a small loop. Restart ffmpeg if it has exited. Restart Chromium if the X window is gone. Restart Xvfb only if `DISPLAY` is dead, and then the other two, because they depend on it. Point logs at `<WEATHERSTAR_DIR>/broadcast.log`.

## 4. Fonts, if Spanish accents should match Star4000

Follow `font-build/README.md` on the machine that builds the image, or on the host if you bind-mount `server/fonts`. Generate the `-v2` files locally. Do not commit them. Without them the app still runs: English is identical, and Spanish accents use a fallback face for those letters only.
