# Regional Satellite

The optional Regional Satellite screen plays a loop of GOES infrared frames. The page does not download NOAA itself. `satellite/goes-ssa-fetch.py` runs on the host, and the container only serves the JPEGs it writes.

GOES-East (GOES-16 and GOES-19, 75.2° W) and GOES-West (GOES-17 and GOES-18, about 137° W) see the Americas. They do not see Europe, Africa, or Asia. For those regions a later agent would need a different imager; that is not implemented. See the end of this file.

## Pipeline

1. Pick a NOAA sector JPEG. The URL is `https://cdn.star.nesdis.noaa.gov/<satellite>/ABI/SECTOR/<sector>/<product>/`. The Buenos Aires example is `GOES19` / `ssa` / band `13` at `3600x2160`.
2. Turn the configured ground window into a pixel crop with `satellite/goes_geo.py`. The sector image is a flat sampling of the ABI fixed grid (constant radians per pixel). Latitude and longitude use the GOES-R geostationary equations (GRS80, PUG Volume 5 §4.2.8).
3. Crop and resize to `outputSize` (854×367 in the example).
4. Run `retro()` so cold cloud tops use the 1995 WeatherStar green/yellow/orange/red ramp, and neutral pixels become stepped gray.
5. Run `composite()` so clear sky is transparent over `basemap.png`, thin cloud is a translucent wisp, and the white lines in `border.png` stay crisp.
6. Write `<YYYYDDDHHMM>r3.jpg` plus `frames.json` (product, size, city marker, frame list). The page reads that manifest from `/scripts/goes-ssa/frames.json`.
7. Cron the script every two minutes under `flock`. The script skips the directory listing when it already has a full loop and the newest frame is under 20 minutes old.

`python3 satellite/goes_geo.py` checks the Buenos Aires example. It must print crop `(1345, 908, 2065, 1217)` with a per-edge delta of at most 2 px, and a city marker near `(376, 191)`. The current anchor matches that crop exactly (delta 0) and the marker at `(376, 191)`.

## Crop from latitude and longitude

The built-in `ssa` grid is the 3600×2160 Southern South America product. It is anchored so Buenos Aires (−34.6037, −58.3816) is pixel (1662, 1069), which is the fit the original crop was drawn from. The step is the ABI 2 km fixed-grid step, `56e-6` radians per pixel.

A config describes the window in one of two ways:

- `center` (`latitude`, `longitude`) plus `widthKm` and `heightKm`. Those kilometres are the ground distance across the crop **at the centre**, from the local metres-per-pixel. They are not a great-circle box of the corners, because scale changes toward the limb.
- `bbox` with `north`, `south`, `east`, `west` in degrees.

The Buenos Aires file uses the centre form. Its centre is the middle of the old pixel box, and the kilometre size is that box times the ground scale there, so the fetcher still crops `(1345, 908, 2065, 1217)`.

`city.latitude` / `city.longitude` are projected the same way and scaled into the 854×367 frame. The page drops a dot there. You do not set pixel `x`/`y` by hand.

`satellite` is `GOES19`, `GOES16`, `GOES18`, or `GOES17`. `longitude` overrides the nominal subpoint if a satellite has been moved. The `ssa` grid was measured on GOES-East; do not point it at GOES-West.

Other NOAA sector codes (`eus`, `cam`, `wus`, …) change the URL, but each JPEG has its own framing. Only `ssa` is calibrated in `goes_geo.SECTORS`. For another sector, add a `grid` object measured on that sector's full-resolution image:

```json
"grid": {
  "width": 4000,
  "height": 4000,
  "radPerPx": 5.6e-5,
  "anchor": { "latitude": 40.71, "longitude": -74.01, "column": 2100, "row": 2200 }
}
```

`anchor` is one city you have located by hand on the JPEG. `radPerPx` stays `5.6e-5` when the image is on the ABI 2 km grid; measure it from two cities if the sector is a different sampling. `srcResolution` must match `width`×`height`.

## Basemap

`satellite/goes-assets/basemap.png` and `border.png` are the shipped Buenos Aires art (854×367) and the default `assetsDir`. For another window, generate a new pair and point `assetsDir` at it:

```bash
python3 satellite/make_basemap.py \
  --config <SATELLITE_CONFIG> \
  --out <BASMAP_DIR>
```

The script downloads public-domain Natural Earth 10 m GeoJSON (land, lakes, rivers, coastline, admin-0, admin-1) into `satellite/.cache/` (not committed). It paints them in the same projection and crop as the fetcher.

Colours are sampled from the shipped files, not invented:

| Role | Sampled value | Where it goes |
|---|---|---|
| Land | `(124, 120, 100)` | most common pixel of `basemap.png` |
| Water | `(34, 60, 108)` | second fill; the bluer of the two |
| Border ink | `255` | non-zero pixels of `border.png` |

A generated Buenos Aires basemap agrees with the shipped land/water mask on 98.2% of pixels. The difference is inland rivers, which Natural Earth draws and the shipped fill mostly omits. Coasts, the Río de la Plata, and the provincial borders sit on the same pixels.

![Shipped Buenos Aires basemap beside one generated from Natural Earth](satellite-basemap-compare.png)

If the basemap size does not match `outputSize`, the fetcher logs that and falls back to the plain retro image with no map underneath.

## `retro()` — palette pass

Input is the cropped RGB JPEG already resized to the output size. Output is an RGB image. Neutral pixels become stepped gray. Coloured pixels become one of 14 storm-ramp colours. The function body is the one that runs on the Pi; the constants below are the ones in `satellite/goes-ssa-fetch.py`.

1. Convert to int32 RGB so the later `g * 151` luma weight does not overflow the way it did with int16 on the Pi's NumPy.
2. Per pixel, `sat = max(R,G,B) - min(R,G,B)`.
3. **`SAT_MIN = 34`**. A pixel with `sat` below this is treated as neutral. That threshold kills JPEG chroma fringes on what is really a gray cloud or a gray surface. `colored = sat >= SAT_MIN`.
4. Luma `lum = (R*77 + G*151 + B*28) >> 8` (integer BT.601-style weights).
5. Neutral ramp. **`GRAY_LEVELS = 14`**, **`GRAY_FLOOR = 52`**, **`GRAY_TOP = 215`**. Luma is clipped to 0…235, quantized to 14 steps, and mapped from `GRAY_FLOOR` up to `GRAY_TOP`, so clear-sky gray is dark gray rather than black. Luma `>= 236` stays 255 (the white border and the brightest cores, kept crisp).
6. Hue, only for coloured pixels. Standard 0–360° hue from the RGB max channel.
7. **Magenta mask**: `R > G+60` and `B > G+60`. Those pixels are forced to `(0xE8, 0x00, 0xA0)` and skip the ramp. NOAA uses magenta for the coldest tops.
8. **Cold mask**: coloured, hue in `[140, 270]` (cyan through blue), and not magenta. **Warm mask**: coloured and neither cold nor magenta (green, yellow, orange, red).
9. Intensity `s` in 0…1.
   - Cold: `s = 0.44 * clip(1 - (G-8)/200, 0, 1)`. More green means a weaker (paler) top. Pale cyan near `G=200` goes to 0. Navy near `G=8` goes to 0.44.
   - Warm: hue is folded into 0…120 and mapped `120° (green) → 0.50`, `60° (yellow) → 0.62`, `30° (orange) → 0.70`, `0° (red) → 0.80`. If the hue is under 25° and the max channel is under 215, that red is treated as dark and `s` slides from 0.80 at max 215 to 0.92 at max 150.
10. **`NSTEPS = 14`**. The index into the lookup table is `clip((s / 0.92) * NSTEPS, 0, 13)`. Dividing by 0.92 keeps the normal ramp inside the table; only the explicit magenta assignment uses the extreme end of the stops.
11. The coloured pixel is replaced by `LUT[index]`. Neutral pixels keep the stepped gray.

### LUT stops

`STOPS` is the continuous ramp. The 14-entry LUT samples it at the centres of 14 bins stretched across `s` in `[0, 0.92]` (`q = (i+0.5)/14`, then `q * 0.92`).

| `s` | RGB | Role |
|---|---|---|
| 0.00 | `(0x2C, 0xD4, 0x2C)` | light green, weakest coloured top |
| 0.20 | `(0x20, 0xC8, 0x20)` | green |
| 0.44 | `(0x00, 0x88, 0x00)` | dark green |
| 0.50 | `(0xD8, 0xC0, 0x30)` | yellow |
| 0.62 | `(0xD8, 0xC0, 0x30)` | yellow held |
| 0.70 | `(0xD8, 0x68, 0x00)` | orange |
| 0.80 | `(0xC8, 0x10, 0x10)` | red |
| 0.92 | `(0x90, 0x00, 0x00)` | dark red |
| 1.00 | `(0xE8, 0x00, 0xA0)` | magenta, reached by the magenta mask rather than the 14-step index |

## `composite()` — basemap and cloud

Input is the same resized Band 13 RGB, before `retro()` has replaced it. The function calls `retro()` itself for the storm layer.

1. Load `basemap.png` (RGB) and `border.png` (luminance, used as 0…1 coverage). Both must be exactly `outputSize`. Otherwise the frame is `retro()` only.
2. Same saturation test as `retro()`, with **`SAT_MIN = 34`**. `colored` pixels are storms. The rest are the clear-sky / thin-cloud field.
3. Luma as a float, `lum = (R*77 + G*151 + B*28) / 256`.
4. **`CLEAR_T = 125`**. **`CLOUD_T = 195`**. Normalize `(lum - CLEAR_T) / (CLOUD_T - CLEAR_T)` into 0…1 and smoothstep it (`t*t*(3-2*t)`). At or below 125 the sky is fully clear. At or above 195 the thin cloud is at full strength.
5. **`CLOUD_MAX = 0.70`**. Neutral pixels get opacity `CLOUD_MAX * t`. Coloured pixels get opacity 0 here, so the basemap is not dimmed by the storm test; the storm is composited in the next step. The cloud colour is **`CLOUD_COL = (236, 236, 232)`**.
6. `out = basemap * (1 - opacity) + CLOUD_COL * opacity`. Clear sky (`opacity` 0) is the basemap. A bright neutral cloud is a 70% white wisp over the map.
7. Where `colored`, replace with `out * 0.04 + retro * 0.96`, so the storm ramp covers the map but a little of the basemap remains.
8. `out = out * (1 - border) + 255 * border`. Border pixels become white and hide both cloud and storms.

## Outside the Americas

GOES does not cover Europe, Africa, or the Indian and west Pacific. Do not point this fetcher at those regions; the disk math will return off-Earth and the NOAA sector list has no imagery there.

A later coding agent, not this one, would add a second fetcher. No code for that belongs in this repository yet. The sources to read are:

- **EUMETSAT / Meteosat** (0° and the Indian Ocean satellite) for Europe, Africa, and the Middle East. The 0° full-disk IR is the analogue of GOES band 13. The geostationary equations are the same shape with a different subpoint longitude and a different image grid, which has to be calibrated the way `ssa` was.
- **JMA Himawari** (around 140.7° E) for east Asia, Australia, and the west Pacific. Himawari-8/9 band 13 is the clean longwave window, same idea as ABI band 13.

Both publish full-disk and regional imagery. A port would keep `retro()` and `composite()` as they are, and replace only the download URL, the sector grid, and the basemap generator's projection subpoint.
