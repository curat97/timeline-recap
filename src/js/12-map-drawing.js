// 12 - Drawing the map. Two canvases lie on top of each other:
//   #base  sea, land, satellite, borders, city names
//   #over  journeys, places and the current position

let cssCache = {};

// Colours come from the CSS variables in src/style.css.
const cssColor = n => cssCache[n] ??= getComputedStyle(mapBox).getPropertyValue(n).trim();

// Adapts the canvases to the size of the map box.
function size() {
  const w0 = mapWidth;
  mapWidth = mapBox.clientWidth;
  if (w0 && mapWidth && performance.now() < fsUntil) {
    view.k *= mapWidth / w0;
  }
  mapHeight = mapBox.clientHeight;
  const r = devicePixelRatio || 1;
  for (const c of [baseCtx, overCtx]) {
    c.canvas.width = mapWidth * r;
    c.canvas.height = mapHeight * r;
    c.setTransform(r, 0, 0, r, 0, 0);
  }
  draw();
}

// Map position to pixels in the box.
const screenX = x => (x - view.x) * view.k + mapWidth / 2;
const screenY = y => (y - view.y) * view.k + mapHeight / 2;

// Asks for a redraw at the next frame.
function draw() {
  if (drawQueued) return;
  drawQueued = requestAnimationFrame(() => {
    drawQueued = 0;
    drawBase();
    drawOver();
  });
}

let landHold = null, landPath = null;

// Shape of a country, prepared once per level of detail.
function outline(P, ar) {
  const m = P.paths ??= new Map();
  let p = m.get(ar);
  if (!p) {
    p = new Path2D();
    for (const ring of P.rings) {
      let f = true;
      walk(ring, ar, (x, y) => {
        if (f) {
          p.moveTo(x, y);
          f = false;
        } else {
          p.lineTo(x, y);
        }
      });
      p.closePath();
    }
    m.set(ar, p);
  }
  return p;
}

// Everything on the lower canvas.
function paintBase(c) {
  const ar = outlineLevels[view.k < 2600 ? 0 : view.k < 6000 ? 1 : view.k < 60000 ? 2 : 3];
  const vx0 = view.x - mapWidth / 2 / view.k;
  const vx1 = view.x + mapWidth / 2 / view.k;
  const vy0 = view.y - mapHeight / 2 / view.k;
  const vy1 = view.y + mapHeight / 2 / view.k;
  const sat = satOn && tiles;
  c.fillStyle = sat ? '#0a1030' : cssColor('--sea');
  c.fillRect(0, 0, mapWidth, mapHeight);
  if (sat) {
    drawTiles(c, vx0, vx1, vy0, vy1);
  }
  c.fillStyle = cssColor('--land');
  c.strokeStyle = cssColor('--border');
  c.lineWidth = .8;
  // outlines are prepared once and then only moved and scaled; at extreme zoom they are worked out
  // afresh, for precision
  if (view.k < 2e6) {
    const h = landHold;
    if (
      !h
        || h.ar !== ar
        || vx0 < h.x0
        || vx1 > h.x1
        || vy0 < h.y0
        || vy1 > h.y1
        || view.k > h.k * 2
        || view.k < h.k / 1.5
    ) {
      // taken with a margin, so that it seldom has to be put together again
      const mx_ = (vx1 - vx0) * .7;
      const my_ = (vy1 - vy0) * .7;
      const x0 = vx0 - mx_;
      const x1 = vx1 + mx_;
      const y0 = vy0 - my_;
      const y1 = vy1 + my_;
      landHold = { ar, k: view.k, x0, x1, y0, y1 };
      landPath = new Path2D();
      for (const P of countryShapes) {
        for (const q of [0, -1, 1]) {
          if (P.x1 + q >= x0 && P.x0 + q <= x1 && P.y1 >= y0 && P.y0 <= y1 && (P.x1 - P.x0) * view.k >= .8) {
            landPath.addPath(outline(P, ar), q ? { e: q } : undefined);
          }
        }
      }
    }
    // scaled first and stroked after: letting the canvas do the scaling makes some frames ten times
    // slower
    const p = new Path2D();
    p.addPath(
      landPath,
      { a: view.k, d: view.k, e: mapWidth / 2 - view.x * view.k, f: mapHeight / 2 - view.y * view.k }
    );
    if (!sat) {
      c.fill(p, 'evenodd');
    }
    c.stroke(p);
  } else {
    c.beginPath();
    for (const P of countryShapes) {
      for (const q of [0, -1, 1]) {
        if (P.x1 + q < vx0 || P.x0 + q > vx1 || P.y1 < vy0 || P.y0 > vy1 || (P.x1 - P.x0) * view.k < 1.6) {
          continue;
        }
        for (const ring of P.rings) {
          let f = true;
          walk(ring, ar, (x, y) => {
            const X = screenX(x + q);
            const Y = screenY(y);
            if (f) {
              c.moveTo(X, Y);
              f = false;
            } else {
              c.lineTo(X, Y);
            }
          });
          c.closePath();
        }
      }
    }
    if (!sat) {
      c.fill('evenodd');
    }
    c.stroke();
  }
  c.font = '12px system-ui,"Segoe UI",sans-serif';
  c.textBaseline = 'middle';
  const boxes = [];
  const lim = view.k < 2500 ? 26 : 60;
  const ink = cssColor('--lab');
  const land = cssColor('--halo');
  for (let i = 0; i < cities.length && boxes.length < lim; i++) {
    const [x, y] = cityPoints[i];
    if (x < vx0 || x > vx1 || y < vy0 || y > vy1) continue;
    const X = screenX(x);
    const Y = screenY(y);
    const w = c.measureText(cityName(i)).width;
    const b = [X - 4, Y - 10, X + w + 12, Y + 10];
    if (
      b[2] > mapWidth
        || boxes.some(o => b[0] < o[2] + 8 && b[2] + 8 > o[0] && b[1] < o[3] + 4 && b[3] + 4 > o[1])
    ) {
      continue;
    }
    boxes.push(b);
    c.fillStyle = ink;
    c.beginPath();
    c.arc(X, Y, 2, 0, 7);
    c.fill();
    c.lineWidth = 3;
    c.strokeStyle = land;
    c.strokeText(cityName(i), X + 7, Y);
    c.fillText(cityName(i), X + 7, Y);
  }
}

// Moment chosen with the slider; Infinity when it is at the end.
const scrubTime = () => {
  const v = +$('scrub').value;
  return v >= 1000 ? Infinity : totals.a + (Math.min(totals.b, data.last) - totals.a) * v / 1000;
};

let dots = [];

// one journey, or many in one go when there are thousands
function paintLegs(c, list, fresh) {
  const col = [0, 1, 2, 3].map(i => cssColor('--c' + i));
  const many = totals.legs.length > 1500 && !fresh;
  c.lineJoin = many ? 'bevel' : 'round';
  c.lineCap = many ? 'butt' : 'round';
  c.globalAlpha = fresh ? 1 : totals.legs.length < 60 ? .85 : .5;
  c.lineWidth = fresh ? 3.5 : 2;
  let open = 0;
  const flush = () => {
    if (open) {
      c.stroke();
      open = 0;
    }
  };
  for (const g of [2, 3, 0, 1]) {
    c.strokeStyle = col[g];
    for (const L of list) {
      if (
        L.group !== g
          || screenX(L.x1) < 0
          || screenX(L.x0) > mapWidth
          || screenY(L.y1) < 0
          || screenY(L.y0) > mapHeight
          || (many && (L.x1 - L.x0) * view.k < 1.5 && (L.y1 - L.y0) * view.k < 1.5)
      ) {
        continue;
      }
      if (!open) {
        c.beginPath();
        open = 1;
      }
      const p = L.xy;
      let px = 1e9, py = 1e9;
      for (let i = 0; i < p.length; i += 2) {
        const X = screenX(p[i]);
        const Y = screenY(p[i + 1]);
        if (i && Math.abs(p[i] - p[i - 2]) < .5) {
          if (i < p.length - 2 && Math.abs(X - px) + Math.abs(Y - py) < 1.5) continue;
          c.lineTo(X, Y);
        } else {
          c.moveTo(X, Y);
        }
        px = X;
        py = Y;
      }
      if (!many || ++open > 40) {
        flush();
      }
    }
    flush();
  }
  c.globalAlpha = 1;
}

// journeys of the period in order of time; n = how many started by T
const order = () => totals.order ??= [
  ...totals.legs,
  ...data.loose.filter(L => L.start >= totals.a && L.start < totals.b)
].sort((a, b) => a.start - b.start);

function countStartedBy(T) {
  const o = order();
  let a = 0;
  let b = o.length;
  while (a < b) {
    const m = (a + b) >> 1;
    if (o[m].start <= T) {
      a = m + 1;
    } else {
      b = m;
    }
  }
  return a;
}

const freshMs = () => Math.min(20 * DAY, (totals.b - totals.a) * .02);

// with the map standing still, thousands of past journeys are kept in a picture of their own and
// only the new ones are added. When the view moves everything is drawn afresh each frame: an even
// pace looks smoother than a lower average with bursts
const layer = { c: null, n: 0, key: '' };

function pastLegs(c, o, nS) {
  const R = dpr();
  const key = [
    view.k,
    view.x,
    view.y,
    mapWidth,
    mapHeight,
    R,
    period.key,
    totals.a,
    totals.b,
    cssColor('--c0')
  ].join();
  if (!layer.c) {
    layer.c = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  }
  const l = layer.c;
  if (layer.key !== key || nS < layer.n || layer.S !== totals) {
    l.canvas.width = c.canvas.width;
    l.canvas.height = c.canvas.height;
    l.setTransform(R, 0, 0, R, 0, 0);
    layer.key = key;
    layer.S = totals;
    layer.n = 0;
  }
  if (nS > layer.n) {
    paintLegs(l, o.slice(layer.n, nS));
    layer.n = nS;
  }
  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.drawImage(l.canvas, 0, 0);
  c.restore();
}

const freeLayer = () => {
  if (layer.c) {
    layer.c.canvas.width = 0;
  }
  layer.c = null;
  layer.key = '';
};

function drawBase() {
  if (mapWidth) {
    paintBase(baseCtx);
  }
}

// time spent per place up to T, continued from the previous frame when time moves forward
let tally = null;

function placesAt(T) {
  if (T === Infinity) return totals.place;
  if (!tally || tally.S !== totals || T < tally.T) {
    tally = { S: totals, T: -Infinity, i: 0, m: new Map(), live: [] };
  }
  const t = tally;
  const vs = data.visits;
  const add = (v, o) => {
    const e = t.m.get(v.P) || { ms: 0, n: 0 };
    e.ms += o;
    t.m.set(v.P, e);
    return e;
  };
  const till = Math.min(totals.b, T);
  for (const q of t.live) {
    const o = Math.max(0, Math.min(q.v.end, till) - Math.max(q.v.start, totals.a));
    add(q.v, o - q.o);
    q.o = o;
  }
  while (t.i < vs.length && vs[t.i].start < till) {
    const v = vs[t.i++];
    if (v.end <= totals.a) continue;
    const o = Math.min(v.end, till) - Math.max(v.start, totals.a);
    add(v, o).n++;
    t.live.push({ v, o });
  }
  t.live = t.live.filter(q => q.v.end > T);
  t.T = T;
  return t.m;
}

// Everything on the upper canvas, up to the moment on the slider.
function drawOver() {
  if (!mapWidth || !totals) return;
  const c = overCtx;
  const T = scrubTime();
  const surf = cssColor('--card');
  const col = [cssColor('--c0')];
  const o = order();
  const nT = T === Infinity ? o.length : countStartedBy(T);
  const nS = T === Infinity ? nT : countStartedBy(T - freshMs());
  c.clearRect(0, 0, mapWidth, mapHeight);
  if (playFrame && !follow && !pointers.size && o.length > 1500) {
    pastLegs(c, o, nS);
  } else {
    paintLegs(c, o.slice(0, nS));
  }
  if (nT > nS) {
    paintLegs(c, o.slice(nS, nT), true);
  }
  dots = [];
  const m = placesAt(T);
  const ink = cssColor('--dot');
  for (const [P, e] of [...m].sort((a, b) => b[1].ms - a[1].ms)) {
    const X = screenX(P.x);
    const Y = screenY(P.y);
    if (X < -20 || X > mapWidth + 20 || Y < -20 || Y > mapHeight + 20) continue;
    const r = Math.min(13, 4 + Math.sqrt(e.ms / 36e5) * .35);
    dots.push({ X, Y, r, P, e });
    c.beginPath();
    c.arc(X, Y, r + 1.5, 0, 7);
    c.fillStyle = surf;
    c.fill();
    c.beginPath();
    c.arc(X, Y, r, 0, 7);
    c.fillStyle = ink;
    c.globalAlpha = .8;
    c.fill();
    c.globalAlpha = 1;
  }
  if (T < Infinity || follow) {
    const p = positionAt(Math.min(T, periodEnd()));
    if (p) {
      const X = screenX(p.x);
      const Y = screenY(p.y);
      c.fillStyle = col[0];
      c.globalAlpha = .25;
      c.beginPath();
      c.arc(X, Y, 17, 0, 7);
      c.fill();
      c.globalAlpha = 1;
      c.fillStyle = surf;
      c.beginPath();
      c.arc(X, Y, 9, 0, 7);
      c.fill();
      c.fillStyle = col[0];
      c.beginPath();
      c.arc(X, Y, 6.5, 0, 7);
      c.fill();
    }
  }
  badge(T < Infinity || follow ? Math.min(T, periodEnd() - 1) : null);
  $('playDate').textContent = shortDate(T === Infinity ? Math.min(totals.b, data.last) - 1 : T);
}
