// 16 - Opening the file chosen or dropped, and explaining what is wrong when it can't be read.

const showMessage = t => {
  $('msg').hidden = !t;
  $('msg').textContent = t || '';
};

// Reads the chosen file and shows the page.
async function openFile(f) {
  if (!f) return;
  showMessage($t('Reading your file…'));
  await new Promise(r => setTimeout(r, 30));
  try {
    let j, txt;
    const size = formatNumber(f.size / 1048576, 1) + ' MB';
    try {
      txt = await f.text();
    } catch (e) {
      throw new FileProblem(
        $t(
          "The browser couldn't read this file ({0}, {1}). If it is in a cloud folder, download it to the device first. It may also be too large.",
          size,
          e.name
        )
      );
    }
    if (!txt.trim()) throw new FileProblem($t('This file is empty. Try exporting it again.'));
    if (txt.startsWith('PK')) {
      throw new FileProblem($t('This is a zip file. Open it and choose the .json file inside.'));
    }
    try {
      j = JSON.parse(txt);
    } catch (e) {
      throw new FileProblem(
        $t("This file isn't valid JSON. The export may not have finished, so try exporting it again.") + ' ('
          + size + ')'
      );
    }
    txt = null;
    // iPhone exports are a bare list of the same entries
    if (Array.isArray(j) && j.some(s => s && (s.visit || s.activity || s.timelinePath))) {
      j = { semanticSegments: j };
    }
    if (!j || typeof j !== 'object') {
      parse(j);
    }
    source = { semanticSegments: j.semanticSegments, userLocationProfile: j.userLocationProfile };
    if (!Array.isArray(j.semanticSegments)) {
      parse(j);
    }
    j = null;
    availableYears = yearsIn(source);
    setYear(availableYears.includes(2026) ? 2026 : availableYears[0] ?? 2026);
    data = parse(source);
    showMessage('');
    $('start').hidden = true;
    $('app').hidden = false;
    period = allPer();
    totals = computeTotals(period);
    setLang(lang);
    mapWidth = mapBox.clientWidth;
    mapHeight = mapBox.clientHeight;
    placesShown = 10;
    setPeriod(allPer());
    scrollTo(0, 0);
  } catch (e) {
    data = totals = source = null;
    $('app').hidden = true;
    $('start').hidden = false;
    showMessage(
      e instanceof FileProblem
        ? e.message
        : $t("Something in this file wasn't expected: ") + (e.stack || '').split('\n')
            .filter(l => /^\s*at /.test(l))
            .slice(0, 3)
            .map(l => l.replace(/\(?file:.*?:(\d+:\d+)\)?/, '$1').trim())
            .join(', ') + ' [' + e.name + ']'
    );
  }
}

$('pick').onclick = () => {
  $('file').value = '';
  $('file').click();
};

$('file').onchange = e => openFile(e.target.files[0]);

$('again').onclick = () => {
  stop();
  data = totals = source = null;
  setLang(lang);
  $('app').hidden = true;
  $('start').hidden = false;
};

addEventListener('dragover', e => {
  e.preventDefault();
  $('drop').classList.add('over');
});

addEventListener('dragleave', () => $('drop').classList.remove('over'));

addEventListener('drop', e => {
  e.preventDefault();
  $('drop').classList.remove('over');
  openFile(e.dataTransfer.files[0]);
});
