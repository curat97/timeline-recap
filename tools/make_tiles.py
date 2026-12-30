"""Cuts the satellite pictures into the small WebP tiles stored in data/.

Only needed to change the pictures themselves (area, detail, colours, compression).
Needs Pillow:  pip install pillow

    python tools/make_tiles.py world    -> data/satellite-world.html
    python tools/make_tiles.py italy    -> data/satellite-italy-100m.html

The original pictures are not in the repository. Put them in originals/ first.
All of them are JPEG, in web Mercator (EPSG:3857).

originals/world.jpg, europe.jpg, italy.jpg: NASA Blue Marble, from the GIBS service, with the
bounding boxes and sizes written in PICTURES below:
    https://gibs.earthdata.nasa.gov/wms/epsg3857/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap
    &VERSION=1.3.0&LAYERS=BlueMarble_NextGeneration&STYLES=&FORMAT=image/jpeg&CRS=EPSG:3857
    &BBOX={x0},{y0},{x1},{y1}&WIDTH={width}&HEIGHT={height}

originals/italy-100m/{column}_{row}.jpg: Sentinel-2 cloudless 2016 by EOX, 6 columns by 7 rows
of 2048 x 2048 pixels, starting from the top left corner ITALY_LEFT, ITALY_TOP:
    https://tiles.maps.eox.at/wms?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap
    &LAYERS=s2cloudless_3857&STYLES=&SRS=EPSG:3857&FORMAT=image/jpeg&WIDTH=2048&HEIGHT=2048
    &BBOX={x0},{y0},{x1},{y1}
Check the licence of the year you choose: 2016 is CC BY 4.0, later years are not.
"""
import base64
import io
import os
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from PIL import Image, ImageChops

ROOT = Path(__file__).resolve().parent.parent
ORIGINALS = ROOT / 'originals'
HALF_WORLD = 20037508.342789244  # metres from the centre of the map to its edge

# file: (left, bottom, right, top) in metres, then width and height in pixels
PICTURES = {
    'world': ((-20037508.34, -20037471.21, 20037508.34, 20037471.21), (3600, 3600)),
    'europe': ((-1335833.89, 3895303.96, 4007501.67, 8859142.80), (4000, 3716)),
    'italy': ((667916.94, 4204725.05, 2115070.33, 6024072.12), (2150, 2703)),
}

# file, level (see src/js/11-satellite.js), quality, width to shrink to (0 = as it is), tile size
WORLD_LEVELS = [
    ('world', 0, 84, 1500, 1500),
    ('world', 1, 80, 0, 600),
    ('europe', 2, 84, 1334, 1334),
    ('europe', 3, 80, 0, 800),
    ('italy', 4, 85, 0, 720),
]

ITALY_LEFT, ITALY_TOP = 667916.94, 6024072.12
ITALY_METRES_PER_PIXEL = 134  # on the map; about 100 m on the ground in Italy
ITALY_COLUMNS, ITALY_ROWS = 6, 7
ITALY_LAST_TILE_COLUMN = 22
ITALY_TILE = 512
NO_DATA = (24, 44, 77)  # flat blue used by EOX for the open sea
DEEP_SEA = (10, 24, 48)


def map_x(metres):
    return (metres / HALF_WORLD + 1) / 2


def map_y(metres):
    return (1 - metres / HALF_WORLD) / 2


def brighten(picture, exponent):
    """Exponents below 1 make dark areas lighter."""
    curve = [round(255 * (value / 255) ** exponent) for value in range(256)]
    return picture.point(curve * 3)


def tile_element(picture, level, quality, box):
    """The tile as a <script> element that the browser ignores and the page can read."""
    buffer = io.BytesIO()
    picture.save(buffer, 'WEBP', quality=quality, method=4)
    content = base64.b64encode(buffer.getvalue()).decode()
    position = ','.join('%.9f' % value for value in box)
    size = f'{picture.width},{picture.height}'
    return f'<script type="text/plain" data-tile="{level},{size},{position}">{content}</script>'


def world_tiles(pool):
    jobs = []
    for name, level, quality, shrink_to, step in WORLD_LEVELS:
        picture = brighten(Image.open(ORIGINALS / f'{name}.jpg').convert('RGB'), .68)
        (x0, y0, x1, y1), _ = PICTURES[name]
        left, top, right, bottom = map_x(x0), map_y(y1), map_x(x1), map_y(y0)
        if shrink_to:
            height = round(shrink_to * picture.height / picture.width)
            picture = picture.resize((shrink_to, height), Image.LANCZOS)
        width, height = picture.size
        for y in range(0, height, step):
            for x in range(0, width, step):
                x_end, y_end = min(width, x + step), min(height, y + step)
                box = (
                    left + (right - left) * x / width,
                    top + (bottom - top) * y / height,
                    left + (right - left) * x_end / width,
                    top + (bottom - top) * y_end / height,
                )
                jobs.append((picture.crop((x, y, x_end, y_end)), level, quality, box))
    return list(pool.map(lambda job: tile_element(*job), jobs))


def italy_picture(position):
    """Tiles of one of the 2048 x 2048 pictures."""
    column, row = position
    picture = Image.open(ORIGINALS / 'italy-100m' / f'{column}_{row}.jpg').convert('RGB')

    # replace the flat blue of the open sea, which would stand out against real water
    red, green, blue = ImageChops.difference(
        picture, Image.new('RGB', picture.size, NO_DATA)).split()
    difference = ImageChops.lighter(ImageChops.lighter(red, green), blue)
    picture.paste(DEEP_SEA, mask=difference.point(lambda value: 255 if value <= 5 else 0))
    picture = brighten(picture, .82)

    tiles = []
    per_side = 2048 // ITALY_TILE
    metres = ITALY_TILE * ITALY_METRES_PER_PIXEL
    for v in range(per_side):
        for u in range(per_side):
            x, y = column * per_side + u, row * per_side + v
            if x >= ITALY_LAST_TILE_COLUMN:
                continue
            crop = picture.crop((u * ITALY_TILE, v * ITALY_TILE,
                                 (u + 1) * ITALY_TILE, (v + 1) * ITALY_TILE))
            box = (map_x(ITALY_LEFT + x * metres), map_y(ITALY_TOP - y * metres),
                   map_x(ITALY_LEFT + (x + 1) * metres), map_y(ITALY_TOP - (y + 1) * metres))
            tiles.append(tile_element(crop, 5, 82, box))
    return ''.join(tiles)


def italy_tiles(pool):
    positions = [(column, row) for row in range(ITALY_ROWS) for column in range(ITALY_COLUMNS)]
    return list(pool.map(italy_picture, positions))


def main():
    jobs = {
        'world': (world_tiles, 'satellite-world.html'),
        'italy': (italy_tiles, 'satellite-italy-100m.html'),
    }
    if len(sys.argv) != 2 or sys.argv[1] not in jobs:
        raise SystemExit(__doc__)
    make, name = jobs[sys.argv[1]]
    with ThreadPoolExecutor(max(2, (os.cpu_count() or 4) - 2)) as pool:
        content = ''.join(make(pool))
    (ROOT / 'data' / name).write_text(content, encoding='ascii')
    print(f'data/{name}: {len(content) / 1e6:.1f} MB')


if __name__ == '__main__':
    main()
