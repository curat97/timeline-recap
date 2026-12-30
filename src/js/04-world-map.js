// 04 - Borders and cities (from the page itself): finding the country and the nearest city of a point.
// Borders are "arcs" shared by neighbouring countries (TopoJSON); a country is a list of rings of arcs.

const worldMap = JSON.parse($('topo').textContent);
const cities = JSON.parse($('cities').textContent);

$('topo').remove();
$('cities').remove();

const arcsLonLat = worldMap.a.map(a => {
  const o = new Float64Array(a.length);
  let x = 0, y = 0;
  for (let i = 0; i < a.length; i += 2) {
    x += a[i];
    y += a[i + 1];
    o[i] = x * worldMap.s[0] + worldMap.t[0];
    o[i + 1] = y * worldMap.s[1] + worldMap.t[1];
    if (i) {
      while (o[i] - o[i - 2] > 180) {
        o[i] -= 360;
      }
      while (o[i] - o[i - 2] < -180) {
        o[i] += 360;
      }
    }
  }
  return o;
});

const arcsMercator = arcsLonLat.map(g => {
  const o = new Float64Array(g.length);
  for (let i = 0; i < g.length; i += 2) {
    o[i] = mercatorX(g[i]);
    o[i + 1] = mercatorY(g[i + 1]);
  }
  return o;
});

// Drops points of a line that are closer than tol to it (Douglas-Peucker).
function simplify(p, tol) {
  const n = p.length / 2;
  if (n < 3) return p;
  const keep = new Uint8Array(n);
  const st = [[0, n - 1]];
  keep[0] = keep[n - 1] = 1;
  while (st.length) {
    const [a, b] = st.pop();
    let best = 0;
    let bi = -1;
    const ax = p[2 * a];
    const ay = p[2 * a + 1];
    const dx = p[2 * b] - ax;
    const dy = p[2 * b + 1] - ay;
    const L = dx * dx + dy * dy;
    for (let i = a + 1; i < b; i++) {
      const ex = p[2 * i] - ax;
      const ey = p[2 * i + 1] - ay;
      let t = L ? (ex * dx + ey * dy) / L : 0;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const d = (ex - t * dx) ** 2 + (ey - t * dy) ** 2;
      if (d > best) {
        best = d;
        bi = i;
      }
    }
    if (best > tol * tol) {
      keep[bi] = 1;
      st.push([a, bi], [bi, b]);
    }
  }
  const o = [];
  for (let i = 0; i < n; i++) {
    if (keep[i]) {
      o.push(p[2 * i], p[2 * i + 1]);
    }
  }
  return Float64Array.from(o);
}

// The same borders with more and more detail, for each zoom range.
const outlineLevels = [
  arcsMercator.map(p => simplify(p, 1 / 3500)),
  arcsMercator.map(p => simplify(p, 1 / 9000)),
  arcsMercator.map(p => simplify(p, 1 / 90000)),
  arcsMercator
];

// walks a ring of arcs, shifting arcs so it never jumps across the date line
function walk(ring, ar, f) {
  let px = null, py = 0, o = 0, sx0 = 0;
  for (const r of ring) {
    const p = ar[r < 0 ? ~r : r];
    const n = p.length;
    for (let j = 0; j < n; j += 2) {
      const i = r < 0 ? n - 2 - j : j;
      if (!j) {
        o = 0;
        if (px !== null) {
          o = Math.round(px - p[i]);
        } else {
          sx0 = p[i];
        }
        if (px !== null) continue;
      }
      px = p[i] + o;
      py = p[i + 1];
      f(px, py);
    }
  }
  if (Math.abs(px - sx0) > .5) {
    f(px, 1.2);
    f(sx0, 1.2);
  }
}

const countryShapes = [];

for (const [name, ps] of worldMap.c) {
  for (const rings of ps) {
    let x0 = 9;
    let y0 = 9;
    let x1 = -9;
    let y1 = -9;
    walk(rings[0], arcsMercator, (x, y) => {
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    });
    countryShapes.push({ name, rings, x0, y0, x1, y1 });
  }
}

const cityPoints = cities.map(c => [mercatorX(c[2]), mercatorY(c[1])]);

// Is the point inside the country shape?
function inPoly(P, x, y) {
  let c = false;
  for (const ring of P.rings) {
    let f = true, ax, ay, bx, by;
    const e = (ax, ay, bx, by) => {
      if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) {
        c = !c;
      }
    };
    walk(ring, arcsMercator, (X, Y) => {
      if (f) {
        bx = X;
        by = Y;
        f = false;
      } else {
        e(ax, ay, X, Y);
      }
      ax = X;
      ay = Y;
    });
    e(ax, ay, bx, by);
  }
  return c;
}

// Name of the country at a point; looks slightly around it when the point falls in the sea.
function countryAt(lat, lon) {
  for (const r of [0, .02, .06, .15]) {
    for (let k = 0; k < (r ? 8 : 1); k++) {
      const x = mercatorX(lon + r * Math.cos(k * Math.PI / 4));
      const y = mercatorY(lat + r * Math.sin(k * Math.PI / 4));
      for (const P of countryShapes) {
        for (const q of [x, x - 1, x + 1]) {
          if (q >= P.x0 && q <= P.x1 && y >= P.y0 && y <= P.y1 && inPoly(P, q, y)) return P.name;
        }
      }
    }
  }
  return null;
}

// Nearest city and its distance.
function nearCity(lat, lon) {
  let b = 1e9, bi = 0;
  const c = Math.cos(lat * RADIANS);
  for (let i = 0; i < cities.length; i++) {
    let dx = Math.abs(cities[i][2] - lon);
    if (dx > 180) {
      dx = 360 - dx;
    }
    const d = (cities[i][1] - lat) ** 2 + (dx * c) ** 2;
    if (d < b) {
      b = d;
      bi = i;
    }
  }
  return { i: bi, km: distanceKm(lat, lon, cities[bi][1], cities[bi][2]) };
}
