// 11 - Satellite background. Pictures are stored in the page as small tiles, in six levels of detail,
// and unpacked only while they are needed.
//   0 overview, 1 world, 2 Europe (small), 3 Europe, 4 Italy, 5 Italy at 100 m (full version only)

const mapBox = $('mapbox');
const baseCtx = $('base').getContext('2d', { willReadFrequently: true });
const overCtx = $('over').getContext('2d', { willReadFrequently: true });

let mapWidth = 0, mapHeight = 0, view = { k: 800, x: .5, y: .4 }, drawQueued = 0, isFull = false, fsUntil = 0;

// satellite: levels of small tiles, unpacked only while in view; the overview stays as a backdrop
let tiles = null, unpacking = 0, satOn = false;

// Bytes of unpacked pictures kept in memory; LEVEL_WIDTHS: pixels each level would have for the whole world.
const BUDGET = 64e6;
const LEVEL_WIDTHS = [1500, 3600, 10000, 30000, 59500, 299000];
const dpr = () => devicePixelRatio || 1;

// Lists the tiles stored in the page, without unpacking them.
function loadTiles() {
  if (!tiles) {
    tiles = LEVEL_WIDTHS.map(() => ({ t: [], x0: 9, y0: 9, x1: -9, y1: -9 }));
    for (const el of document.querySelectorAll('script[data-tile]')) {
      const [l, w, h, a, b, p, q] = el.dataset.tile.split(',').map(Number);
      const L = tiles[l];
      L.t.push({ el, l, x0: a, y0: b, x1: p, y1: q, bytes: w * h * 4, img: null, used: 0 });
      L.x0 = Math.min(L.x0, a);
      L.y0 = Math.min(L.y0, b);
      L.x1 = Math.max(L.x1, p);
      L.y1 = Math.max(L.y1, q);
    }
  }
}

let frameNo = 0;

// Unpacks one tile and redraws.
async function unpack(m) {
  unpacking++;
  m.wait = true;
  try {
    const b = atob(m.el.textContent.trim());
    const u = new Uint8Array(b.length);
    for (let i = 0; i < b.length; i++) {
      u[i] = b.charCodeAt(i);
    }
    m.img = await createImageBitmap(new Blob([u], { type: 'image/webp' }));
    trim();
  } catch {
    m.bad = true;
  } finally {
    unpacking--;
    m.wait = false;
    if (satOn && !(playFrame && follow)) {
      draw();
    }
  }
}

// Lets go of the pictures unused for longest when over BUDGET.
function trim() {
  const on = tiles.slice(1).flatMap(L => L.t).filter(x => x.img).sort((a, b) => a.used - b.used);
  let n = on.reduce((s, x) => s + x.bytes, 0);
  for (const x of on) {
    if (n <= BUDGET || x.used >= frameNo - 1) break;
    x.img.close();
    x.img = null;
    n -= x.bytes;
  }
}

// while the zoom is changing a lighter level is drawn, and the full detail comes back as soon as it
// settles
let zoomK = 0;
let zoomT = 0;
let zoomRun = 0;
let zoomEnd = 0;
let zoomOut = false;
let shownTop = -1;

function zooming() {
  const now = performance.now();
  const q = view.k / (zoomK || view.k);
  if (Math.abs(q - 1) > 1e-3) {
    zoomRun = now - zoomT < 150 ? zoomRun + 1 : 1;
    zoomT = now;
    zoomOut = q < 1;
  }
  zoomK = view.k;
  const on = zoomRun > 1 && now - zoomT < 120;
  if (on && !(playFrame && follow)) {
    clearTimeout(zoomEnd);
    zoomEnd = setTimeout(draw, 140);
  }
  return on;
}

// Draws the tiles in view, choosing the level that suits the zoom.
function drawTiles(c, x0, x1, y0, y1) {
  const kd = view.k * dpr();
  const R = dpr();
  const px = v => Math.round(v * R) / R;
  frameNo++;
  const bg = tiles[0].t[0];
  if (bg && !bg.img && !bg.wait && !bg.bad) {
    unpack(bg);
  }
  const zm = zooming();
  const want = zm ? kd / 1.6 : kd;
  let top = LEVEL_WIDTHS.findIndex((n, i) => tiles[i].t.length && n >= want);
  if (top < 0 || (top === 5 && kd < 90000)) {
    top = kd >= 90000 && tiles[5].t.length ? 5 : 4;
  }
  const todo = [];
  let ready = false;
  for (let l = top; l >= 0; l--) {
    const L = tiles[l];
    let all = true, any = false, pend = false;
    for (const q of [0, -1, 1]) {
      for (const m of L.t) {
        if (m.x1 + q <= x0 || m.x0 + q >= x1 || m.y1 <= y0 || m.y0 >= y1) continue;
        any = true;
        m.used = frameNo;
        if (m.img) {
          todo.push([m, q]);
        } else {
          all = false;
          if (!m.bad) {
            pend = true;
          }
          if ((!ready || l === 0) && !m.wait && !m.bad && unpacking < 8) {
            unpack(m);
          }
        }
      }
    }
    // a level takes over only once it is complete, so the picture never turns into a patchwork
    if (l === top) {
      if (!pend) {
        shownTop = top;
      } else if (shownTop !== top) {
        todo.length = 0;
      }
    }
    const covers = any && L.x0 <= x0 && L.x1 >= x1 && L.y0 <= y0 && L.y1 >= y1;
    if (covers && all) break;
    if (covers && l > 1) {
      // backdrop while the sharp tiles unpack: whatever is already open
      ready = true;
    }
  }
  // open the neighbouring tiles before they come into view
  if (zm) {
    // zooming out: the next level down is made ready first
    const L = zoomOut && top > 1 && tiles[top - 1];
    if (L) {
      const ax = (x1 - x0) * .4;
      const ay = (y1 - y0) * .4;
      for (const m of L.t) {
        if (m.x1 <= x0 - ax || m.x0 >= x1 + ax || m.y1 <= y0 - ay || m.y0 >= y1 + ay) continue;
        m.used = frameNo;
        if (!m.img && !m.wait && !m.bad && unpacking < 6) {
          unpack(m);
        }
      }
    }
  } else if (unpacking < 4) {
    let need = 0;
    for (const L of tiles) {
      for (const m of L.t) {
        if (m.used === frameNo) {
          need += m.bytes;
        }
      }
    }
    const ax = (x1 - x0) * .3;
    const ay = (y1 - y0) * .3;
    if (need < 4e7) {
      for (const m of tiles[top].t) {
        if (m.x1 <= x0 - ax || m.x0 >= x1 + ax || m.y1 <= y0 - ay || m.y0 >= y1 + ay) continue;
        if (m.used !== frameNo) {
          m.used = frameNo;
          need += m.bytes;
        }
        if (!m.img && !m.wait && !m.bad && unpacking < 4 && need < 5e7) {
          unpack(m);
        }
      }
    }
  }
  c.imageSmoothingQuality = zm ? 'low' : 'medium';
  for (let i = todo.length - 1; i >= 0; i--) {
    const [m, q] = todo[i];
    const X = px(screenX(m.x0 + q));
    const Y = px(screenY(m.y0));
    c.drawImage(m.img, X, Y, px(screenX(m.x1 + q)) - X, px(screenY(m.y1)) - Y);
  }
}
