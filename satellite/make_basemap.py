#!/usr/bin/env python3
"""Build basemap.png and border.png for a GOES sector window.

Land, lakes, rivers, coast, and admin-0 / admin-1 borders come from
public-domain Natural Earth. They are drawn in the same geostationary
projection and crop as goes-ssa-fetch.py, at the config output size
(854x367 for the Buenos Aires example).

Colours are sampled from satellite/goes-assets/basemap.png and border.png
so a generated Buenos Aires map uses the same olive land, blue water, and
white borders as the shipped pair. The shipped files stay the default;
this script writes a new pair only where you point --out.

    python3 satellite/make_basemap.py --config server/configs/satellite/buenos-aires.json --out /tmp/goes-basemap --compare
"""
import argparse
import json
import os
import sys
import urllib.request

from PIL import Image, ImageDraw

import goes_geo

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
ASSETS = os.path.join(ROOT, 'satellite', 'goes-assets')
CACHE = os.path.join(ROOT, 'satellite', '.cache', 'ne')
NE_BASE = 'https://cdn.jsdelivr.net/gh/martynafford/natural-earth-geojson@master'

LAYERS = {
    'land': '10m/physical/ne_10m_land.json',
    'lakes': '10m/physical/ne_10m_lakes.json',
    'rivers': '10m/physical/ne_10m_rivers_lake_centerlines.json',
    'coast': '10m/physical/ne_10m_coastline.json',
    'admin0': '10m/cultural/ne_10m_admin_0_boundary_lines_land.json',
    'admin1': '10m/cultural/ne_10m_admin_1_states_provinces_lines.json',
}


def sample_colors():
    """Most common land and water colours, and the border ink, from the shipped art."""
    base = Image.open(os.path.join(ASSETS, 'basemap.png')).convert('RGB')
    counts = {color: count for count, color in (base.getcolors(maxcolors=base.width * base.height) or [])}
    ranked = sorted(counts, key=counts.get, reverse=True)
    land, water = ranked[0], ranked[1]
    # water is the bluer of the two flat fills
    if water[2] < land[2]:
        land, water = water, land
    border = Image.open(os.path.join(ASSETS, 'border.png'))
    ink = 255
    found = border.getcolors(maxcolors=border.width * border.height) or []
    for _count, px in sorted(found, reverse=True):
        value = px if isinstance(px, int) else px[0]
        if value:
            ink = value
            break
    return land, water, ink


def load_layer(key):
    os.makedirs(CACHE, exist_ok=True)
    name = os.path.basename(LAYERS[key])
    path = os.path.join(CACHE, name)
    if not os.path.exists(path) or os.path.getsize(path) < 1000:
        rel = LAYERS[key]
        urls = [
            f'{NE_BASE}/{rel}',
            f'https://raw.githubusercontent.com/martynafford/natural-earth-geojson/master/{rel}',
        ]
        last = None
        for url in urls:
            try:
                print(f'downloading {url}', flush=True)
                urllib.request.urlretrieve(url, path)
                last = None
                break
            except Exception as exc:
                last = exc
        if last is not None:
            raise last
    with open(path, encoding='utf-8') as fh:
        return json.load(fh)


def iter_rings(geom):
    if not geom:
        return
    gtype = geom.get('type')
    coords = geom.get('coordinates') or []
    if gtype == 'Polygon':
        yield coords[0]
    elif gtype == 'MultiPolygon':
        for poly in coords:
            if poly:
                yield poly[0]
    elif gtype == 'LineString':
        yield coords
    elif gtype == 'MultiLineString':
        yield from coords


def view_bounds(crop, grid, lon0, pad=0.8):
    left, top, right, bottom = crop
    corners = []
    for col, row in ((left, top), (right, top), (left, bottom), (right, bottom),
                     ((left + right) / 2, (top + bottom) / 2)):
        ll = goes_geo.pixel_to_latlon(col, row, grid, lon0)
        if ll:
            corners.append(ll)
    lats = [c[0] for c in corners]
    lons = [c[1] for c in corners]
    return min(lats) - pad, max(lats) + pad, min(lons) - pad, max(lons) + pad


def ring_in_view(ring, bounds):
    if len(ring) < 2:
        return False
    south, north, west, east = bounds
    for lon, lat in ring[:: max(1, len(ring) // 8)]:
        if south <= lat <= north and west <= lon <= east:
            return True
    return False


def project_ring(ring, crop, grid, lon0, out_w, out_h):
    left, top, right, bottom = crop
    pts = []
    for lon, lat in ring:
        col, row = goes_geo.latlon_to_pixel(lat, lon, grid, lon0)
        x = (col - left) / (right - left) * (out_w - 1)
        y = (row - top) / (bottom - top) * (out_h - 1)
        pts.append((x, y))
    return pts


def draw(config, out_dir):
    land_c, water_c, ink = sample_colors()
    crop, grid, lon0 = goes_geo.crop_pixels(config)
    out_w, out_h = (config.get('outputSize') or [854, 367])[:2]
    out_w, out_h = int(out_w), int(out_h)
    bounds = view_bounds(crop, grid, lon0)
    base = Image.new('RGB', (out_w, out_h), water_c)
    draw_base = ImageDraw.Draw(base)
    border = Image.new('L', (out_w, out_h), 0)
    draw_border = ImageDraw.Draw(border)

    land = load_layer('land')
    for feat in land['features']:
        for ring in iter_rings(feat['geometry']):
            if ring_in_view(ring, bounds):
                draw_base.polygon(project_ring(ring, crop, grid, lon0, out_w, out_h), fill=land_c)
    lakes = load_layer('lakes')
    for feat in lakes['features']:
        for ring in iter_rings(feat['geometry']):
            if ring_in_view(ring, bounds):
                draw_base.polygon(project_ring(ring, crop, grid, lon0, out_w, out_h), fill=water_c)
    rivers = load_layer('rivers')
    for feat in rivers['features']:
        for ring in iter_rings(feat['geometry']):
            if ring_in_view(ring, bounds):
                draw_base.line(project_ring(ring, crop, grid, lon0, out_w, out_h), fill=water_c, width=1)
    for key in ('coast', 'admin0', 'admin1'):
        layer = load_layer(key)
        for feat in layer['features']:
            for ring in iter_rings(feat['geometry']):
                if ring_in_view(ring, bounds):
                    draw_border.line(project_ring(ring, crop, grid, lon0, out_w, out_h), fill=ink, width=1)

    os.makedirs(out_dir, exist_ok=True)
    base_path = os.path.join(out_dir, 'basemap.png')
    border_path = os.path.join(out_dir, 'border.png')
    base.save(base_path)
    border.save(border_path)
    print(f'wrote {base_path} and {border_path}', flush=True)
    print(f'colours land={land_c} water={water_c} border={ink}', flush=True)
    return base, border


def compare(generated, shipped_dir, out_path):
    from PIL import ImageFont
    base, border = generated
    shipped_b = Image.open(os.path.join(shipped_dir, 'basemap.png')).convert('RGB').resize(base.size)
    shipped_d = Image.open(os.path.join(shipped_dir, 'border.png')).convert('L').resize(border.size)
    same = 0
    total = base.width * base.height
    gp, sp = base.load(), shipped_b.load()
    for y in range(base.height):
        for x in range(base.width):
            a, b = gp[x, y], sp[x, y]
            if (a[2] > a[0]) == (b[2] > b[0]):
                same += 1
    print(f'land/water class match {same / total:.3f}', flush=True)
    gap = 12
    label_h = 28
    row_h = base.height
    canvas = Image.new('RGB', (base.width * 2 + gap, label_h + row_h * 2 + gap), (0, 0, 0))
    canvas.paste(shipped_b, (0, label_h))
    canvas.paste(base, (base.width + gap, label_h))
    canvas.paste(Image.merge('RGB', (shipped_d, shipped_d, shipped_d)), (0, label_h + row_h + gap))
    canvas.paste(Image.merge('RGB', (border, border, border)), (base.width + gap, label_h + row_h + gap))
    font = ImageFont.load_default()
    for path in ('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', '/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf'):
        if os.path.exists(path):
            font = ImageFont.truetype(path, 16)
            break
    pen = ImageDraw.Draw(canvas)
    pen.text((8, 4), 'shipped basemap', fill=(255, 255, 255), font=font)
    pen.text((base.width + gap + 8, 4), 'generated basemap', fill=(255, 255, 255), font=font)
    y2 = label_h + row_h + gap - 22
    pen.text((8, y2), 'shipped borders', fill=(255, 255, 0), font=font)
    pen.text((base.width + gap + 8, y2), 'generated borders', fill=(255, 255, 0), font=font)
    os.makedirs(os.path.dirname(out_path) or '.', exist_ok=True)
    canvas.save(out_path)
    print(f'wrote {out_path}', flush=True)


def main():
    parser = argparse.ArgumentParser(description='Generate a GOES-projection basemap and border mask')
    parser.add_argument('--config', default=os.path.join(ROOT, 'server', 'configs', 'satellite', 'buenos-aires.json'))
    parser.add_argument('--out', default=os.path.join(ROOT, 'satellite', '.cache', 'basemap-out'))
    parser.add_argument('--compare', action='store_true', help='write a shipped-vs-generated screenshot')
    parser.add_argument('--compare-out', default=os.path.join(ROOT, 'docs', 'satellite-basemap-compare.png'))
    args = parser.parse_args()
    with open(args.config, encoding='utf-8') as fh:
        config = json.load(fh)
    images = draw(config, args.out)
    if args.compare:
        compare(images, ASSETS, args.compare_out)


if __name__ == '__main__':
    try:
        main()
    except Exception as exc:
        print(f'error: {exc}', file=sys.stderr)
        sys.exit(1)
