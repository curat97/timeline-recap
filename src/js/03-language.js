// 03 - Choosing the language and translating. $t('English text', value0, value1) gives the text to show.

let lang = 'en';

try {
  lang = localStorage.getItem('timelineRecapLang') || (navigator.language.startsWith('it') ? 'it' : 'en');
} catch {}

const locale = () => lang === 'it' ? 'it-IT' : 'en-GB';

const $t = (s, ...a) => (lang === 'it' && Object.hasOwn(ITALIAN, s) ? ITALIAN[s] : s).replace(
  /\{(\d)\}/g,
  (_, i) => a[i]
);

const capitalize = s => s && s[0].toUpperCase() + s.slice(1);
const cityName = i => lang === 'it' && cities[i][3] || cities[i][0];

const countryName = n => {
  if (lang === 'it' && worldMap.i[n]) {
    try {
      return new Intl.DisplayNames('it', { type: 'region' }).of (worldMap.i[n]) || n;
    } catch {}
  }
  return n;
};

// fixed texts of the page, remembered in English
const fixed = [];

for (const root of [$('start'), $('app')]) {
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n; n = w.nextNode(); ) {
    const k = n.data.trim();
    if (k && Object.hasOwn(ITALIAN, k)) {
      fixed.push([v => n.data = v, k]);
    }
  }
  for (const e of root.querySelectorAll('[aria-label]')) {
    const k = e.getAttribute('aria-label');
    if (Object.hasOwn(ITALIAN, k)) {
      fixed.push([v => e.setAttribute('aria-label', v), k]);
    }
  }
}
