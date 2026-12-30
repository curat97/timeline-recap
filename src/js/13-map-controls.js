// 13 - Moving around the map: fit, zoom, drag, pinch, wheel, keyboard.

// Zooms to a box.
function fitBox(x0, y0, x1, y1) {
  view.x = (x0 + x1) / 2;
  view.y = (y0 + y1) / 2;
  view.k = Math.min(
    4e6,
    Math.max(
      mapWidth,
      .85 * Math.min(mapWidth / Math.max(1e-6, x1 - x0), mapHeight / Math.max(1e-6, y1 - y0))
    )
  );
  draw();
}

function fitMap() {
  let a = 9;
  let b = 9;
  let c = -9;
  let d = -9;
  for (const o of [...totals.legs, ...[...totals.place.keys()].map(P => ({ x0: P.x, x1: P.x, y0: P.y, y1: P.y }))]) {
    a = Math.min(a, o.x0);
    b = Math.min(b, o.y0);
    c = Math.max(c, o.x1);
    d = Math.max(d, o.y1);
  }
  if (a < 9) {
    fitBox(a, b, c, d);
  } else {
    draw();
  }
}

// Zooms by f keeping the point X, Y still.
function zoomAt(f, X = mapWidth / 2, Y = mapHeight / 2) {
  if (follow) {
    X = mapWidth / 2;
    Y = mapHeight / 2;
    followZoom = Math.max(mapWidth * .8, Math.min(3e7, view.k * f));
  }
  const x = view.x + (X - mapWidth / 2) / view.k;
  const y = view.y + (Y - mapHeight / 2) / view.k;
  view.k = Math.max(mapWidth * .8, Math.min(3e7, view.k * f));
  view.x = x - (X - mapWidth / 2) / view.k;
  view.y = y - (Y - mapHeight / 2) / view.k;
  clamp();
  draw();
}

function clamp() {
  view.x = Math.max(0, Math.min(1, view.x));
  view.y = Math.max(0, Math.min(1, view.y));
}

function focusPlace(P) {
  setFollow(false);
  view = { k: 1.2e6, x: P.x, y: P.y };
  draw();
  mapBox.scrollIntoView({ block: 'center' });
}

const overCanvas = $('over');
const pointers = new Map();

overCanvas.onwheel = e => {
  e.preventDefault();
  const r = overCanvas.getBoundingClientRect();
  zoomAt(Math.exp(-Math.max(-150, Math.min(150, e.deltaY)) * .0025), e.clientX - r.left, e.clientY - r.top);
};

overCanvas.onpointerdown = e => {
  overCanvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, [e.clientX, e.clientY]);
  tip.hidden = true;
};

overCanvas.onpointermove = e => {
  const r = overCanvas.getBoundingClientRect();
  const p = pointers.get(e.pointerId);
  if (!p) {
    const X = e.clientX - r.left;
    const Y = e.clientY - r.top;
    let b = null, bd = 1e9;
    for (const d of dots) {
      const q = Math.hypot(d.X - X, d.Y - Y);
      if (q < Math.max(12, d.r + 3) && q < bd) {
        bd = q;
        b = d;
      }
    }
    if (b) {
      showTip(
        e.clientX,
        e.clientY,
        [
          placeName(b.P),
          `${formatDuration(b.e.ms)}, ${$t(b.e.n === 1 ? '{0} visit' : '{0} visits', formatNumber(b.e.n))}`
        ]
      );
    } else {
      tip.hidden = true;
    }
    return;
  }
  if (pointers.size === 2) {
    const o = [...pointers].find(q => q[0] !== e.pointerId)[1];
    const d0 = Math.hypot(p[0] - o[0], p[1] - o[1]);
    const d1 = Math.hypot(e.clientX - o[0], e.clientY - o[1]);
    if (d0 > 5) {
      zoomAt(d1 / d0, (e.clientX + o[0]) / 2 - r.left, (e.clientY + o[1]) / 2 - r.top);
    }
  } else {
    if (follow) {
      setFollow(false);
    }
    view.x -= (e.clientX - p[0]) / view.k;
    view.y -= (e.clientY - p[1]) / view.k;
    clamp();
    draw();
  }
  pointers.set(e.pointerId, [e.clientX, e.clientY]);
};

overCanvas.onpointerup = overCanvas.onpointercancel = e => {
  pointers.delete (e.pointerId);
  if (!pointers.size) {
    draw();
  }
};

overCanvas.onpointerleave = () => tip.hidden = true;

overCanvas.onkeydown = e => {
  const m = { ArrowLeft: [-60, 0], ArrowRight: [60, 0], ArrowUp: [0, -60], ArrowDown: [0, 60] }[e.key];
  if (m) {
    if (follow) {
      setFollow(false);
    }
    view.x += m[0] / view.k;
    view.y += m[1] / view.k;
    clamp();
    draw();
  } else if (e.key === '+' || e.key === '=') {
    zoomAt(1.5);
  } else if (e.key === '-') {
    zoomAt(1 / 1.5);
  } else {
    return;
  }
  e.preventDefault();
};

$('zin').onclick = () => zoomAt(1.7);
$('zout').onclick = () => zoomAt(1 / 1.7);

$('zfit').onclick = () => {
  setFollow(false);
  fitMap();
};

$('zhome').onclick = () => {
  setFollow(false);
  if (data.home) {
    view = { k: 3e5, x: data.home.x, y: data.home.y };
    draw();
  }
};
