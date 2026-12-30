// 05 - Reading the Timeline export: turns the JSON into visits, legs, places, days and trips.
// The means of transport comes from Google's file: nothing here guesses it. MODES only names it.

// Google type: [name to show, group]
const MODES = {
  WALKING: ['Walking', 1],
  RUNNING: ['Running', 1],
  ON_FOOT: ['Walking', 1],
  HIKING: ['Hiking', 1],
  CYCLING: ['Cycling', 1],
  IN_PASSENGER_VEHICLE: ['Car', 0],
  IN_VEHICLE: ['Car', 0],
  DRIVING: ['Car', 0],
  IN_TAXI: ['Taxi', 0],
  MOTORCYCLING: ['Motorbike', 0],
  IN_BUS: ['Bus', 0],
  IN_TRAIN: ['Train', 0],
  IN_SUBWAY: ['Metro', 0],
  IN_TRAM: ['Tram', 0],
  IN_FERRY: ['Ferry', 0],
  FLYING: ['Flying', 2],
  UNKNOWN_ACTIVITY_TYPE: ['Unknown', 3],
  UNKNOWN: ['Unknown', 3]
};

const GROUPS = ['Road, rail and ferry', 'On foot or by bike', 'Flying', 'Unknown'];
const normalizeType = s => String(s || 'UNKNOWN').trim().toUpperCase().replace(/[\s-]+/g, '_');

const transportMode = t => {
  t = normalizeType(t);
  return MODES[t]
    || [(s => s[0] + s.slice(1).toLowerCase())(t.replace(/^IN_/, '').replace(/_/g, ' ') || 'Unknown'), 0];
};

// Reads '45.1°, 9.2°' and 'geo:45.1,9.2' alike.
function parsePoint(v) {
  if (v && typeof v === 'object') {
    v = v.latLng || v.LatLng || v.point;
  }
  if (typeof v !== 'string') return null;
  const m = v.match(/-?\d+(?:\.\d+)?(?:e-?\d+)?/gi);
  if (!m || m.length < 2) return null;
  const a = +m[0];
  const b = +m[1];
  return Math.abs(a) <= 90 && Math.abs(b) <= 180 ? [a, b] : null;
}

// Minutes from UTC written at the end of a date, such as +02:00.
const offsetFromText = s => {
  const m = /([+-])(\d\d):?(\d\d)$/.exec(s || '');
  return m ? (m[1] === '-' ? -1 : 1) * (m[2] * 60 + +m[3]) : -new Date(s).getTimezoneOffset();
};

// structure only: key names and types, never values
function describeShape(v, d = 0) {
  if (Array.isArray(v)) return '[' + (v.length ? describeShape(v[0], d + 1) : '') + '] ×' + v.length;
  if (v && typeof v === 'object') {
    return d > 4
      ? '{…}'
      : '{' + Object.keys(v)
          .slice(0, 20)
          .map(k => (/^[A-Za-z]{1,40}$/.test(k) ? k : '?') + ': ' + describeShape(v[k], d + 1))
          .join(', ') + '}';
  }
  return v === null ? 'null' : typeof v;
}

// A problem with the file that has a clear explanation for the reader.
class FileProblem extends Error {}

let data = null, source = null, availableYears = [];

// Years that have something in the file.
function yearsIn(j) {
  const y = new Set();
  for (const s of j.semanticSegments || []) {
    if (s && (s.visit?.topCandidate || s.activity?.start)) {
      const t = Date.parse(s.startTime);
      if (!isNaN(t)) {
        y.add(
          new Date(
            t + (s.startTimeTimezoneUtcOffsetMinutes ?? offsetFromText(s.startTime)) * 6e4
          ).getUTCFullYear()
        );
      }
    }
  }
  return [...y].filter(v => v >= 2000 && v < 2100).sort((a, b) => b - a);
}

// Reads the file again for another year.
function changeYear(y) {
  stop();
  const old = shownYear;
  try {
    setYear(y);
    data = parse(source);
  } catch (e) {
    setYear(typeof old === 'number' ? old : 'all');
    data = parse(source);
  }
  period = allPer();
  totals = computeTotals(period);
  $('scrub').value = 1000;
  placesShown = 10;
  setLang(lang);
  fitMap();
  $('year').focus();
}

// The main step: from the export to everything the page needs.
function parse(j) {
  if (!j || !Array.isArray(j.semanticSegments)) {
    throw new FileProblem(
      $t(
        "This doesn't look like a Timeline export from an Android phone or iPhone. Structure found (no locations or dates):"
      ) + '\n' + describeShape(j)
    );
  }
  const visits = [];
  const legs = [];
  const points = [];
  const seen = new Set();
  const years = {};
  const places = new Map();
  let skipped = 0;
  for (const s of j.semanticSegments) {
    if (!s) continue;
    if (s.timelinePath) {
      const o = s.startTimeTimezoneUtcOffsetMinutes;
      for (const q of s.timelinePath) {
        const t = q.time
          ? Date.parse(q.time)
          : Date.parse(s.startTime) + +q.durationMinutesOffsetFromStartTime * 6e4;
        const p = parsePoint(q.point);
        if (p && !isNaN(t)) {
          points.push({ t, l: t + (o ?? offsetFromText(q.time || s.startTime)) * 6e4, lat: p[0], lon: p[1] });
        }
      }
      continue;
    }
    if (!s.visit && !s.activity) continue;
    const utcStart = Date.parse(s.startTime);
    const utcEnd = Date.parse(s.endTime);
    if (isNaN(utcStart) || isNaN(utcEnd) || utcEnd < utcStart) {
      skipped++;
      continue;
    }
    const start = utcStart + (s.startTimeTimezoneUtcOffsetMinutes ?? offsetFromText(s.startTime)) * 6e4;
    const end = start + utcEnd - utcStart;
    const y = new Date(start).getUTCFullYear();
    years[y] = (years[y] || 0) + 1;
    if (end <= rangeStart || start >= rangeEnd) continue;
    const key = (s.visit ? 'v' : 'a') + (s.visit?.hierarchyLevel || 0) + utcStart + '_' + utcEnd;
    if (seen.has(key)) continue;
    seen.add(key);
    if (s.visit) {
      // a shop inside a mall: already counted by the outer visit
      if (+s.visit.hierarchyLevel > 0) continue;
      const c = s.visit.topCandidate || {};
      const p = parsePoint(c.placeLocation);
      if (!p) {
        skipped++;
        continue;
      }
      const id = c.placeId || c.placeID || p.map(x => x.toFixed(3)).join();
      const ty = normalizeType(c.semanticType);
      let P = places.get(id);
      if (!P) {
        places.set(
          id,
          P = {
            id,
            lat: p[0],
            lon: p[1],
            x: mercatorX(p[1]),
            y: mercatorY(p[0]),
            home: false,
            work: false,
            ms: 0
          }
        );
      }
      if (/HOME/.test(ty)) {
        P.home = true;
      }
      if (/WORK/.test(ty)) {
        P.work = true;
      }
      const a = Math.max(start, rangeStart);
      const b = Math.min(end, rangeEnd);
      P.ms += b - a;
      visits.push({ P, utcStart, utcEnd, start: a, end: b });
    } else {
      const a = s.activity;
      const p = parsePoint(a.start);
      const q = parsePoint(a.end);
      if (start < rangeStart) continue;
      if (!p || !q) {
        skipped++;
        continue;
      }
      const ty = a.topCandidate?.type;
      const m = transportMode(ty);
      legs.push(
        {
          utcStart,
          utcEnd,
          start,
          end,
          name: m[0],
          group: m[1],
          km: a.distanceMeters == null ? NaN : +a.distanceMeters / 1000,
          pts: [p, q]
        }
      );
    }
  }
  if (!visits.length && !legs.length) throw new FileProblem($t('The file has no visits or trips in it.'));
  for (const f of j.userLocationProfile?.frequentPlaces || []) {
    const P = places.get(f.placeId);
    if (P) {
      if (/HOME/.test(normalizeType(f.label))) {
        P.home = true;
      }
      if (/WORK/.test(normalizeType(f.label))) {
        P.work = true;
      }
    }
  }
  visits.sort((a, b) => a.utcStart - b.utcStart);
  legs.sort((a, b) => a.utcStart - b.utcStart);
  points.sort((a, b) => a.t - b.t);
  // attach recorded points to the activity they fall in; leftovers between visits become unlabelled
  // lines
  const find = t => {
    let a = 0;
    let b = points.length;
    while (a < b) {
      const m = (a + b) >> 1;
      if (points[m].t < t) {
        a = m + 1;
      } else {
        b = m;
      }
    }
    return a;
  };
  const used = new Uint8Array(points.length);
  for (const v of visits) {
    for (let i = find(v.utcStart); i < points.length && points[i].t <= v.utcEnd; i++) {
      used[i] = 1;
    }
  }
  for (const L of legs) {
    const mid = [];
    for (let i = find(L.utcStart); i < points.length && points[i].t <= L.utcEnd; i++) {
      used[i] = 1;
      mid.push([points[i].lat, points[i].lon]);
    }
    const [p, q] = L.pts;
    L.pts = [p, ...mid, q];
    if (!(L.km >= 0)) {
      L.km = 0;
      for (let i = 1; i < L.pts.length; i++) {
        L.km += distanceKm(...L.pts[i - 1], ...L.pts[i]);
      }
    }
    if (L.group === 2 && mid.length < 3) {
      L.pts = flightArc(p, q);
    }
  }
  const loose = [];
  let run = [];
  const flush = () => {
    if (run.length > 1 && run[0].l >= rangeStart && run[0].l < rangeEnd) {
      loose.push(
        { start: run[0].l, end: run[run.length - 1].l, group: 3, pts: run.map(p => [p.lat, p.lon]) }
      );
    }
    run = [];
  };
  points.forEach((p, i) => {
    if (used[i]) return flush();
    if (run.length && p.t - run[run.length - 1].t > 36e5) {
      flush();
    }
    run.push(p);
  });
  flush();
  for (const L of [...legs, ...loose]) {
    project(L);
  }
  const ps = [...places.values()];
  // home can change over the years: labelled homes, plus wherever most nights were spent
  const nights = new Map();
  for (const v of visits) {
    for (let d = dayOf(v.start); d <= dayOf(v.end); d++) {
      const a = rangeStart + d * DAY;
      const o = Math.min(v.end, a + 5 * 36e5) - Math.max(v.start, a);
      if (o > 0) {
        const y = new Date(a).getUTCFullYear();
        if (!nights.has(y)) {
          nights.set(y, new Map());
        }
        const m = nights.get(y);
        m.set(v.P, (m.get(v.P) || 0) + o / 36e5 / 5);
      }
    }
  }
  const homesIn = new Map();
  for (const [y, m] of nights) {
    const l = [...m].sort((a, b) => b[1] - a[1]);
    const tot = l.reduce((n, x) => n + x[1], 0);
    const lab = l.some(x => x[0].home);
    homesIn.set(
      y,
      l.filter(([P, n], i) => P.home || n >= 90 || (i === 0 && (!lab || n > tot / 2))).map(x => x[0])
    );
  }
  for (const l of homesIn.values()) {
    for (const P of l) {
      P.home = true;
    }
  }
  ps.sort((a, b) => b.ms - a.ms);
  let n = 0;
  for (const p of ps) {
    const c = nearCity(p.lat, p.lon);
    p.city = c.i;
    p.cityKm = c.km;
    p.country = countryAt(p.lat, p.lon);
    p.n = p.home || p.work ? 0 : ++n;
  }
  const last = Math.max(...visits.slice(-50).map(v => v.end), ...legs.slice(-50).map(v => v.end));
  const first = Math.min(visits[0]?.start ?? Infinity, legs[0]?.start ?? Infinity);
  const day = Array.from({ length: dayCount }, () => ({ ground: 0, air: 0, recorded: false }));
  for (const L of legs) {
    const d = day[dayOf(L.start)];
    d[L.group === 2 ? 'air' : 'ground'] += L.km;
    d.recorded = true;
  }
  for (const v of visits) {
    for (let d = dayOf(v.start); d <= dayOf(v.end - 1); d++) {
      if (day[d]) {
        day[d].recorded = true;
      }
    }
  }
  const R = {
    visits,
    legs,
    loose,
    ps,
    day,
    first,
    last: Math.min(last, rangeEnd),
    skipped,
    home: ps.find(p => p.home),
    homesIn,
    runs: abroad(visits),
    track: [...visits, ...legs, ...loose].sort((a, b) => a.start - b.start)
  };
  R.trips = trips(R);
  return R;
}

// Points along the shortest route on the globe, for flights recorded with few points.
function flightArc(a, b) {
  const v = p => [
    Math.cos(p[0] * RADIANS) * Math.cos(p[1] * RADIANS),
    Math.cos(p[0] * RADIANS) * Math.sin(p[1] * RADIANS),
    Math.sin(p[0] * RADIANS)
  ];
  const A = v(a);
  const B = v(b);
  const w = Math.acos(Math.max(-1, Math.min(1, A[0] * B[0] + A[1] * B[1] + A[2] * B[2])));
  if (w < .01 || w > 3.1) return [a, b];
  const o = [a];
  for (let i = 1; i < 48; i++) {
    const s = Math.sin((1 - i / 48) * w) / Math.sin(w);
    const t = Math.sin(i / 48 * w) / Math.sin(w);
    const q = A.map((c, k) => c * s + B[k] * t);
    o.push([Math.asin(q[2]) / RADIANS, Math.atan2(q[1], q[0]) / RADIANS]);
  }
  o.push(b);
  return o;
}

// Turns the points of a leg into map positions and works out its bounding box.
function project(L) {
  L.xy = new Float64Array(L.pts.length * 2);
  let x0 = 9;
  let y0 = 9;
  let x1 = -9;
  let y1 = -9;
  L.pts.forEach((p, i) => {
    const x = mercatorX(p[1]);
    const y = mercatorY(p[0]);
    L.xy[2 * i] = x;
    L.xy[2 * i + 1] = y;
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    y0 = Math.min(y0, y);
    y1 = Math.max(y1, y);
  });
  Object.assign(L, { x0, y0, x1, y1 });
  delete L.pts;
}

// Groups nights spent more than 50 km from home into trips.
function trips(R) {
  if (!R.homesIn.size) return [];
  const none = [...R.homesIn.values()][0];
  const at = l => R.homesIn.get(new Date(l).getUTCFullYear()) || none;
  const dist = (v, l) => v.P.home && at(l).includes(v.P)
    ? 0
    : Math.min(...at(l).map(H => distanceKm(H.lat, H.lon, v.P.lat, v.P.lon)));
  const night = Array(dayCount).fill(null);
  const bal = new Float64Array(dayCount);
  for (const v of R.visits) {
    const away = dist(v, v.start) > 50;
    for (let d = Math.max(0, dayOf(v.start)); d <= dayOf(v.end) && d < dayCount; d++) {
      const t = rangeStart + d * DAY;
      const o = Math.min(v.end, t + 7 * 36e5) - Math.max(v.start, t);
      if (o > 0) {
        bal[d] += away ? o : -o;
      }
    }
  }
  bal.forEach((b, d) => {
    if (b) {
      night[d] = b > 0 ? 1 : 0;
    }
  });
  for (let d = 1; d < dayCount; d++) {
    if (night[d] === null && night[d - 1] === 1) {
      let e = d;
      while (e < dayCount && night[e] === null) {
        e++;
      }
      if (e - d <= 2 && night[e] === 1) {
        night.fill(1, d, e);
      }
    }
  }
  const out = [];
  for (let d = 0; d < dayCount; d++) {
    if (night[d] === 1) {
      let e = d;
      while (e + 1 < dayCount && night[e + 1] === 1) {
        e++;
      }
      const T = { d0: Math.max(0, d - 1), d1: Math.min(dayCount - 1, e), nights: e - d + 1 };
      const by = new Map();
      const cs = new Set();
      const a = rangeStart + T.d0 * DAY;
      const b = rangeStart + (e + 1) * DAY;
      let far = 0;
      for (const v of R.visits) {
        const o = Math.min(v.end, b) - Math.max(v.start, a);
        const f = o > 0 ? dist(v, v.start) : 0;
        if (o > 0 && f > 50) {
          const k = v.P.cityKm <= 10 ? v.P.city : ~v.P.city;
          by.set(k, (by.get(k) || 0) + o);
          if (v.P.country) {
            cs.add(v.P.country);
          }
          far = Math.max(far, f);
        }
      }
      T.where = [...by].sort((a, b) => b[1] - a[1])
        .map(x => x[0])
        .filter((n, i, a) => !(n < 0 && a.includes(~n)))
        .slice(0, 3);
      T.countries = [...cs];
      T.far = far;
      out.push(T);
      d = e;
    }
  }
  return out;
}
