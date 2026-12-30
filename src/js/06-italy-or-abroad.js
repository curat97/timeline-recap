// 06 - "Italy or abroad": stays on each side of the border. To use another country, change isItaly
// and the texts that mention Italy.

const isItaly = c => c === 'Italy' || c === 'Vatican';

// the map outline is too coarse to tell the Vatican from Rome
function abroad(vs) {
  const o = [];
  let c = null;
  for (const v of vs) {
    if (!v.P.country) continue;
    const st = isItaly(v.P.country) ? 0 : 1;
    const nearCityName = c && v.start - c.end < 3 * DAY;
    if (nearCityName && c.st === st) {
      c.end = Math.max(c.end, v.end);
    } else {
      let a = v.start;
      if (nearCityName) {
        a = c.end = Math.max(c.start, (c.end + v.start) / 2);
      }
      o.push(c = { start: a, end: Math.max(a, v.end), st, by: new Map() });
    }
    c.by.set(v.P.country, (c.by.get(v.P.country) || 0) + v.end - v.start);
  }
  return o;
}

const stayCountries = x => [...x.by].sort((a, b) => b[1] - a[1]).map(q => countryName(q[0])).join(', ');

const stayPeriod = i => {
  const x = data.runs[i];
  return {
    d0: Math.max(0, dayOf(x.start)),
    d1: Math.min(dayCount - 1, dayOf(x.end - 1)),
    label: x.st ? stayCountries(x) : $t('Italy'),
    key: 'r' + i
  };
};

const formatSpan = ms => ms < DAY
  ? formatDuration(ms)
  : $t(
    Math.round(ms / DAY * 10) === 10 ? '{0} day' : '{0} days',
    formatNumber(ms / DAY, ms < 10 * DAY ? 1 : 0)
  );

// Side of the border and country at moment T.
function whereAt(T) {
  const x = data.runs.find(q => q.start <= T && q.end > T);
  if (!x) return null;
  let c = null;
  if (x.st) {
    let a = 0;
    let b = data.visits.length;
    while (a < b) {
      const m = (a + b) >> 1;
      if (data.visits[m].start <= T) {
        a = m + 1;
      } else {
        b = m;
      }
    }
    const v = data.visits[a - 1];
    c = v && v.P.country && !isItaly(v.P.country) && v.start >= x.start - 1
      ? v.P.country
      : x.by.keys().next().value;
  }
  return { st: x.st, c };
}

// The "In Italy" or "Abroad" label over the map.
function badge(T) {
  const e = $('where');
  const w = T === null ? null : whereAt(T);
  e.hidden = !w;
  if (w) {
    const k = w.st + '|' + w.c + lang;
    if (e.dataset.k !== k) {
      e.dataset.k = k;
      e.replaceChildren(
        makeEl('i', { class: 'sw', style: `background:var(--${w.st ? 'c4' : 'c5'})` }),
        w.st ? $t('Abroad: {0}', countryName(w.c)) : $t('In Italy')
      );
    }
  }
}

// The whole "Italy or abroad" card.
function renderAbroad() {
  const t = [0, 0];
  for (const x of data.runs) {
    const o = Math.min(x.end, totals.b) - Math.max(x.start, totals.a);
    if (o > 0) {
      t[x.st] += o;
    }
  }
  const non = Math.max(0, Math.min(totals.b, data.last) - Math.max(totals.a, data.first) - t[0] - t[1]);
  const parts = [
    ['Italy', t[0], '--c5', ''],
    ['Abroad', t[1], '--c4', 'color:#0b0b0b;'],
    ['No data', non, '--c3', '']
  ].filter(p => p[1] > 6e4);
  const tot = parts.reduce((n, p) => n + p[1], 0) || 1;
  fill('isplit', ...parts.map(p => {
    const q = p[1] / tot * 100;
    const e = makeEl(
      'div',
      { style: `flex:${p[1] / tot} 1 0;${p[3]}background:var(${p[2]})` },
      q >= 9 ? formatNumber(q) + '%' : ''
    );
    tipOn(e, () => [formatSpan(p[1]), `${$t(p[0])}, ${formatNumber(q, 1)}%`]);
    return e;
  }));
  fill(
    'ileg',
    ...parts.map(
      p => makeEl(
        'span',
        null,
        makeEl('i', { class: 'sw', style: `background:var(${p[2]})` }),
        `${$t(p[0])}: ${formatSpan(p[1])}`
      )
    )
  );
  const Wd = 1000;
  const L = 44;
  const X = (Wd - L) / 366;
  const R = 22;
  const s = $('rib');
  const n = lastYear - firstYear + 1;
  const k = [];
  s.setAttribute('viewBox', `0 0 ${Wd} ${16 + n * R}`);
  for (let m = 0; m < 12; m++) {
    k.push(
      makeSvg('text', { x: L + (Date.UTC(2026, m, 1) - Date.UTC(2026, 0, 1)) / DAY * X, y: 10 }, monthName(m))
    );
  }
  for (let i = 0; i < n; i++) {
    const y = lastYear - i;
    const a = Date.UTC(y, 0, 1);
    const b = Date.UTC(y + 1, 0, 1);
    const ty = 16 + i * R;
    k.push(makeSvg('text', { x: 0, y: ty + 12 }, String(y)));
    const bg = makeSvg('rect', { x: L, y: ty, width: (b - a) / DAY * X, height: 16, rx: 3 });
    bg.style.fill = 'var(--q0)';
    k.push(bg);
    data.runs.forEach((x, j) => {
      const p = Math.max(a, x.start);
      const q = Math.min(b, x.end);
      if (q <= p) return;
      const on = x.end > totals.a && x.start < totals.b;
      const e = makeSvg(
        'rect',
        {
          class: 'd',
          x: L + (p - a) / DAY * X,
          y: ty,
          width: Math.max(1.5, (q - p) / DAY * X),
          height: 16,
          opacity: on ? 1 : .35
        }
      );
      e.style.fill = `var(--${x.st ? 'c4' : 'c5'})`;
      e.onclick = () => setPeriod(stayPeriod(j));
      tipOn(
        e,
        () => [
          x.st ? stayCountries(x) : $t('Italy'),
          `${$t('{0} to {1}', shortDate(x.start), shortDate(x.end - 1))}, ${formatSpan(x.end - x.start)}`
        ]
      );
      k.push(e);
    });
  }
  s.replaceChildren(...k);
  const st = data.runs.map((x, i) => [x, i]).filter(q => q[0].st);
  if (allYears) {
    st.reverse();
  }
  fill(
    'stays',
    ...(
      st.length
        ? [
            head(['Dates'], ['Countries'], ['Time', 1]),
            ...st.map(
              ([x, i]) => row(
                td('', makeEl('button', { class: 'link', onclick: () => {
                  setPeriod(stayPeriod(i));
                  $('filter').scrollIntoView();
                } }, $t('{0} to {1}', shortDate(x.start), shortDate(x.end - 1)))),
                td('', stayCountries(x)),
                td('n', formatSpan(x.end - x.start))
              )
            )
          ]
        : empty('No time abroad found.')
    )
  );
}
