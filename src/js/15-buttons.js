// 15 - Satellite and full screen buttons, legends, next/previous day and other small controls.

// satellite pictures travel inside this page and are only unpacked when asked for
$('sat').onclick = () => {
  const b = $('sat');
  loadTiles();
  satOn = !satOn;
  b.setAttribute('aria-pressed', satOn);
  mapBox.parentElement.classList.toggle('sat', satOn);
  cssCache = {};
  if (!satOn) {
    for (const x of tiles.flatMap(L => L.t)) {
      if (x.img) {
        x.img.close();
        x.img = null;
      }
    }
  }
  draw();
};

// full screen: the card fills the window, and the browser goes full screen where it can (iPhones
// can't)
const fsText = () => {
  $('fs').textContent = $t(isFull ? 'Exit full screen' : 'Full screen');
};

function setFull(on) {
  if (isFull === on) return;
  isFull = on;
  fsUntil = performance.now() + 1000;
  mapBox.parentElement.classList.toggle('full', on);
  document.body.classList.toggle('lock', on);
  $('fs').setAttribute('aria-pressed', on);
  fsText();
  tip.hidden = true;
  const e = document.documentElement;
  if (on) {
    e.requestFullscreen?.().catch (() => {});
  } else {
    if (document.fullscreenElement) {
      document.exitFullscreen().catch (() => {});
    }
    mapBox.scrollIntoView({ block: 'center' });
  }
}

$('fs').onclick = () => setFull(!isFull);

document.addEventListener('fullscreenchange', () => {
  fsUntil = performance.now() + 1000;
  if (!document.fullscreenElement) {
    setFull(false);
  }
});

addEventListener('keydown', e => {
  if (e.key === 'Escape' && isFull) {
    setFull(false);
  }
});

new ResizeObserver(size).observe(mapBox);

matchMedia('(prefers-color-scheme:dark)').addEventListener('change', () => {
  cssCache = {};
  draw();
});

// Legends of the map and of the calendar.
function legends() {
  fill(
    'maplegend',
    ...GROUPS.map(
      (t, i) => makeEl('span', null, makeEl('i', { class: 'key', style: `background:var(--c${i})` }), $t(t))
    ),
    makeEl(
      'span',
      null,
      makeEl('i', { class: 'sw', style: 'background:var(--ink);opacity:.8;border-radius:50%' }),
      $t('Place, larger for more time')
    )
  );
  fill(
    'callegend',
    ...['No travel', 'Under 1 km', '1 to 10', '10 to 50', '50 to 200', '200 km or more'].map(
      (t, i) => makeEl('span', null, makeEl('i', { class: 'sw', style: `background:var(--q${i})` }), $t(t))
    ),
    makeEl('span', null, makeEl('i', { class: 'sw', style: 'border:1px solid var(--axis)' }), $t('No data'))
  );
}

$('dprev').onclick = () => setPeriod(dayPer(period.d0 - 1));
$('dnext').onclick = () => setPeriod(dayPer(period.d0 + 1));

$('more').onclick = () => {
  placesShown += 20;
  render();
};

$('forget').onclick = () => {
  names = {};
  try {
    localStorage.removeItem('timelineRecapNames');
  } catch {}
  render();
};
