// 07 - Names of places. The export has none, so people can write their own; they stay in this browser.

let names = {};

try {
  names = JSON.parse(localStorage.getItem('timelineRecapNames') || '{}') || {};
} catch {}

const saveNames = () => {
  try {
    localStorage.setItem('timelineRecapNames', JSON.stringify(names));
  } catch {}
};

const nearCityName = (i, k) => k <= 10 ? cityName(i) : $t('near {0}', cityName(i));
const placeArea = P => P.cityKm <= 10
  ? cityName(P.city)
  : $t('{0} km from {1}', formatNumber(P.cityKm), cityName(P.city));
const defaultPlaceName = P => P.home
  ? $t('Home')
  : P.work ? $t('Work') : $t('Place {0}, {1}', P.n, nearCityName(P.city, P.cityKm));

const tripName = T => T.where.map(k => k < 0 ? $t('near {0}', cityName(~k)) : cityName(k)).join(', ');
const placeName = P => Object.hasOwn(names, P.id) ? names[P.id] : defaultPlaceName(P);
