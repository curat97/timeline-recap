// 10 - Calendar, bar charts and the tooltip.

const NS = 'http://www.w3.org/2000/svg';
const makeSvg = (t, a, txt) => {
  const e = document.createElementNS(NS, t);
  for (const k in a) {
    e.setAttribute(k, a[k]);
  }
  if (txt != null) {
    e.textContent = txt;
  }
  return e;
};

const BINS = [1, 10, 50, 200];
const bin = v => v <= 0 ? 0 : 1 + BINS.filter(b => v >= b).length;

// One square per day, coloured by distance.
function calendar() {
  const s = $('cal');
  const C = 18;
  const BH = 22 + 7 * C + (allYears ? 14 : 0);
  const n = lastYear - firstYear + 1;
  const k = [];
  cells.length = 0;
  s.setAttribute('viewBox', `0 0 ${36 + 54 * C} ${n * BH}`);
  for (let i = 0; i < n; i++) {
    const y = lastYear - i;
    const oy = i * BH;
    const f = dayOf(Date.UTC(y, 0, 1));
    const wd = (new Date(rangeStart + f * DAY).getUTCDay() + 6) % 7;
    const len = dayOf(Date.UTC(y + 1, 0, 1)) - f;
    if (allYears) {
      const t = makeSvg('text', { x: 0, y: oy + 12 }, String(y));
      t.style.fontWeight = 600;
      t.style.fill = 'var(--ink)';
      k.push(t);
    }
    [5, 7, 9].forEach(
      (x, j) => k.push(
        makeSvg(
          'text',
          { x: 0, y: oy + 22 + j * 2 * C + 12 },
          capitalize(formatDate(Date.UTC(2026, 0, x), { weekday: 'short' }))
        )
      )
    );
    for (let m = 0; m < 12; m++) {
      k.push(
        makeSvg(
          'text',
          { x: 34 + Math.ceil((dayOf(Date.UTC(y, m, 1)) - f + wd) / 7) * C, y: oy + 12 },
          monthName(m)
        )
      );
    }
    for (let e = 0; e < len; e++) {
      const d = f + e;
      const x = data.day[d];
      const v = x.ground + x.air;
      const on = d >= period.d0 && d <= period.d1;
      const r = makeSvg(
        'rect',
        {
          class: 'd',
          x: 34 + Math.floor((e + wd) / 7) * C,
          y: oy + 20 + ((e + wd) % 7) * C,
          width: C - 2,
          height: C - 2,
          rx: 3,
          opacity: on ? 1 : .3,
          tabindex: d === period.d0 ? 0 : -1,
          role: 'button',
          'aria-label': dayName(d) + ', ' + (x.recorded ? formatKm(v) : $t('no data'))
        }
      );
      r.style.fill = x.recorded ? `var(--q${bin(v)})` : 'transparent';
      if (!x.recorded) {
        r.style.stroke = 'var(--grid)';
      }
      const go = () => setPeriod(dayPer(d));
      r.onclick = go;
      r.onkeydown = e => {
        const n = { ArrowRight: 7, ArrowLeft: -7, ArrowDown: 1, ArrowUp: -1 }[e.key];
        if (n) {
          e.preventDefault();
          cells[d + n]?.focus();
        } else if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          go();
          cells[d].focus();
        }
      };
      tipOn(r, () => [x.recorded ? formatKm(v) : $t('No data'), dayName(d)]);
      k.push(r);
      cells[d] = r;
    }
  }
  s.replaceChildren(...k);
}

const cells = [];

// Bar chart by month (or by year); f is 'ground' or 'air'.
function months(id, f) {
  const us = chartUnits();
  const v = us.map(p => {
    let n = 0;
    for (let d = p.d0; d <= p.d1; d++) {
      n += data.day[d][f];
    }
    return n;
  });
  const max = Math.max(...v);
  const top = v.indexOf(max);
  if (!max) return fill(id, makeEl('p', { class: 'sub', style: 'margin-top:12px' }, $t('None recorded.')));
  fill(
    id,
    makeEl('div', { class: 'cols' }, ...v.map((n, i) => {
      const p = us[i];
      const on = period.d1 >= p.d0 && period.d0 <= p.d1;
      const e = makeEl(
        'button',
        { class: on ? '' : 'dim', 'aria-label': `${p.label}, ${formatKm(n)}`, onclick: () => setPeriod(p) },
        i === top ? makeEl('em', null, formatNumber(n)) : null,
        makeEl('i', { style: `height:${n / max * 86}%` })
      );
      tipOn(e, () => [formatKm(n), p.label]);
      return e;
    })),
    makeEl(
      'div',
      { class: 'mon' },
      ...us.map(p => makeEl('span', null, us.length > 12 ? '’' + p.short.slice(2) : p.short))
    )
  );
}

const tip = $('tip');

// Tooltip.
function showTip(x, y, [a, b]) {
  tip.replaceChildren(makeEl('b', null, a), b);
  tip.hidden = false;
  const r = tip.getBoundingClientRect();
  tip.style.left = Math.max(4, Math.min(innerWidth - r.width - 8, x + 14)) + 'px';
  tip.style.top = (y + r.height + 20 > innerHeight ? y - r.height - 10 : y + 14) + 'px';
}

function tipOn(e, f) {
  e.onpointermove = v => showTip(v.clientX, v.clientY, f());
  e.onpointerleave = e.onblur = () => tip.hidden = true;
  e.onfocus = () => {
    if (e.matches(':focus-visible')) {
      const r = e.getBoundingClientRect();
      showTip(r.left, r.bottom, f());
    }
  };
}
