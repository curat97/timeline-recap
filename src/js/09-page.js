// 09 - Filling in the page: headline numbers, tables, records and the list of a single day.

// Selects a period and updates page and map.
function setPeriod(p, fit = true) {
  period = p;
  totals = computeTotals(p);
  stop();
  $('scrub').value = 1000;
  render();
  if (fit) {
    fitMap();
  } else {
    drawOver();
  }
}

// Table helpers.
const td = (c, ...k) => makeEl('td', c ? { class: c } : null, ...k);
const row = (...c) => makeEl('tr', null, ...c);
const head = (...c) => makeEl(
  'tr',
  null,
  ...c.map(x => makeEl('th', x[1] ? { class: 'n' } : null, $t(x[0])))
);

const bar = (v, max) => td(
  'b',
  makeEl('div', { class: 'bar', style: `width:${max ? Math.max(.5, v / max * 100) : 0}%` })
);

const empty = t => [row(td('sub', $t(t)))];

// Redraws every card for the selected period.
function render() {
  const chips = [
    [$t(allYears ? 'Everything' : 'All year'), allPer()],
    ...chartUnits().map(p => [p.short, p])
  ];
  fill(
    'filter',
    makeEl(
      'select',
      {
        id: 'year',
        'aria-label': $t('Year'),
        onchange: e => changeYear(e.target.value === 'all' ? 'all' : +e.target.value)
      },
      ...(
        availableYears.length > 1
          ? [
              makeEl(
                'option',
                allYears ? { value: 'all', selected: '' } : { value: 'all' },
                $t('All history')
              )
            ]
          : []
      ),
      ...availableYears.map(
        y => makeEl('option', y === shownYear ? { value: y, selected: '' } : { value: y }, String(y))
      )
    ),
    ...chips.map(
      ([t, p]) => makeEl('button', { 'aria-pressed': period.key === p.key, onclick: () => setPeriod(p) }, t)
    ),
    makeEl('span', { id: 'periodName' }, period.key === 'all' ? '' : period.label)
  );
  $('km').textContent = formatKm(totals.km);
  const x = totals.km / 40075;
  $('kmsub').textContent = period.key === 'all'
    ? (allYears ? $t('travelled from {0} to {1}', firstYear, lastYear) : $t('travelled in {0}', shownYear))
        + (x >= .1 ? $t(', {0} times around the Earth', formatNumber(x, 1)) : '')
    : $t('travelled, {0}', period.label);
  const nights = data.trips.reduce(
    (n, t) => n + Math.max(0, Math.min(t.d1, period.d1) - Math.max(t.d0 + 1, period.d0) + 1),
    0
  );
  fill(
    'tiles',
    ...[
      [totals.place.size, 'Places visited'],
      [totals.cities.size, 'Cities visited'],
      [totals.countries.size, 'Countries'],
      [nights, 'Nights away'],
      [totals.legs.filter(l => l.group === 2).length, 'Flights'],
      [totals.legs.length, 'Journeys'],
      [Math.round(totals.move / 36e5), 'Hours on the move'],
      [totals.days, 'Days recorded']
    ].map(
      ([v, l]) => makeEl(
        'div',
        null,
        makeEl('b', null, formatNumber(v)),
        makeEl('span', { class: 'sub' }, $t(l))
      )
    )
  );
  renderDay();
  calendar();
  months('mground', 'ground');
  months('mair', 'air');
  renderAbroad();
  $('hg').textContent = $t(allYears ? 'On the ground, by year' : 'On the ground, by month');
  $('ha').textContent = $t(allYears ? 'In the air, by year' : 'In the air, by month');
  $('hc').textContent = $t(allYears ? 'Every day' : 'Every day of the year');
  const tr = allYears ? [...data.trips].reverse() : data.trips;
  fill(
    'trips',
    ...(
      tr.length
        ? [
            head(['Dates'], ['Where'], ['Nights', 1], ['Furthest from home', 1]),
            ...tr.map(
              T => row(
                td(
                  '',
                  makeEl(
                    'button',
                    { class: 'link', onclick: () => {
                      setPeriod(tripPer(T));
                      $('filter').scrollIntoView();
                    } },
                    $t('{0} to {1}', shortDate(rangeStart + T.d0 * DAY), shortDate(rangeStart + T.d1 * DAY))
                  )
                ),
                td('', tripName(T), makeEl('div', { class: 'sub' }, T.countries.map(countryName).join(', '))),
                td('n', formatNumber(T.nights)),
                td('n', formatKm(T.far))
              )
            )
          ]
        : empty('No nights away found.')
    )
  );
  const parts = [
    ['Home', totals.home, '--c0'],
    ['Work', totals.work, '--c2'],
    ['Other places', totals.other, '--c1'],
    ['On the move', totals.move, '--c4'],
    ['No data', totals.none, '--c3']
  ].filter(p => p[1] > 0);
  const tot = parts.reduce((s, p) => s + p[1], 0) || 1;
  fill('split', ...parts.map(p => {
    const f = p[1] / tot * 100;
    const e = makeEl(
      'div',
      { style: `flex:${p[1] / tot} 1 0;${p[2] === '--c4' ? 'color:#0b0b0b;' : ''}background:var(${p[2]})` },
      f >= 9 ? formatNumber(f) + '%' : ''
    );
    tipOn(e, () => [formatDuration(p[1]), `${$t(p[0])}, ${formatNumber(f, 1)}%`]);
    return e;
  }));
  fill(
    'splitt',
    ...parts.map(
      p => row(
        td(
          '',
          makeEl(
            'span',
            { class: 'legend', style: 'margin:0;color:inherit;font-size:14px' },
            makeEl('span', null, makeEl('i', { class: 'sw', style: `background:var(${p[2]})` }), $t(p[0]))
          )
        ),
        td('n', formatDuration(p[1])),
        td('n', formatNumber(p[1] / tot * 100, 1) + '%')
      )
    )
  );
  const ms = [...totals.modes].sort((a, b) => b[1].km - a[1].km);
  const mm = ms[0]?.[1].km;
  fill(
    'modes',
    ...(
      ms.length
        ? [
            head(['Mode'], [''], ['Distance', 1], ['Time', 1], ['Journeys', 1]),
            ...ms.map(
              ([n, m]) => row(
                td('', $t(n)),
                bar(m.km, mm),
                td('n', formatKm(m.km)),
                td('n', formatDuration(m.ms)),
                td('n', formatNumber(m.n))
              )
            )
          ]
        : empty('No journeys in this period.')
    )
  );
  const pl = [...totals.place].filter(([P]) => !P.home && !P.work).sort((a, b) => b[1].ms - a[1].ms);
  const pm = pl[0]?.[1].ms;
  fill(
    'places',
    ...(
      pl.length
        ? [
            head(['Name'], [''], ['Time', 1], ['Visits', 1], ['']),
            ...pl.slice(0, placesShown).map(([P, e]) => {
              const i = makeEl(
                'input',
                { 'aria-label': $t('Name for {0}', defaultPlaceName(P)), maxlength: 80, onchange: () => {
                  const v = i.value.trim();
                  if (v && v !== defaultPlaceName(P)) {
                    names[P.id] = v;
                  } else {
                    delete names[P.id];
                  }
                  saveNames();
                  i.value = placeName(P);
                  renderDay();
                  $('records').replaceChildren(...records());
                } }
              );
              i.value = placeName(P);
              return row(
                td(
                  '',
                  i,
                  makeEl(
                    'div',
                    { class: 'sub' },
                    [placeArea(P), P.country && countryName(P.country)].filter(Boolean).join(', ')
                  )
                ),
                bar(e.ms, pm),
                td('n', formatDuration(e.ms)),
                td('n', formatNumber(e.n)),
                td('n', makeEl('button', { onclick: () => {
                  focusPlace(P);
                } }, $t('Map')))
              );
            })
          ]
        : empty('No other places in this period.')
    )
  );
  $('more').hidden = pl.length <= placesShown;
  const cs = [...totals.countries].sort((a, b) => b[1].size - a[1].size);
  const cm = cs[0]?.[1].size;
  fill(
    'countries',
    ...(
      cs.length
        ? [
            head(['Country'], [''], ['Days', 1]),
            ...cs.map(
              ([n, d]) => row(td('', countryName(n)), bar(d.size, cm), td('n', formatNumber(d.size)))
            )
          ]
        : empty('No visits in this period.')
    )
  );
  fill('records', ...records());
}

// Rows of the "Records" table.
function records() {
  const r = [];
  const top = (f, t) => totals.legs.filter(f).sort((a, b) => b.km - a.km)[0];
  const dl = d => makeEl('button', { class: 'link', onclick: () => {
    setPeriod(dayPer(d));
    $('filter').scrollIntoView();
  } }, shortDate(rangeStart + d * DAY));
  const add = (n, v, d) => r.push(row(td('', $t(n)), td('n', v), td('n', dl(d))));
  let bd = -1;
  let bg = -1;
  let bp = -1;
  let pc = 0;
  for (let d = period.d0; d <= period.d1; d++) {
    const x = data.day[d];
    if (x.ground + x.air > 0 && (bd < 0 || x.ground + x.air > data.day[bd].ground + data.day[bd].air)) {
      bd = d;
    }
    if (x.ground > 0 && (bg < 0 || x.ground > data.day[bg].ground)) {
      bg = d;
    }
  }
  if (bd >= 0) {
    add('Furthest travelled in a day', formatKm(data.day[bd].ground + data.day[bd].air), bd);
  }
  if (bg >= 0 && bg !== bd) {
    add('Same, without flights', formatKm(data.day[bg].ground), bg);
  }
  for (const [n, f] of [['Longest walk', l => l.name === 'Walking'], ['Longest bike ride', l => l.name === 'Cycling'], ['Longest drive', l => l.name === 'Car'], ['Longest train ride', l => l.name === 'Train'], ['Longest flight', l => l.group === 2]]) {
    const L = top(f);
    if (L) {
      add(n, formatKm(L.km), dayOf(L.start));
    }
  }
  const c = new Map();
  for (const v of data.visits) {
    if (v.start >= totals.a && v.start < totals.b) {
      const d = dayOf(v.start);
      if (!c.has(d)) {
        c.set(d, new Set());
      }
      c.get(d).add(v.P);
    }
  }
  for (const [d, s] of c) {
    if (s.size > pc) {
      pc = s.size;
      bp = d;
    }
  }
  if (bp >= 0) {
    add('Most places in a day', formatNumber(pc), bp);
  }
  if (data.home) {
    let f = null, fk = 0;
    for (const v of data.visits) {
      if (v.end > totals.a && v.start < totals.b) {
        const k = distanceKm(data.home.lat, data.home.lon, v.P.lat, v.P.lon);
        if (k > fk) {
          fk = k;
          f = v;
        }
      }
    }
    if (f && fk > 1) {
      add($t('Furthest from home, {0}', placeArea(f.P)), formatKm(fk), dayOf(Math.max(f.start, totals.a)));
    }
  }
  return r.length ? r : empty('Nothing recorded in this period.');
}

// List of what happened on a day, shown when a single day is selected.
function renderDay() {
  const one = period.d0 === period.d1;
  $('daycard').hidden = !one;
  if (!one) return;
  const d = period.d0;
  const a = rangeStart + d * DAY;
  const b = a + DAY;
  $('dayname').textContent = dayName(d);
  $('dprev').disabled = d <= 0;
  $('dnext').disabled = d >= dayCount - 1;
  const it = [
    ...data.visits.map(v => ({ start: v.start, end: v.end, n: placeName(v.P), s: placeArea(v.P) })),
    ...data.legs.map(l => ({ start: l.start, end: l.end, n: $t(l.name), s: formatKm(l.km) }))
  ].filter(i => i.end > a && i.start < b).sort((x, y) => x.start - y.start);
  fill(
    'daylist',
    ...(
      it.length
        ? it.map(
            i => row(
              td(
                '',
                $t(
                  '{0} to {1}',
                  i.start < a ? '00:00' : clockTime(i.start),
                  i.end >= b ? '24:00' : clockTime(i.end)
                )
              ),
              td('', i.n),
              td('sub', i.s),
              td('n', formatDuration(Math.min(i.end, b) - Math.max(i.start, a)))
            )
          )
        : empty('Nothing recorded on this day.')
    )
  );
}
