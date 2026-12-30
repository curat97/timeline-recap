# Timeline recap

*[Read this in English](README.md)*

Una pagina web che trasforma l'esportazione degli Spostamenti di Google Maps in un riepilogo:
distanze, viaggi, luoghi, Paesi, un calendario e una mappa da riprodurre nel tempo. Funziona con le
esportazioni da Android e da iPhone, in italiano e in inglese.

**I tuoi dati restano tuoi.** Il file viene letto dentro la pagina e non viene inviato da nessuna
parte. La pagina è un unico file, non usa servizi esterni e le sue regole di sicurezza dicono al
browser di bloccare ogni connessione.

## Usarla

Apri `docs/index.html` con un browser su computer, oppure la pagina pubblicata se c'è, e scegli la
tua esportazione. La pagina stessa spiega come ottenerla da Android e da iPhone.

Per provarla senza dati tuoi, usa `samples/android.json` o `samples/iphone.json`.

Su iPhone il file scaricato si apre solo come anteprima e non funziona: serve la pagina pubblicata,
aperta in Safari.

> **Non aggiungere mai la tua esportazione a questo repository.** Contiene tutti i posti in cui sei
> stato, e cancellarla dopo non la toglie dallo storico. `.gitignore` esclude i file `.json`, ma non
> ha effetto sui file caricati dal sito di GitHub.

## Modificarla

1. Modifica i file in `src/`.
2. Esegui `python build.py` (Python 3.8 o successivo, niente da installare).
3. Apri `docs/index.html` e carica uno degli esempi.

Non modificare direttamente `docs/index.html`: viene riscritto a ogni esecuzione.

| Voglio cambiare | Guarda in |
|---|---|
| Testi in inglese, ordine dei riquadri | `src/page.html` |
| Testi in italiano, o aggiungere una lingua | `src/js/02-italian.js`, `src/js/03-language.js` |
| Colori, dimensioni, tema scuro | `src/style.css` |
| Lettura dell'esportazione | `src/js/05-read-export.js` |
| Nomi e gruppi dei mezzi di trasporto | `MODES` in `src/js/05-read-export.js` |
| Statistiche e tabelle | `src/js/08-totals.js`, `src/js/09-page.js` |
| Calendario e grafici a barre | `src/js/10-charts.js` |
| Mappa e satellite | `src/js/11-satellite.js`, `src/js/12-map-drawing.js` |
| Velocità di riproduzione, "Segui" | `src/js/14-playback.js` |
| Nomi italiani delle città | `data/city-names-it.csv` |

I testi inglesi sono anche le chiavi delle traduzioni: se ne cambi uno, cambia anche la chiave in
`02-italian.js`, altrimenti nella pagina italiana comparirà in inglese.

Gli script sono in JavaScript semplice, senza librerie. `build.py` li unisce nell'ordine dei numeri.
Parti da `01-helpers.js`, che spiega i nomi usati in tutti gli altri.

## Cartelle

```
src/        pagina, stile e script: la parte da modificare
data/       confini, città, immagini satellitari
samples/    esportazioni inventate, per provare la pagina
tools/      make_tiles.py, solo per cambiare le immagini satellitari
docs/       index.html, la pagina finita (creata da build.py)
build.py    unisce tutto in una sola pagina
```

## Due versioni

- `python build.py`: versione leggera, circa 8 MB, in `docs/`.
- `python build.py --full`: aggiunge le immagini satellitari dell'Italia a 100 m, circa 25 MB, in
  `dist/` (non conservata nel repository).

## Pubblicarla con GitHub Pages

In *Settings > Pages* scegli *Deploy from a branch*, poi `main` e `/docs`.

## Da sapere

- Distanze e mezzi di trasporto sono stime di Google e possono essere sbagliati.
- L'esportazione non contiene i nomi dei luoghi. Quelli che scrivi restano solo nel tuo browser.
- "In Italia o all'estero" è pensato per chi vive in Italia: vedi `06-italy-or-abroad.js`.

## Licenza e crediti

Il codice ha la [licenza MIT](LICENSE). Mappe e immagini mantengono le loro condizioni.

Mappe e immagini vengono da Natural Earth, NASA ed EOX: vedi [CREDITS.md](CREDITS.md).
Scritto con l'aiuto di [Claude](https://claude.com/claude-code). Non ha legami con Google.
