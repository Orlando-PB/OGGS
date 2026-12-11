// Different map, part 2 of 2: what's at each spot of the map, where a click guesses, and the
// wiring. The world at one of several eras (maps/eras.json, from Rodinia to 50 million years
// from now; each maps/<file>.json + .png made by dev/tools/pangea/build.mjs from a plate model):
// each plate's rotation and a raster of which plate every spot of that world belongs to. A click
// is turned back with its plate's rotation (plates.js), so it lands where that bit of crust is
// today, not on a stretched copy of a modern map. Open sea belongs to the nearest plate. The map
// is drawn through the same sample(), so what's drawn is exactly what's guessed.
// Talks to the page only by postMessage. Up: 'ready', 'height', 'shape' { aspect } (the map's
// width over height), 'pick' { guess } on each click (the page puts GeoGuessr's pin there) and
// 'go' on Guess. Down: 'setup' { era (index into eras.json), borders }, 'reset' each round, 'placed'
// { ok } after a pick, 'failed' when GeoGuessr's Guess couldn't be pressed, and 'pin'
// { src, w, h }, GeoGuessr's own pin as a picture (core/pins.js).

// today's countries as a raster, CW x CH, top row north: index into geo.json's codes + 1, 0 sea
const CW = 4096;
const CH = 2048;
const countriesReady = Promise.all([
  fetch('../../draw-guess/app/data/geo.json').then(r => r.json()),
  fetch('maps/antarctica.json').then(r => r.json()),
]).then(([geo, ATA]) => rasterize({ ...geo, ATA }));
let countries = null;

const countryAt = (lat, lng) => {
  const x = Math.min(CW - 1, Math.floor(((lng + 180) / 360) * CW));
  const y = Math.min(CH - 1, Math.floor(((90 - lat) / 180) * CH));
  return countries[y * CW + x];
};

const erasReady = fetch('maps/eras.json').then(r => r.json());

// the era in use: { label, proj, sample(lng, lat) -> what's drawn there (map.js), today([lng,
// lat]) -> the guess }
let current = null;
let wanted = -1;
let stage = 'load';

async function loadEra(i) {
  const eras = await erasReady;
  const old = await loadMap(eras[i] ?? eras[Math.floor(eras.length / 2)]);
  return {
    label: old.label,
    lng0: old.lng0,
    proj: projections.equalEarth(old.lng0),
    // Only crust that existed then shows today's land; continental crust that's sea today (a
    // shelf) is drawn as land too.
    sample(lng, lat) {
      const o = plates.back(old, lng, lat);
      const crust = old.crust[o[2]];
      if (!crust) return 0;
      return countryAt(o[0], o[1]) || (crust & 2 ? SHELF : 0);
    },
    today: p => plates.today(old, p),
  };
}

async function loadMap({ file }) {
  const data = await fetch(`maps/${file}.json`).then(r => r.json());
  const blob = await fetch(`maps/${data.raster.src}`).then(r => r.blob());
  // the channels are data, so no colour conversion
  const bitmap = await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const { w, h } = data.raster;
  const c = new OffscreenCanvas(w, h);
  const cx = c.getContext('2d', { willReadFrequently: true });
  cx.drawImage(bitmap, 0, 0);
  const px = cx.getImageData(0, 0, w, h).data;
  const ids = new Uint16Array(w * h);
  const crust = new Uint8Array(w * h);
  for (let i = 0; i < ids.length; i++) {
    ids[i] = px[i * 4] + px[i * 4 + 1] * 256;
    crust[i] = px[i * 4 + 2];
  }
  return {
    ...data,
    ids,
    crust,
    w,
    h,
    plates: data.plates.map(([, plng, plat, a]) => plates.matrix(plng, plat, a)),
  };
}

// Fills every polygon ([outer ring, ...holes], [lng, lat] points) into a raster, row by row: a
// cell is in when its middle is inside an odd number of the polygon's rings.
function rasterize(byCode) {
  const ids = new Uint8Array(CW * CH);
  Object.values(byCode).forEach((polys, i) => {
    for (const poly of polys) fillPoly(ids, poly, i + 1);
  });
  return ids;
}
function fillPoly(ids, poly, k) {
  for (const [y, xs] of crossings(poly)) {
    if (y < 0 || y >= CH) continue;
    xs.sort((a, b) => a - b);
    for (let j = 0; j + 1 < xs.length; j += 2)
      for (let x = Math.max(0, Math.ceil(xs[j])); x <= Math.min(CW - 1, Math.floor(xs[j + 1])); x++)
        ids[y * CW + x] = k;
  }
}
// Where the polygon's edges cross each raster row's middle: row -> [x, ...].
function crossings(poly) {
  const rows = new Map();
  for (const ring of poly)
    for (let i = 0; i < ring.length; i++) {
      const [x1, y1] = cellXY(ring[i]);
      const [x2, y2] = cellXY(ring[(i + 1) % ring.length]);
      for (let y = Math.ceil(Math.min(y1, y2)); y < Math.max(y1, y2); y++) {
        const x = x1 + ((y - y1) / (y2 - y1)) * (x2 - x1);
        rows.get(y)?.push(x) ?? rows.set(y, [x]);
      }
    }
  return rows;
}
// [lng, lat] -> raster position, measured from cell middles
const cellXY = ([lng, lat]) => [((lng + 180) / 360) * CW - 0.5, ((90 - lat) / 180) * CH - 0.5];

const tip = () => `${current.label}. Click where you think you are`;

// An era from the page's settings. A pin from another era means nothing here, so it goes.
async function setup({ era, borders: b }) {
  const redraw = borders !== !!b;
  borders = !!b;
  if (era === wanted) return redraw && render();
  wanted = era;
  try {
    const [m] = await Promise.all([loadEra(era), countriesReady.then(c => (countries = c))]);
    if (wanted !== era) return;
    current = m;
  } catch (err) {
    wanted = -1;
    $('tip').textContent = `The map didn't load: ${err.message}`;
    return;
  }
  toParent({ ggs: 'shape', aspect: setWorld(current.proj, current.sample, current.lng0) });
  if (stage === 'load' || pin) reset();
  else if (stage === 'pick') $('tip').textContent = tip();
}

function reset() {
  if (!current) return;
  pin = null;
  $('guess').disabled = true;
  stage = 'pick';
  $('tip').textContent = tip();
  fitView();
}

// Each click puts GeoGuessr's own pin down on its hidden map too ('placed' says whether it
// went down), so Guess just presses.
onPick = p => {
  const where = stage === 'pick' && toLngLat(p);
  if (!where) return;
  pin = p;
  $('guess').disabled = true;
  draw();
  toParent({ ggs: 'pick', guess: current.today(where) });
};

function placed(ok) {
  if (stage !== 'pick' || !pin) return;
  $('guess').disabled = !ok;
  $('tip').textContent = ok ? tip() : "Couldn't place the guess. Click again";
}

function submit() {
  if (stage !== 'pick' || $('guess').disabled) return;
  stage = 'done';
  $('guess').disabled = true;
  $('tip').textContent = 'Guess placed';
  toParent({ ggs: 'go' });
}
$('guess').addEventListener('click', submit);

// GeoGuessr's Guess couldn't be pressed: back to picking, so Guess can try again.
function failed() {
  if (stage !== 'done') return;
  stage = 'pick';
  $('guess').disabled = !pin;
  $('tip').textContent = "Couldn't press GeoGuessr's Guess. Try again";
}
$('in').addEventListener('click', () => zoomBy(2));
$('out').addEventListener('click', () => zoomBy(0.5));

window.addEventListener('keydown', e => {
  if (e.key === 'Enter') submit();
});

window.addEventListener('message', e => {
  if (e.source !== parent) return;
  const d = e.data ?? {};
  if (d.ggs === 'setup') setup(d);
  if (d.ggs === 'reset') reset();
  if (d.ggs === 'placed') placed(!!d.ok);
  if (d.ggs === 'failed') failed();
  if (d.ggs === 'pin') marks.setPin(d, draw);
});

// The page sizes the frame to the board (plus the body's 10px padding top and bottom).
const board = document.querySelector('.board');
const boardHeight = () => Math.ceil(board.getBoundingClientRect().height) + 20;
new ResizeObserver(() => toParent({ ggs: 'height', h: boardHeight() })).observe(board);
// Ready at once: the page answers with 'setup', which says which map to load.
toParent({ ggs: 'ready' });
