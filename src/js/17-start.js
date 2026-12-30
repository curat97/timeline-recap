// 17 - Switching language and starting the page.

// Line with the dates covered.
function cover() {
  $('cover').textContent = $t('{0} to {1}', shortDate(data.first), shortDate(data.last - 1)) + (
      data.skipped
        ? $t(
            data.skipped === 1
              ? '. {0} entry in the file could not be used.'
              : '. {0} entries in the file could not be used.',
            formatNumber(data.skipped)
          )
        : ''
    );
}

// Changes language and rewrites every text.
function setLang(l) {
  lang = l;
  document.documentElement.lang = l;
  document.title = data ? $t('My {0}', shownYear) : $t('My year');
  for (const [f, k] of fixed) {
    f($t(k, shownYear));
  }
  for (const o of $('speed').options) {
    o.textContent = formatNumber(+o.value, 2) + '×';
  }
  fsText();
  $('follow').title = $t('Keep the map on the current position');
  for (const b of document.querySelectorAll('[data-lang]')) {
    b.setAttribute('aria-pressed', b.dataset.lang === l);
  }
  legends();
  showMessage('');
  tip.hidden = true;
  if (data) {
    stop();
    cover();
    const k = period.key;
    const n = +k.slice(1);
    period = k === 'all'
      ? allPer()
      : k[0] === 'm'
        ? monthPer(n)
        : k[0] === 'd'
          ? dayPer(n)
          : k[0] === 'y'
            ? yearPer(n)
            : k[0] === 'r' ? stayPeriod(n) : tripPer(data.trips.find(T => T.d0 === n));
    render();
    draw();
  }
}

for (const b of document.querySelectorAll('[data-lang]')) {
  b.onclick = () => {
    try {
      localStorage.setItem('timelineRecapLang', b.dataset.lang);
    } catch {}
    setLang(b.dataset.lang);
  };
}

setLang(lang);
$('nojs').remove();
