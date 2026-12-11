// Different map, part 1 of 2: drawing the world of an era, and the view of it (zoom,
// pan, the guess pin). Map coordinates are the projection's x and -y (so y grows down).
// The map is drawn pixel by pixel: each pixel is turned into a spot on the old globe, and
// app.js's sample() says which modern country (or sea) is there, through the same plate maths
// that places the guess. So what's drawn is exactly what a click there guesses.
// Drawing and input only; app.js turns clicks into modern places and talks to the page.
const $ = id => document.getElementById(id);
const canvas = $('map');
const ctx = canvas.getContext('2d');
const MAX_ZOOM = 12;
// a press that moves less than this (canvas px) is a click, not a drag
const CLICK_SLOP = 5;
// redraw this long after the view stops moving; until then the last picture is stretched
const SETTLE_MS = 80;
// Textbook old-world colours (pale sea, peach land, so land never reads as the paper round the
// map), as 0xAABBGGRR for the pixel buffer
const SEA = 0xfff5dcb4;
const LAND = 0xffb2d4f8;
const BORDER = 0xff5a7ea6;
const OFF_MAP = 0xffe6eff4;
const OFF = 0xffff;
// the graticule: a line every GRID degrees, in a blue that sits on sea and land
const GRID = 30;
const GRID_INK = 'rgba(40, 130, 200, .55)';
// room above and below the land, in degrees of latitude
const LAT_PAD = 6;
// sea today that was continent then (shelves): drawn as land, today's coast still drawn on it
const SHELF = 0xfffe;

const toParent = msg => {
  if (parent !== window) parent.postMessage(msg, '*');
};

// { proj, sample(lng, lat), box: [x0, y0, x1, y1] }
let world = null;
// map coords -> canvas px: x + X * s
let at = { s: 1, x: 0, y: 0 };
let fitS = 1;
// the last full drawing and the view it was drawn at
let shot = null;
let settleTimer = 0;
// the guess, in map coords
// biome-ignore lint/style/useConst: set in app.js
let pin = null;
// today's borders and coasts drawn on the land, or only the coast of the world shown
// biome-ignore lint/style/useConst: set in app.js
let borders = false;

// The latitudes the land spans (the outermost 0.5% either way, stray islands, left off), padded:
// the map is cut to them top and bottom, as old-world maps usually are.
function landLats(sample) {
  const lats = [];
  for (let lat = -89.5; lat < 90; lat += 1)
    for (let lng = -179.5; lng < 180; lng += 2) {
      const k = sample(lng, lat);
      if (k && k !== OFF) lats.push(lat);
    }
  const cut = Math.floor(lats.length * 0.005);
  return [Math.max(-90, lats[cut] - LAT_PAD), Math.min(90, lats[lats.length - 1 - cut] + LAT_PAD)];
}

// Lines of latitude and longitude every GRID degrees on the shown world's own globe, the
// equator apart, as paths in map coords.
function graticule(proj, lng0) {
  const lines = new Path2D();
  const equator = new Path2D();
  const trace = (path, pts) => pts.forEach(([x, y], i) => void (i ? path.lineTo(x, -y) : path.moveTo(x, -y)));
  const along = (f, from, to) => Array.from({ length: 181 }, (_, i) => f(from + ((to - from) * i) / 180));
  for (let lat = -90 + GRID; lat < 90; lat += GRID)
    trace(
      lat ? lines : equator,
      along(l => proj.forward(l, lat), lng0 - 179.999, lng0 + 179.999),
    );
  for (let l = -180; l <= 180; l += GRID)
    trace(
      lines,
      along(lat => proj.forward(lng0 + Math.max(-179.999, Math.min(179.999, l)), lat), -90, 90),
    );
  return { lines, equator };
}

// A map from app.js: its projection, sample(lng, lat) -> what's there (see sampleView) and the
// longitude at its middle. Gives its aspect ratio.
function setWorld(proj, sample, lng0) {
  const [south, north] = landLats(sample);
  const box = [proj.box[0], -proj.forward(lng0, north)[1], proj.box[2], -proj.forward(lng0, south)[1]];
  world = { proj, sample, box, lng0, grid: graticule(proj, lng0) };
  const [x0, y0, x1, y1] = box;
  $('stage').style.aspectRatio = `${x1 - x0} / ${y1 - y0}`;
  at = { s: 0, x: 0, y: 0 };
  shot = null;
  resize();
  return (x1 - x0) / (y1 - y0);
}

// Map coords -> [lng, lat] degrees on the map's globe, or null off it.
const toLngLat = ([X, Y]) => world.proj.inverse(X, -Y);

// What's under every pixel of the view: a country index (+1), SHELF, 0 for sea, OFF off the map.
function sampleView(w, h) {
  const ids = new Uint16Array(w * h).fill(OFF);
  const { proj, sample } = world;
  for (let y = 0; y < h; y++) {
    const Y = -(y + 0.5 - at.y) / at.s;
    for (let x = 0; x < w; x++) {
      const p = proj.inverse((x + 0.5 - at.x) / at.s, Y);
      if (p) ids[y * w + x] = sample(p[0], p[1]);
    }
  }
  return ids;
}

// Colours from the samples. A pixel whose right or lower neighbour is another country (or the
// sea) is a border or coast.
function paint(ids, w, h) {
  // Without borders all land is one, so only that world's own coast is drawn.
  if (!borders) ids = ids.map(k => (k && k !== OFF ? 1 : k));
  const img = new ImageData(w, h);
  const px = new Uint32Array(img.data.buffer);
  for (let i = 0; i < w * h; i++) {
    const k = ids[i];
    if (k === OFF) px[i] = OFF_MAP;
    else if (edgeAt(ids, i, w, h)) px[i] = BORDER;
    else px[i] = k ? LAND : SEA;
  }
  return img;
}
function edgeAt(ids, i, w, h) {
  const k = ids[i];
  const r = i % w < w - 1 ? ids[i + 1] : k;
  const d = i + w < w * h ? ids[i + w] : k;
  return (r !== k && r !== OFF) || (d !== k && d !== OFF);
}

// The whole view, drawn afresh.
function render() {
  if (!world || !canvas.width) return;
  const { width: w, height: h } = canvas;
  const img = paint(sampleView(w, h), w, h);
  const c = shot?.canvas.width === w && shot.canvas.height === h ? shot.canvas : new OffscreenCanvas(w, h);
  c.getContext('2d').putImageData(img, 0, 0);
  shot = { canvas: c, at: { ...at } };
  draw();
}

// The last drawing, moved and scaled to the current view, then the pin. A full redraw follows
// once the view settles.
function draw() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#f4efe6';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (!world) return;
  if (shot) {
    const k = at.s / shot.at.s;
    ctx.imageSmoothingEnabled = k < 1;
    ctx.setTransform(k, 0, 0, k, at.x - shot.at.x * k, at.y - shot.at.y * k);
    ctx.drawImage(shot.canvas, 0, 0);
  }
  drawGrid();
  if (!shot || shot.at.s !== at.s || shot.at.x !== at.x || shot.at.y !== at.y) {
    clearTimeout(settleTimer);
    settleTimer = setTimeout(render, SETTLE_MS);
  }
  // GeoGuessr's own pin picture (marks.js)
  if (pin) marks.drawPin(ctx, toCanvas(pin));
}

// The graticule over the map, and the equator named at its west end.
function drawGrid() {
  const { s, x, y } = at;
  ctx.setTransform(s, 0, 0, s, x, y);
  ctx.strokeStyle = GRID_INK;
  ctx.lineWidth = devicePixelRatio / s;
  ctx.stroke(world.grid.lines);
  ctx.lineWidth = (1.6 * devicePixelRatio) / s;
  ctx.stroke(world.grid.equator);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const [ex, ey] = world.proj.forward(world.lng0 - 175, 0);
  const [cx, cy] = toCanvas([ex, -ey]);
  ctx.fillStyle = GRID_INK;
  ctx.font = `${11 * devicePixelRatio}px ui-sans-serif, system-ui, sans-serif`;
  ctx.fillText('Equator', Math.max(cx, 40 * devicePixelRatio), cy - 4 * devicePixelRatio);
}

const toCanvas = ([X, Y]) => [at.x + X * at.s, at.y + Y * at.s];
function toMap(e) {
  const r = canvas.getBoundingClientRect();
  const cx = ((e.clientX - r.left) / r.width) * canvas.width;
  const cy = ((e.clientY - r.top) / r.height) * canvas.height;
  return { canvas: [cx, cy], map: [(cx - at.x) / at.s, (cy - at.y) / at.s] };
}

// The view never leaves the map's box, and never zooms out past it.
function setView(s, x, y) {
  if (!world) return;
  const [x0, y0, x1, y1] = world.box;
  s = Math.min(fitS * MAX_ZOOM, Math.max(fitS, s));
  x = Math.min(-x0 * s, Math.max(canvas.width - x1 * s, x));
  y = Math.min(-y0 * s, Math.max(canvas.height - y1 * s, y));
  at = { s, x, y };
  draw();
}
const fitView = () => world && setView(fitS, -world.box[0] * fitS, -world.box[1] * fitS);
// Zooms by k, keeping canvas point (cx, cy) still.
function zoomAt(cx, cy, k) {
  const s = Math.min(fitS * MAX_ZOOM, Math.max(fitS, at.s * k));
  setView(s, cx - ((cx - at.x) * s) / at.s, cy - ((cy - at.y) * s) / at.s);
}
// The + and - buttons zoom on the middle of the view.
const zoomBy = k => zoomAt(canvas.width / 2, canvas.height / 2, k);

// The frame is 0 px while the board is hidden between rounds; the view waits for a real size.
function resize() {
  if (!world || !canvas.clientWidth || !canvas.clientHeight) return;
  canvas.width = Math.round(canvas.clientWidth * devicePixelRatio);
  canvas.height = Math.round(canvas.clientHeight * devicePixelRatio);
  const old = fitS;
  fitS = canvas.width / (world.box[2] - world.box[0]);
  if (!at.s) return fitView();
  const k = fitS / old;
  setView(at.s * k, at.x * k, at.y * k);
}
new ResizeObserver(resize).observe(canvas);

canvas.addEventListener(
  'wheel',
  e => {
    e.preventDefault();
    const [cx, cy] = toMap(e).canvas;
    zoomAt(cx, cy, Math.exp(-e.deltaY * 0.0015));
  },
  { passive: false },
);

// Drag to pan; a press that barely moves is a click, handed to onPick (set by app.js).
let press = null;
// biome-ignore lint/style/useConst: set in app.js
let onPick = () => {};
canvas.addEventListener('pointerdown', e => {
  if (e.button !== 0) return;
  canvas.setPointerCapture(e.pointerId);
  press = { start: toMap(e).canvas, view: at, moved: false };
});
canvas.addEventListener('pointermove', e => {
  if (press) drag(toMap(e).canvas);
});
canvas.addEventListener('pointerup', e => {
  const was = press;
  endPress();
  if (was && !was.moved) onPick(toMap(e).map);
});
// a press taken away (touch gesture, board hidden mid-drag) ends without a click
canvas.addEventListener('pointercancel', endPress);
canvas.addEventListener('lostpointercapture', endPress);
function endPress() {
  press = null;
  canvas.classList.remove('panning');
}

function drag([cx, cy]) {
  const [sx, sy] = press.start;
  if (!press.moved && Math.hypot(cx - sx, cy - sy) < CLICK_SLOP) return;
  press.moved = true;
  canvas.classList.add('panning');
  setView(press.view.s, press.view.x + cx - sx, press.view.y + cy - sy);
}
