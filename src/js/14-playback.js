// 14 - Playback and "Follow". Long journeys get more screen time, days in one area go by quickly.

let playFrame = 0, follow = false, followZoom = 3e5;

// Stops playback.
function stop() {
  const was = playFrame;
  cancelAnimationFrame(playFrame);
  playFrame = 0;
  if (was) {
    freeLayer();
    draw();
  }
  $('pbtn').textContent = $t('Play');
}

const periodEnd = () => Math.min(totals.b, data.last);

// where you were at local time T: along the journey, at the place, or at the last known point
function positionAt(T) {
  const k = data.track;
  let a = 0;
  let b = k.length;
  while (a < b) {
    const m = (a + b) >> 1;
    if (k[m].start <= T) {
      a = m + 1;
    } else {
      b = m;
    }
  }
  const i = k[a - 1] || k[0];
  const next = k[a]?.start ?? Infinity;
  if (!i) return null;
  if (i.P) return { x: i.P.x, y: i.P.y, until: Math.max(T, Math.min(next, i.end > T ? i.end : next)) };
  const p = i.xy;
  const n = p.length;
  const f = i.end > i.start ? Math.max(0, Math.min(1, (T - i.start) / (i.end - i.start))) : 1;
  if (f >= 1) return { x: p[n - 2], y: p[n - 1], until: next };
  const d = [];
  let sum = 0;
  for (let j = 2; j < n; j += 2) {
    const dx = p[j] - p[j - 2];
    const q = Math.abs(dx) > .5 ? 0 : Math.hypot(dx, p[j + 1] - p[j - 1]);
    d.push(q);
    sum += q;
  }
  let g = f * sum;
  for (let j = 0; j < d.length; j++) {
    if (g <= d[j] && d[j] > 0) {
      const u = g / d[j];
      return {
        x: p[2 * j] + (p[2 * j + 2] - p[2 * j]) * u,
        y: p[2 * j + 1] + (p[2 * j + 3] - p[2 * j + 1]) * u,
        leg: i
      };
    }
    g -= d[j];
  }
  return { x: p[n - 2], y: p[n - 1], leg: i };
}

// playback pace: each journey gets screen time by how far it goes, while staying in one area goes
// by quickly
const LOCAL = 15;
const legSpanKm = L => {
  const w = L.x1 - L.x0;
  const dx = w > .5 ? 1 - w : w;
  return 40075 * Math.hypot(dx, L.y1 - L.y0) / Math.cosh(Math.PI * (1 - L.y0 - L.y1));
};

// Splits the period into steps and gives each one its seconds on screen.
function schedule() {
  const E = periodEnd();
  const q = [];
  let c = totals.a;
  const add = (a, b, L) => {
    const d = L ? legSpanKm(L) : 0;
    const far = d > LOCAL;
    q.push(
      { a, b, L, far, s: far ? .1 + .9 * Math.log10(1 + d / 15) ** 1.6 : (L ? .05 : 0) + (b - a) / DAY * .04 }
    );
  };
  for (const i of data.track) {
    if (i.end <= c) continue;
    if (i.start >= E) break;
    const a = Math.max(c, i.start);
    const b = Math.min(E, i.end);
    if (a > c) {
      add(c, a, null);
    }
    if (b > a) {
      add(a, b, i.P ? null : i);
    }
    c = Math.max(c, b);
  }
  if (c < E) {
    add(c, E, null);
  }
  // a year stays watchable, a single day isn't over in a blink
  const sum = f => q.reduce((n, i) => n + (i.far === f ? i.s : 0), 0);
  const ny = Math.max(1, (period.d1 - period.d0 + 1) / 366) ** .25;
  const nl = Math.min(1, 60 * ny / (sum(false) || 1));
  const nf = Math.min(1, 150 * ny / (sum(true) || 1));
  for (const i of q) {
    i.s *= i.far ? nf : nl;
  }
  const up = Math.max(1, 10 / (sum(true) + sum(false) || 1));
  let t = 0;
  for (const i of q) {
    i.s *= up;
    i.t = t;
    t += i.s;
  }
  q.total = t;
  return q;
}

const zoomToFit = L => Math.max(
  mapWidth * .8,
  .9 * Math.min(mapWidth / Math.max(1e-9, L.x1 - L.x0), mapHeight / Math.max(1e-9, L.y1 - L.y0))
);

// the view opens up just before a long journey and closes in again after it
function followPosition(dt, k0) {
  const p = positionAt(Math.min(scrubTime(), periodEnd()));
  if (!p) return;
  const k = k0 ?? (p.leg ? Math.min(followZoom, zoomToFit(p.leg)) : followZoom);
  const far = p.leg && legSpanKm(p.leg) > LOCAL;
  const e = dt == null ? 1 : 1 - Math.exp(-dt * (far ? 8 : 2.5));
  const z = dt == null ? 1 : 1 - Math.exp(-dt * (k < view.k ? 4.5 : 2));
  view.k *= (k / view.k) ** z;
  view.x += (p.x - view.x) * e;
  view.y += (p.y - view.y) * e;
  const mx_ = .35 * mapWidth / view.k;
  const my_ = .35 * mapHeight / view.k;
  view.x = Math.max(p.x - mx_, Math.min(p.x + mx_, view.x));
  view.y = Math.max(p.y - my_, Math.min(p.y + my_, view.y));
}

// Turns "Follow" on or off.
function setFollow(on) {
  follow = on;
  $('follow').setAttribute('aria-pressed', on);
  if (on && data) {
    followZoom = 3e5;
    followPosition();
    draw();
  }
}

$('follow').onclick = () => setFollow(!follow);

$('pbtn').onclick = () => {
  if (playFrame) return stop();
  const s = $('scrub');
  if (+s.value >= 1000) {
    s.value = 0;
  }
  const q = schedule();
  const E = periodEnd();
  if (!q.length) return;
  $('pbtn').textContent = $t('Pause');
  const T0 = totals.a + (E - totals.a) * s.value / 1000;
  let i = q.findIndex(x => x.b > T0);
  if (i < 0) {
    i = 0;
  }
  let u = q[i].t + q[i].s * Math.max(0, (T0 - q[i].a) / (q[i].b - q[i].a));
  let last = performance.now();
  const step = t => {
    const dt = Math.min(.1, Math.max(0, t - last) / 1000);
    last = t;
    const sp = +$('speed').value;
    u += dt * sp;
    while (i < q.length - 1 && q[i].t + q[i].s <= u) {
      i++;
    }
    if (u >= q.total) {
      s.value = 1000;
      if (follow) {
        followPosition(dt, followZoom);
        drawBase();
      }
      drawOver();
      return stop();
    }
    const x = q[i];
    const T = x.a + (x.b - x.a) * Math.min(1, (u - x.t) / x.s);
    s.value = Math.min(999.999, (T - totals.a) / (E - totals.a) * 1000);
    if (follow) {
      let k = followZoom;
      for (let j = i; j < q.length && q[j].t < u + .9 * sp; j++) {
        if (q[j].far) {
          k = Math.min(k, zoomToFit(q[j].L));
        }
      }
      followPosition(dt * Math.max(1, sp), k);
      drawBase();
    }
    drawOver();
    playFrame = requestAnimationFrame(step);
  };
  playFrame = requestAnimationFrame(step);
};

$('scrub').step = 'any';

$('scrub').oninput = () => {
  if (playFrame) {
    stop();
  }
  if (follow) {
    followPosition();
    draw();
  } else {
    drawOver();
  }
};
