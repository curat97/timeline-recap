# Timeline recap

*[Leggimi in italiano](README.it.md)*

A web page that turns your Google Maps Timeline export into a recap: distances, trips, places,
countries, a calendar, and a map you can play back. It works with exports from Android and iPhone,
in English and Italian.

**Your data stays with you.** The file is read inside the page and is not sent anywhere. The page
is a single file, uses no external service, and its security policy tells the browser to block
every connection.

## Use it

Open `docs/index.html` in a browser on a computer, or the published page if there is one, and
choose your export. The page itself explains how to export it from Android and iPhone.

To try it without your own data, use `samples/android.json` or `samples/iphone.json`.

On an iPhone the downloaded file only opens as a preview and doesn't work: use the published page
in Safari.

> **Never add your own export to this repository.** It contains everywhere you have been, and
> deleting it later doesn't remove it from the history. `.gitignore` leaves out `.json` files, but
> it has no effect on files uploaded through the GitHub website.

## Change it

1. Edit the files in `src/`.
2. Run `python build.py` (Python 3.8 or later, nothing to install).
3. Open `docs/index.html` and load one of the samples.

Don't edit `docs/index.html` directly: every build overwrites it.

| I want to change | Look in |
|---|---|
| Texts in English, order of the cards | `src/page.html` |
| Texts in Italian, or add a language | `src/js/02-italian.js`, `src/js/03-language.js` |
| Colours, sizes, dark mode | `src/style.css` |
| How the export is read | `src/js/05-read-export.js` |
| Names and groups of the means of transport | `MODES` in `src/js/05-read-export.js` |
| Statistics and tables | `src/js/08-totals.js`, `src/js/09-page.js` |
| Calendar and bar charts | `src/js/10-charts.js` |
| Map and satellite | `src/js/11-satellite.js`, `src/js/12-map-drawing.js` |
| Playback speed, "Follow" | `src/js/14-playback.js` |
| Italian names of cities | `data/city-names-it.csv` |

English texts are also the keys of the translations: if you change one, change the key in
`02-italian.js` too, or it will appear in English in the Italian page.

The scripts are plain JavaScript without libraries. `build.py` joins them in the order of their
numbers. Start from `01-helpers.js`, which explains the names used in all the others.

## Folders

```
src/        page, style and scripts: the part to edit
data/       borders, cities, satellite pictures
samples/    invented exports, for trying the page
tools/      make_tiles.py, only for changing the satellite pictures
docs/       index.html, the finished page (made by build.py)
build.py    joins everything into one page
```

## Two versions

- `python build.py`: light version, about 8 MB, in `docs/`.
- `python build.py --full`: adds satellite pictures of Italy at 100 m, about 25 MB, in `dist/`
  (not kept in the repository).

## Publish it with GitHub Pages

In *Settings > Pages*, choose *Deploy from a branch*, then `main` and `/docs`.

## Good to know

- Distances and means of transport are Google's estimates and can be wrong.
- The export has no names of places. The ones you write are saved only in your browser.
- "Italy or abroad" is written for people who live in Italy: see `06-italy-or-abroad.js`.

## Licence and credits

The code is under the [MIT licence](LICENSE). Maps and pictures keep their own terms.

Maps and pictures come from Natural Earth, NASA and EOX: see [CREDITS.md](CREDITS.md).
Written with the help of [Claude](https://claude.com/claude-code). Not connected with Google.
