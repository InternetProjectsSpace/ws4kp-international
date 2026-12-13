#!/usr/bin/env python3
"""Host-side GOES IR frame fetcher for the Regional Satellite screen.

Downloads NOAA STAR sector JPEGs, crops and resizes them, paints the retro
WeatherStar palette over goes-assets/basemap.png and border.png, and writes
frames plus frames.json where the app serves them (default scripts/goes-ssa/).

Region, crop, and sector come from a JSON config. The bundled example is
Buenos Aires / Southern South America. Run from the repository root:

    python3 satellite/goes-ssa-fetch.py --config server/configs/satellite/buenos-aires.json

Or set WS4KP_SATELLITE_CONFIG. Cron every 2 minutes with flock. Needs numpy and Pillow.
"""
import gzip, hashlib, io, json, os, re, sys, time, urllib.request
import numpy as np
from datetime import datetime, timedelta, timezone
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import goes_geo

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
LISTING_MIN_AGE = 20 * 60
UA = {'User-Agent': 'ws4kp-international/1.0 (regional satellite; low volume)'}

PRODUCT = '13'
SATELLITE = 'GOES19'
SECTOR = 'ssa'
SRC_RES = '3600x2160'
BASE = ''
OUT = ''
KEEP = 12
OUT_W, OUT_H = 854, 367
SRC_W, SRC_H = 3600, 2160
CROP = (0, 0, 3600, 2160)
CITY_XY = (427, 183)
CITY_NAME = ''
ASSETS = os.path.join(ROOT, 'satellite', 'goes-assets')
NAME_RE = re.compile(r'$^')  # replaced in configure()


def configure():
    global PRODUCT, SATELLITE, SECTOR, SRC_RES, BASE, OUT, KEEP, OUT_W, OUT_H, SRC_W, SRC_H
    global CROP, CITY_XY, CITY_NAME, ASSETS, NAME_RE, _BASE
    path = os.environ.get('WS4KP_SATELLITE_CONFIG')
    if '--config' in sys.argv:
        path = sys.argv[sys.argv.index('--config') + 1]
    if not path:
        path = os.path.join(ROOT, 'server', 'configs', 'satellite', 'buenos-aires.json')
        log(f'no --config given; using the Buenos Aires example ({path})')
    with open(path, encoding='utf-8') as fh:
        cfg = json.load(fh)
    base_dir = os.path.dirname(os.path.abspath(path))

    def resolve(value, default):
        chosen = value or default
        if os.path.isabs(chosen):
            return chosen
        # Paths in the example are relative to the repository root.
        return os.path.abspath(os.path.join(ROOT, chosen))

    PRODUCT = str(cfg.get('product', '13'))
    SATELLITE = str(cfg.get('satellite', 'GOES19'))
    SECTOR = str(cfg.get('sector', 'ssa'))
    SRC_RES = str(cfg.get('srcResolution', '3600x2160'))
    BASE = f'https://cdn.star.nesdis.noaa.gov/{SATELLITE}/ABI/SECTOR/{SECTOR}/{PRODUCT}/'
    OUT = resolve(cfg.get('outputDir'), os.path.join('server', 'scripts', 'goes-ssa'))
    assets = cfg.get('assetsDir') or os.path.join('satellite', 'goes-assets')
    ASSETS = assets if os.path.isabs(assets) else os.path.abspath(os.path.join(ROOT, assets))
    if not os.path.isdir(ASSETS):
        ASSETS = os.path.abspath(os.path.join(base_dir, cfg.get('assetsDir', '')))
    KEEP = int(cfg.get('keep', 12))
    size = cfg.get('outputSize') or [854, 367]
    OUT_W, OUT_H = int(size[0]), int(size[1])
    # Geographic window (center + km, or bbox) -> pixel crop on this sector's JPEG.
    crop_f, grid, lon0 = goes_geo.crop_pixels(cfg)
    CROP = goes_geo.integer_crop(crop_f)
    SRC_W, SRC_H = int(grid['width']), int(grid['height'])
    cfg_res = cfg.get('srcResolution')
    if cfg_res and cfg_res != f'{SRC_W}x{SRC_H}':
        log(f'srcResolution {cfg_res} does not match the sector grid {SRC_W}x{SRC_H}; using the grid')
    SRC_RES = f'{SRC_W}x{SRC_H}'
    cx, cy = goes_geo.city_pixel(cfg, crop_f, grid, lon0, OUT_W, OUT_H)
    CITY_XY = (int(round(cx)), int(round(cy)))
    CITY_NAME = (cfg.get('city') or {}).get('name', '')
    _BASE = None
    NAME_RE = re.compile(
        r'(\d{4})(\d{3})(\d{2})(\d{2})_' + re.escape(SATELLITE) + r'-ABI-'
        + re.escape(SECTOR) + '-' + re.escape(PRODUCT) + '-' + re.escape(SRC_RES) + r'\.jpg'
    )
    log(f'{SATELLITE} {SECTOR} band {PRODUCT} crop {CROP} -> {OUT}')


# ---- retro 1995 WeatherStar palette pass (NumPy+Pillow only; ~15 ms per 854x367 frame on a Pi 4)
GRAY_LEVELS = 14
GRAY_FLOOR = 52         # darkest neutral (warm land / clear sky) -> dark gray instead of black
GRAY_TOP = 215          # brightest neutral non-border gray
SAT_MIN = 34            # below this a pixel is treated as neutral gray (kills JPEG chroma fringes)
NSTEPS = 14             # storm-intensity steps (banded like the 1995 radar legend)

# retro WeatherStar storm-intensity ramp: s in 0..1 (weak cold top -> extreme core)
STOPS = [(0.00, (0x2c, 0xd4, 0x2c)), (0.20, (0x20, 0xc8, 0x20)), (0.44, (0x00, 0x88, 0x00)),
         (0.50, (0xd8, 0xc0, 0x30)), (0.62, (0xd8, 0xc0, 0x30)), (0.70, (0xd8, 0x68, 0x00)),
         (0.80, (0xc8, 0x10, 0x10)), (0.92, (0x90, 0x00, 0x00)), (1.00, (0xe8, 0x00, 0xa0))]

def _lut():
    xs = np.array([s for s, _ in STOPS]); cs = np.array([c for _, c in STOPS], float)
    q = (np.arange(NSTEPS) + 0.5) / NSTEPS
    # step centres 0..1 but keep s in [0,0.92] for normal ramp; extreme magenta only via explicit index
    lut = np.stack([np.interp(q * 0.92, xs, cs[:, i]) for i in range(3)], 1)
    return lut.round().astype(np.uint8)
LUT = _lut()

def retro(im):
    """im: RGB PIL image (already at output size) -> retro-palette RGB PIL image."""
    # int32: Pi NumPy keeps int16 for (int16 array * Python int), so g*151 overflowed and bright pixels went black
    a = np.asarray(im.convert('RGB')).astype(np.int32)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    mx = a.max(2); mn = a.min(2); sat = mx - mn
    colored = sat >= SAT_MIN
    # ---- neutral grayscale, stepped, white borders kept crisp
    lum = ((r * 77 + g * 151 + b * 28) >> 8).astype(np.float32)
    # 2026-12-11gray: neutral ramp lifted to a dark-gray floor (GRAY_FLOOR) and stepped over ~14 levels up to light gray
    lv = np.round(np.clip(lum, 0, 235) / 235.0 * (GRAY_LEVELS - 1))
    gray = np.where(lum >= 236, 255, GRAY_FLOOR + lv * (GRAY_TOP - GRAY_FLOOR) / (GRAY_LEVELS - 1)).astype(np.uint8)
    out = np.repeat(gray[..., None], 3, 2)
    # ---- NOAA cold-top colours -> scalar intensity s in 0..1
    rf, gf, bf = r.astype(np.float32), g.astype(np.float32), b.astype(np.float32)
    d = np.maximum(mx - mn, 1).astype(np.float32)
    h = np.where(mx == r, ((gf - bf) / d) % 6, np.where(mx == g, (bf - rf) / d + 2, (rf - gf) / d + 4)) * 60
    h = h % 360
    magenta = colored & (r > g + 60) & (b > g + 60)
    cold = colored & (h >= 140) & (h <= 270) & ~magenta   # pale cyan / cyan / blue / navy (+ teal fringes)
    warm = colored & ~cold & ~magenta                       # green / yellow / orange / red / dark red
    s = np.zeros(gray.shape, np.float32)
    # cold: more green channel = weaker. pale cyan g~200 -> 0, navy g~8 -> 0.44
    s[cold] = 0.44 * np.clip(1 - (g[cold] - 8) / 200.0, 0, 1)
    # warm: hue 120(green)->0.50, 60(yellow)->0.62, 30(orange)->0.70, 0(red)->0.80, dark red -> 0.92
    hh = np.where(h > 270, 0, np.clip(h, 0, 120))
    sw = np.interp(hh, [0, 30, 60, 120], [0.80, 0.70, 0.62, 0.50])
    dark = (hh < 25) & (mx < 215)
    sw = np.where(dark, np.interp(mx, [150, 215], [0.92, 0.80]), sw)
    s = np.where(warm, sw, s)
    idx = np.clip((s / 0.92 * NSTEPS).astype(int), 0, NSTEPS - 1)
    col = LUT[idx]
    out = np.where(colored[..., None], col, out)
    out = np.where(magenta[..., None], np.array([0xe8, 0x00, 0xa0], np.uint8), out)
    return Image.fromarray(out.astype(np.uint8), 'RGB')



# ---- retro basemap composite (2026-12-11basemap)
# ASSETS is set in configure()
CLEAR_T = 125.0          # neutral brightness <= this: clear sky -> fully transparent (basemap shows through)
CLOUD_T = 195.0          # neutral brightness >= this: full light-cloud opacity
CLOUD_MAX = 0.70
CLOUD_COL = np.array([236, 236, 232], np.float32)
_BASE = None


def _assets():
    global _BASE
    if _BASE is None:
        try:
            base = np.asarray(Image.open(os.path.join(ASSETS, 'basemap.png')).convert('RGB')).astype(np.float32)
            border = np.asarray(Image.open(os.path.join(ASSETS, 'border.png')).convert('L')).astype(np.float32)[..., None] / 255.0
            if base.shape[:2] != (OUT_H, OUT_W) or border.shape[:2] != (OUT_H, OUT_W):
                raise ValueError('basemap size mismatch')
            _BASE = (base, border)
        except Exception as e:
            log(f'basemap assets unavailable ({e}); using plain retro IR')
            _BASE = False
    return _BASE


def composite(im):
    """im: 854x367 RGB Band 13 crop -> retro basemap + translucent cloud + retro storm palette."""
    assets = _assets()
    if not assets:
        return retro(im)
    base, border = assets
    a = np.asarray(im.convert('RGB')).astype(np.int32)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    sat = a.max(2) - a.min(2)
    lum = (r * 77 + g * 151 + b * 28) / 256.0
    colored = sat >= SAT_MIN
    storm = np.asarray(retro(im)).astype(np.float32)
    t = np.clip((lum - CLEAR_T) / (CLOUD_T - CLEAR_T), 0, 1)
    t = t * t * (3 - 2 * t)
    ac = np.where(colored, 0, CLOUD_MAX * t)[..., None].astype(np.float32)
    out = base * (1 - ac) + CLOUD_COL * ac
    out = np.where(colored[..., None], out * 0.04 + storm * 0.96, out)
    out = out * (1 - border) + 255.0 * border
    return Image.fromarray(np.clip(out + 0.5, 0, 255).astype(np.uint8), 'RGB')


def log(msg):
    print(time.strftime('%Y-%m-%d %H:%M:%S'), msg, flush=True)


def get(url, timeout=60):
    req = urllib.request.Request(url, headers={**UA, 'Accept-Encoding': 'gzip'})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        data = r.read()
        if r.headers.get('Content-Encoding') == 'gzip':
            data = gzip.decompress(data)
        return data


def scan_time(m):
    y, doy, hh, mm = (int(x) for x in m.groups())
    return datetime(y, 1, 1, tzinfo=timezone.utc) + timedelta(days=doy - 1, hours=hh, minutes=mm)


def main():
    os.makedirs(OUT, exist_ok=True)
    manifest_path = os.path.join(OUT, 'frames.json')
    try:
        manifest = json.load(open(manifest_path))
    except Exception:
        manifest = {'frames': []}
    have = {f['file']: f for f in manifest.get('frames', []) if os.path.exists(os.path.join(OUT, f['file']))}
    now = datetime.now(timezone.utc)
    newest = max((datetime.fromisoformat(f['time']) for f in have.values()), default=None)
    if len(have) >= KEEP and newest and (now - newest).total_seconds() < LISTING_MIN_AGE:
        return  # nothing new can be published yet
    listing = get(BASE).decode('utf-8', 'replace')
    names = sorted(set(m.group(0) for m in NAME_RE.finditer(listing)))[-KEEP:]
    if not names:
        log('listing has no frames')
        return
    frames = []
    for name in names:
        m = NAME_RE.fullmatch(name)
        t = scan_time(m)
        # 'r3' suffix = retro Band 13 + colored basemap frame (r = plain retro, r2 = gray floor): new file names make already-open pages (e.g. the :8098 Chromium) drop their cached GeoColor images
        out_name = f'{m.group(1)}{m.group(2)}{m.group(3)}{m.group(4)}r3.jpg'
        if out_name in have:
            frames.append(have[out_name])
            continue
        try:
            raw = get(BASE + name, timeout=120)
            im = Image.open(io.BytesIO(raw)).convert('RGB')
            if im.size != (SRC_W, SRC_H):
                raise ValueError(f'unexpected size {im.size}, expected {(SRC_W, SRC_H)}')
            im = im.crop(CROP).resize((OUT_W, OUT_H), Image.LANCZOS)
            if PRODUCT == '13':
                im = composite(im)
            buf = io.BytesIO()
            im.save(buf, 'JPEG', quality=92, subsampling=0, optimize=True)
            data = buf.getvalue()
            tmp = os.path.join(OUT, out_name + '.tmp')
            open(tmp, 'wb').write(data)
            os.replace(tmp, os.path.join(OUT, out_name))
            frames.append({'file': out_name, 'time': t.isoformat().replace('+00:00', 'Z'),
                           'sha1': hashlib.sha1(data).hexdigest(), 'src': name})
            log(f'new frame {name} -> {out_name} ({len(data)} B)')
        except Exception as e:
            log(f'frame {name} failed: {e}')
    frames.sort(key=lambda f: f['time'])
    frames = frames[-KEEP:]
    manifest = {'product': f'{SATELLITE} ABI {SECTOR} {PRODUCT}', 'source': BASE, 'updated': now.isoformat().replace('+00:00', 'Z'),
                'width': OUT_W, 'height': OUT_H, 'city': {'name': CITY_NAME, 'x': CITY_XY[0], 'y': CITY_XY[1]}, 'frames': frames}
    tmp = manifest_path + '.tmp'
    json.dump(manifest, open(tmp, 'w'), indent=1)
    os.replace(tmp, manifest_path)
    keep = {f['file'] for f in frames} | {'frames.json'}
    for fn in os.listdir(OUT):
        if fn not in keep and not fn.endswith('.tmp'):
            os.remove(os.path.join(OUT, fn))


if __name__ == '__main__':
    try:
        configure()
        main()
    except Exception as e:
        log(f'error: {e}')
        sys.exit(1)
