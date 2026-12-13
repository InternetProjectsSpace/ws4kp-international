"""Geostationary navigation for NOAA STAR GOES sector JPEGs.

The sector images are a flat sampling of the ABI fixed grid: scanning angles
change by a constant radians-per-pixel, and latitude/longitude are the GOES-R
geostationary projection (GRS80, PUG Volume 5 section 4.2.8).

The built-in ``ssa`` grid is the 3600x2160 Southern South America product.
It is anchored so Buenos Aires (-34.6037, -58.3816) is pixel (1662, 1069),
which is the fit the original crop was drawn from. With that anchor, the
historical pixel crop (1345, 908, 2065, 1217) is the ground window
described by the Buenos Aires example config.

GOES-East (GOES-16/19) sits at 75.2 W and sees the Americas. GOES-West
(GOES-17/18) sits near 137 W and sees the Pacific and western Americas.
Neither sees Europe, Africa, or Asia.
"""
import math

REQ = 6378137.0
RPOL = 6356752.31414
# perspective point height + Earth equatorial radius
H = 42164160.0
# ABI 2 km fixed-grid step. The SSA JPEG matches this step.
ABI_RAD_PER_PX = 56.0e-6

# Nominal operational longitudes. Override with config "longitude" if a bird has drifted.
SATELLITES = {
    'GOES19': -75.2,
    'GOES16': -75.2,
    'GOES18': -137.0,
    'GOES17': -137.2,
}

# Grids calibrated for a satellite family. ``anchor`` is a city whose pixel
# was measured on that sector's full-resolution JPEG.
SECTORS = {
    'ssa': {
        'width': 3600,
        'height': 2160,
        'rad_per_px': ABI_RAD_PER_PX,
        'satellites': ('GOES19', 'GOES16'),
        'anchor': {
            'latitude': -34.6037,
            'longitude': -58.3816,
            'column': 1662,
            'row': 1069,
        },
    },
}

# Historical Buenos Aires crop, the check for the default geographic window.
BA_CROP = (1345, 908, 2065, 1217)


def satellite_longitude(name, override=None):
    if override is not None:
        return float(override)
    key = str(name).upper().replace('-', '')
    if key not in SATELLITES:
        known = ', '.join(sorted(SATELLITES))
        raise KeyError(f'Unknown satellite {name}. Known: {known}. GOES only covers the Americas.')
    return SATELLITES[key]


def latlon_to_xy(lat, lon, lon0):
    """Geodetic degrees to ABI scanning angles (x east, y north) in radians."""
    phi = math.radians(lat)
    lam = math.radians(lon - lon0)
    phic = math.atan((RPOL * RPOL) / (REQ * REQ) * math.tan(phi))
    rc = RPOL / math.sqrt(1 - ((REQ * REQ - RPOL * RPOL) / (REQ * REQ)) * math.cos(phic) ** 2)
    sx = H - rc * math.cos(phic) * math.cos(lam)
    sy = -rc * math.cos(phic) * math.sin(lam)
    sz = rc * math.sin(phic)
    y = math.atan(sz / sx)
    x = math.asin(-sy / math.sqrt(sx * sx + sy * sy + sz * sz))
    return x, y


def xy_to_latlon(x, y, lon0):
    """ABI scanning angles in radians to geodetic degrees. None if off the disk."""
    re2 = REQ * REQ
    rp2 = RPOL * RPOL
    a = math.sin(x) ** 2 + math.cos(x) ** 2 * (math.cos(y) ** 2 + (re2 / rp2) * math.sin(y) ** 2)
    b = -2 * H * math.cos(x) * math.cos(y)
    c = H * H - re2
    disc = b * b - 4 * a * c
    if disc < 0 or a == 0:
        return None
    rs = (-b - math.sqrt(disc)) / (2 * a)
    sx = rs * math.cos(x) * math.cos(y)
    sy = -rs * math.sin(x)
    sz = rs * math.cos(x) * math.sin(y)
    lat = math.degrees(math.atan((re2 / rp2) * (sz / math.sqrt((H - sx) ** 2 + sy * sy))))
    lon = math.degrees(math.radians(lon0) - math.atan(sy / (H - sx)))
    return lat, lon


def _grid_from_dict(raw):
    anchor = raw['anchor']
    return {
        'width': int(raw['width']),
        'height': int(raw['height']),
        'rad_per_px': float(raw.get('rad_per_px', raw.get('radPerPx', ABI_RAD_PER_PX))),
        'anchor': {
            'latitude': float(anchor['latitude']),
            'longitude': float(anchor['longitude']),
            'column': float(anchor['column']),
            'row': float(anchor['row']),
        },
        'satellites': tuple(raw.get('satellites') or ()),
    }


def resolve_grid(sector, config=None):
    """Built-in sector, or a ``grid`` block on the config for a sector we have not calibrated."""
    if config and config.get('grid'):
        return _grid_from_dict(config['grid'])
    key = str(sector).lower()
    if key not in SECTORS:
        known = ', '.join(sorted(SECTORS))
        raise KeyError(
            f'No calibrated grid for sector {sector!r}. Built-in: {known}. '
            'Add a "grid" object (width, height, radPerPx, anchor lat/lon/column/row) '
            'measured on that sector JPEG. See docs/SATELLITE.md.'
        )
    return SECTORS[key]


def _angles(grid, lon0):
    anchor = grid['anchor']
    x_a, y_a = latlon_to_xy(anchor['latitude'], anchor['longitude'], lon0)
    step = grid['rad_per_px']
    # x = x_at_col0 + column * step, with the anchor column on the anchor angle.
    x0 = x_a - anchor['column'] * step
    y0 = y_a + anchor['row'] * step
    return x0, y0, step


def latlon_to_pixel(lat, lon, grid, lon0):
    x0, y0, step = _angles(grid, lon0)
    x, y = latlon_to_xy(lat, lon, lon0)
    col = (x - x0) / step
    row = (y0 - y) / step
    return col, row


def pixel_to_latlon(col, row, grid, lon0):
    x0, y0, step = _angles(grid, lon0)
    return xy_to_latlon(x0 + col * step, y0 - row * step, lon0)


def _haversine_km(lat1, lon1, lat2, lon2):
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dlat = math.radians(lat2 - lat1)
    dlon = math.radians(lon2 - lon1)
    h = math.sin(dlat / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dlon / 2) ** 2
    return 2 * r * math.asin(min(1.0, math.sqrt(h)))


def km_per_pixel(lat, lon, grid, lon0):
    """Ground kilometers per pixel at (lat, lon), horizontal then vertical."""
    col, row = latlon_to_pixel(lat, lon, grid, lon0)
    east = pixel_to_latlon(col + 1, row, grid, lon0)
    west = pixel_to_latlon(col - 1, row, grid, lon0)
    north = pixel_to_latlon(col, row - 1, grid, lon0)
    south = pixel_to_latlon(col, row + 1, grid, lon0)
    if not all((east, west, north, south)):
        raise ValueError(f'{lat}, {lon} is off the GOES disk')
    kx = _haversine_km(west[0], west[1], east[0], east[1]) / 2
    ky = _haversine_km(north[0], north[1], south[0], south[1]) / 2
    return kx, ky


def crop_pixels(config, grid=None, lon0=None):
    """Pixel crop (left, top, right, bottom) on the sector JPEG.

    ``center`` + ``widthKm`` / ``heightKm`` is the ground size at the center
    of the view. ``bbox`` (north/south/east/west) is the other accepted shape.
    """
    sector = config.get('sector', 'ssa')
    grid = grid or resolve_grid(sector, config)
    lon0 = satellite_longitude(config.get('satellite', 'GOES19'), config.get('longitude')) if lon0 is None else lon0
    if config.get('bbox'):
        box = config['bbox']
        north, south = float(box['north']), float(box['south'])
        west, east = float(box['west']), float(box['east'])
        clon, clat = (west + east) / 2, (south + north) / 2
        col_w, row_c = latlon_to_pixel(clat, west, grid, lon0)
        col_e, _ = latlon_to_pixel(clat, east, grid, lon0)
        _, row_n = latlon_to_pixel(north, clon, grid, lon0)
        _, row_s = latlon_to_pixel(south, clon, grid, lon0)
        left, right = sorted((col_w, col_e))
        top, bottom = sorted((row_n, row_s))
        return (left, top, right, bottom), grid, lon0

    center = config['center']
    lat, lon = float(center['latitude']), float(center['longitude'])
    width_km = float(config['widthKm'])
    height_km = float(config['heightKm'])
    col, row = latlon_to_pixel(lat, lon, grid, lon0)
    kx, ky = km_per_pixel(lat, lon, grid, lon0)
    half_w = (width_km / 2) / kx
    half_h = (height_km / 2) / ky
    return (col - half_w, row - half_h, col + half_w, row + half_h), grid, lon0


def city_pixel(config, crop, grid, lon0, out_w, out_h):
    city = config.get('city') or {}
    lat = city.get('latitude', city.get('lat'))
    lon = city.get('longitude', city.get('lon'))
    if lat is None or lon is None:
        return out_w / 2, out_h / 2
    col, row = latlon_to_pixel(float(lat), float(lon), grid, lon0)
    left, top, right, bottom = crop
    x = (col - left) / (right - left) * out_w
    y = (row - top) / (bottom - top) * out_h
    return x, y


def integer_crop(crop):
    left, top, right, bottom = crop
    return tuple(int(round(v)) for v in (left, top, right, bottom))


if __name__ == '__main__':
    # Default Buenos Aires window must reproduce the historical pixel crop.
    sample = {
        'satellite': 'GOES19',
        'sector': 'ssa',
        'center': {'latitude': -34.47540520, 'longitude': -57.37285990},
        'widthKm': 1616.89995,
        'heightKm': 868.00623,
        'city': {'name': 'Buenos Aires', 'latitude': -34.6037, 'longitude': -58.3816},
    }
    crop, grid, lon0 = crop_pixels(sample)
    got = integer_crop(crop)
    delta = [abs(a - b) for a, b in zip(got, BA_CROP)]
    print('crop', got, 'expected', BA_CROP, 'delta', delta)
    x, y = city_pixel(sample, crop, grid, lon0, 854, 367)
    print('city marker', round(x, 2), round(y, 2))
    if max(delta) > 2:
        raise SystemExit('Buenos Aires crop drifted by more than 2 px')
