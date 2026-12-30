"""Joins the files in src/ and data/ into a single web page.

    python build.py           light version  -> docs/index.html
    python build.py --full    full version, with Italy at 100 m -> dist/timeline-recap-full.html

Needs only Python 3.8 or later, nothing to install.
"""
import argparse
import base64
import csv
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SRC = ROOT / 'src'
DATA = ROOT / 'data'

# Required by the licence of the 100 m pictures: don't remove it from the full version.
ITALY_CREDIT = (
    '<p class="sub">Italia 100 m: Sentinel-2 cloudless 2016 (https://cloudless.eox.at) '
    'by EOX IT Services GmbH, contains modified Copernicus Sentinel data 2016, CC BY 4.0 '
    '(https://creativecommons.org/licenses/by/4.0/). Colours adjusted.</p>'
)


def read(path):
    return path.read_text(encoding='utf-8')


def read_csv(name):
    """Rows of a data file separated by semicolons, without the heading."""
    with open(DATA / name, encoding='utf-8', newline='') as file:
        return list(csv.reader(file, delimiter=';'))[1:]


def to_json(value):
    """Compact JSON that is safe inside a <script> element."""
    return json.dumps(value, separators=(',', ':'), ensure_ascii=False).replace('<', '\\u003c')


def load_cities():
    """Cities from Natural Earth, capitals and large cities first."""
    features = json.loads(read(DATA / 'cities.geojson'))['features']
    cities = [feature['properties'] for feature in features]
    cities.sort(key=lambda c: -(c['adm0cap'] or 0) * 3e6 - (c['pop_max'] or 0))
    for city in cities:
        city['name'] = ' '.join(city['name'].split())
    return cities


def world_map(cities):
    """Borders: s = scale, t = translate, a = arcs, c = countries, i = two-letter codes."""
    source = json.loads(read(DATA / 'countries.json'))
    countries = []
    for item in source['objects']['countries']['geometries']:
        if item.get('arcs'):
            shapes = [item['arcs']] if item['type'] == 'Polygon' else item['arcs']
            countries.append([item['properties']['name'], shapes])

    codes = dict(read_csv('country-codes.csv'))
    for city in cities:
        if city['iso_a2'] and city['iso_a2'] != '-99':
            codes.setdefault(city['adm0name'], city['iso_a2'])

    return {
        's': source['transform']['scale'],
        't': source['transform']['translate'],
        'a': [[number for point in arc for number in point] for arc in source['arcs']],
        'c': countries,
        'i': {name: codes[name] for name, _ in countries if name in codes},
    }


def city_list(cities):
    """[name, latitude, longitude] and, where it differs, the Italian name."""
    italian = {(code, name): translated for code, name, translated in read_csv('city-names-it.csv')}
    result = []
    for city in cities:
        row = [city['name'], round(city['latitude'], 3), round(city['longitude'], 3)]
        translated = italian.get((city['iso_a2'], city['name']))
        result.append(row + [translated] if translated else row)
    return result


def build(full):
    script = '\n'.join(read(path) for path in sorted((SRC / 'js').glob('*.js')))
    cities = load_cities()
    satellite = read(DATA / 'satellite-world.html')
    if full:
        satellite += read(DATA / 'satellite-italy-100m.html')

    page = read(SRC / 'page.html')
    # The page only runs the script with this fingerprint, and may not connect to anything.
    fingerprint = base64.b64encode(hashlib.sha256(script.encode('utf-8')).digest()).decode()
    for name, value in (
        ('FINGERPRINT', fingerprint),
        ('STYLE', '\n' + read(SRC / 'style.css')),
        ('CREDIT', ITALY_CREDIT if full else ''),
        ('WORLD_MAP', to_json(world_map(cities))),
        ('CITIES', to_json(city_list(cities))),
        ('SATELLITE', satellite),
        ('SCRIPT', script),
    ):
        placeholder = '%%' + name + '%%'
        if page.count(placeholder) != 1:
            raise SystemExit(f'src/page.html must contain {placeholder} exactly once')
        page = page.replace(placeholder, value)
    return page


def main():
    parser = argparse.ArgumentParser(description='Builds the web page.')
    parser.add_argument('--full', action='store_true', help='include Italy at 100 m (about 25 MB)')
    full = parser.parse_args().full

    target = ROOT / ('dist/timeline-recap-full.html' if full else 'docs/index.html')
    target.parent.mkdir(exist_ok=True)
    with open(target, 'w', encoding='utf-8', newline='\n') as file:
        file.write(build(full))
    print(f'{target.relative_to(ROOT)}: {target.stat().st_size / 1e6:.1f} MB')


if __name__ == '__main__':
    main()
