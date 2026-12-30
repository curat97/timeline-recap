'use strict';
// 01 - Shared helpers: the range of years on show, building page elements, formatting, geometry.
//
// All files in src/js are joined, in the order of their numbers, into one script inside the page.
// They share the same scope: something defined here can be used in every later file.
//
// Words and one-letter names used throughout:
//   P  place    one spot you stopped at, however many times ({ id, lat, lon, x, y, home, work, ms, ... })
//   v  visit    one stay at a place ({ P, start, end, utcStart, utcEnd })
//   L  leg      one journey ({ name: 'Train', group: 0..3, km, start, end, xy: [x, y, x, y, ...] })
//   T  moment   a point in time, or a trip away from home in the functions about trips
//   d  day      number of days since the start of the range
//
//   start, end          local time, in milliseconds, stored as if it were UTC (so that formatting is easy)
//   utcStart, utcEnd    the real moment, used to put things in order
//   x, y                position on the map in web Mercator, from 0 to 1 across the world
//   group               0 road, rail and ferry; 1 on foot or by bike; 2 flying; 3 unknown (see GROUPS)

const DAY = 864e5;
let shownYear, rangeStart, dayCount, rangeEnd, allYears = false, firstYear, lastYear;

// Sets the range on show: one year, or 'all'.
function setYear(y) {
  allYears = y === 'all';
  firstYear = allYears ? Math.min(...availableYears) : y;
  lastYear = allYears ? Math.max(...availableYears) : y;
  shownYear = allYears ? firstYear + '–' + lastYear : y;
  rangeStart = Date.UTC(firstYear, 0, 1);
  rangeEnd = Date.UTC(lastYear + 1, 0, 1);
  dayCount = Math.round((rangeEnd - rangeStart) / DAY);
}

setYear(2026);

// Shortcut for document.getElementById.
const $ = id => document.getElementById(id);
const monthName = m => capitalize(formatDate(Date.UTC(2026, m, 1), { month: 'short' }));

// makeEl('div', { class: 'x', onclick: f }, child, 'text') builds a page element.
const makeEl = (tag, a, ...kids) => {
  const e = document.createElement(tag);
  for (const k in a || {}) {
    if (k.startsWith('on')) {
      e[k] = a[k];
    } else if (k === 'style') {
      e.style.cssText = a[k];
    } else {
      e.setAttribute(k, a[k]);
    }
  }
  e.append(...kids.filter(k => k != null));
  return e;
};

const fill = (id, ...kids) => $(id).replaceChildren(...kids);

const formatNumber = (n, d = 0) => n.toLocaleString(
  locale(),
  { useGrouping: 'always', maximumFractionDigits: d, minimumFractionDigits: 0 }
);

const formatKm = n => formatNumber(n, n < 10 ? 1 : 0) + ' km';
const formatDuration = ms => {
  const m = Math.round(ms / 6e4);
  return m < 60
    ? m + ' min'
    : m < 600 ? Math.floor(m / 60) + ' h ' + (m % 60) + ' min' : formatNumber(m / 60) + ' h';
};

const formatDate = (l, o) => new Date(l).toLocaleDateString(locale(), { timeZone: 'UTC', ...o });

const shortDate = l => formatDate(
  l,
  { day: 'numeric', month: 'short', ...(allYears ? { year: 'numeric' } : {}) }
);
const dayName = d => capitalize(
  formatDate(
    rangeStart + d * DAY,
    { weekday: 'long', day: 'numeric', month: 'long', ...(allYears ? { year: 'numeric' } : {}) }
  )
);
const clockTime = l => new Date(l).toISOString().slice(11, 16);

const dayOf = l => Math.floor((l - rangeStart) / DAY);

// distanceKm: distance in km between two points given as lat, lon, lat, lon.
const RADIANS = Math.PI / 180;
const distanceKm = (a, b, c, d) => {
  const s = Math.sin((c - a) * RADIANS / 2) ** 2
    + Math.cos(a * RADIANS) * Math.cos(c * RADIANS) * Math.sin((d - b) * RADIANS / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(s)));
};

// Longitude and latitude to map position, 0..1.
const mercatorX = lon => lon / 360 + .5;
const mercatorY = lat => {
  const s = Math.sin(Math.max(-85, Math.min(85, lat)) * RADIANS);
  return .5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI);
};
