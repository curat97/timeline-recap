// 08 - Periods (all, a year, a month, a trip, a day) and the totals worked out for the one selected.

let period = { d0: 0, d1: dayCount - 1, label: '', key: 'all' }, totals = null, placesShown = 10;

const monthPer = m => {
  const a = dayOf(Date.UTC(shownYear, m, 1));
  return {
    d0: a,
    d1: dayOf(Date.UTC(shownYear, m + 1, 1)) - 1,
    label: capitalize(formatDate(rangeStart + a * DAY, { month: 'long' })),
    key: 'm' + m,
    short: monthName(m)
  };
};

const yearPer = y => (
  {
    d0: dayOf(Date.UTC(y, 0, 1)),
    d1: dayOf(Date.UTC(y + 1, 0, 1)) - 1,
    label: String(y),
    key: 'y' + y,
    short: String(y)
  }
);
const chartUnits = () => allYears
  ? Array.from({ length: lastYear - firstYear + 1 }, (_, i) => yearPer(firstYear + i))
  : Array.from({ length: 12 }, (_, m) => monthPer(m));

const allPer = () => ({ d0: 0, d1: dayCount - 1, label: '', key: 'all' });
const tripPer = T => ({ d0: T.d0, d1: T.d1, label: tripName(T), key: 't' + T.d0 });

const dayPer = d => ({ d0: d, d1: d, label: dayName(d), key: 'd' + d });

// Adds up everything that falls in period p.
function computeTotals(p) {
  const a = rangeStart + p.d0 * DAY;
  const b = rangeStart + (p.d1 + 1) * DAY;
  const s = {
    a,
    b,
    legs: [],
    place: new Map(),
    km: 0,
    air: 0,
    home: 0,
    work: 0,
    other: 0,
    move: 0,
    modes: new Map(),
    countries: new Map(),
    cities: new Set(),
    days: 0
  };
  for (const L of data.legs) {
    if (L.start >= a && L.start < b) {
      s.legs.push(L);
      s.km += L.km;
      if (L.group === 2) {
        s.air += L.km;
      }
      s.move += Math.min(L.end, b) - L.start;
      const m = s.modes.get(L.name) || { km: 0, ms: 0, n: 0 };
      m.km += L.km;
      m.ms += L.end - L.start;
      m.n++;
      s.modes.set(L.name, m);
    }
  }
  for (const v of data.visits) {
    const o = Math.min(v.end, b) - Math.max(v.start, a);
    if (o <= 0) continue;
    const e = s.place.get(v.P) || { ms: 0, n: 0 };
    e.ms += o;
    e.n++;
    s.place.set(v.P, e);
    s[v.P.home ? 'home' : v.P.work ? 'work' : 'other'] += o;
    if (v.P.cityKm <= 10) {
      s.cities.add(v.P.city);
    }
    if (v.P.country) {
      let c = s.countries.get(v.P.country);
      if (!c) {
        s.countries.set(v.P.country, c = new Set());
      }
      for (let d = Math.max(p.d0, dayOf(v.start)); d <= Math.min(p.d1, dayOf(v.end - 1)); d++) {
        c.add(d);
      }
    }
  }
  for (let d = p.d0; d <= p.d1; d++) {
    if (data.day[d].recorded) {
      s.days++;
    }
  }
  s.none = Math.max(0, Math.min(b, data.last) - Math.max(a, data.first) - s.home - s.work - s.other - s.move);
  return s;
}
