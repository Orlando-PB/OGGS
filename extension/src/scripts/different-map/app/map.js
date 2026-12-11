// Different map, part 1 of 2: drawing the old world in a projection, and the view of it (zoom,
// pan, the guess pin). Map coordinates are the projection's x and -y (so y grows down), radians.
// The map is drawn pixel by pixel: each pixel is turned into a spot on the old globe, and
// app.js's sample() says which modern country (or sea) is there, through the same plate maths
// that places the guess. So what's drawn is exactly what a click there guesses.
// Drawing and input only; app.js turns clicks into modern places and talks to the page.
const $ = id => document.getElementById(id);
const canvas = $('map');
const ctx = canvas.getContext('2d');
const DEG = Math.PI / 180;
const MAX_ZOOM = 12;
// a press that moves less than this (canvas px) is a click, not a drag
const CLICK_SLOP = 5;
// room round the land, as a share of its size
const PAD = 0.06;
const TRIM = 0.01;
// redraw this long after the view stops moving; until then the last picture is stretched
const SETTLE_MS = 80;
// GeoGuessr's map is Google's: these are its colours, as 0xAABBGGRR for the pixel buffer
const SEA = 0xffffdaaa;
const LAND = 0xffe9eff2;
const BORDER = 0xff9b9b9b;
const OFF_MAP = 0xffe6eff4;
const OFF = 0xffff;

const toParent = msg => {
  if (parent !== window) parent.postMessage(msg, '*');
};

// { proj, lng0, sample(lng, lat) -> country index or 0 for sea, box: [x0, y0, x1, y1] }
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
// biome-ignore lint/style/useConst: set in app.js
let borders = true;

const wrapPi = a => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));

// The main land's extent on the old globe (the outermost 1% of it either way, stray islands,
// left off), padded, inside the projected globe's.
function landBox(proj, lng0, sample) {
  const xs = [];
  const ys = [];
  for (let lat = -89.5; lat < 90; lat += 1)
    for (let lng = -179.5; lng < 180; lng += 1) {
      if (!sample(lng, lat)) continue;
      const [x, y] = proj.forward(wrapPi((lng - lng0) * DEG), lat * DEG);
      xs.push(x);
      ys.push(-y);
    }
  const trim = v => {
    v.sort((a, b) => a - b);
    const cut = Math.floor(v.length * TRIM);
    return [v[cut], v[v.length - 1 - cut]];
  };
  const [x0, x1] = trim(xs);
  const [y0, y1] = trim(ys);
  const [px, py] = [(x1 - x0) * PAD, (y1 - y0) * PAD];
  const { x: ex, y: ey } = proj.edge;
  return [Math.max(-ex, x0 - px), Math.max(-ey, y0 - py), Math.min(ex, x1 + px), Math.min(ey, y1 + py)];
}

// A map from app.js, drawn in projection proj around longitude lng0. Gives its aspect ratio.
function setWorld(proj, lng0, sample) {
  world = { proj, lng0, sample, box: landBox(proj, lng0, sample) };
  const [x0, y0, x1, y1] = world.box;
  $('stage').style.aspectRatio = `${x1 - x0} / ${y1 - y0}`;
  at = { s: 0, x: 0, y: 0 };
  shot = null;
  resize();
  return (x1 - x0) / (y1 - y0);
}

// Map coords -> [lng, lat] degrees on the old globe, or null off it.
function toLngLat([X, Y]) {
  const r = world.proj.inverse(X, -Y);
  if (!r || Math.abs(r[0]) > Math.PI) return null;
  return [wrapPi(r[0] + world.lng0 * DEG) / DEG, r[1] / DEG];
}

// What's under every pixel of the view: a country index, 0 for sea, OFF off the globe.
function sampleView(w, h) {
  const ids = new Uint16Array(w * h).fill(OFF);
  const { proj, lng0, sample } = world;
  for (let y = 0; y < h; y++) {
    const r = proj.row(-(y + 0.5 - at.y) / at.s);
    if (!r) continue;
    const lat = r[0] / DEG;
    for (let x = 0; x < w; x++) {
      const l = ((x + 0.5 - at.x) / at.s) * r[1];
      if (Math.abs(l) <= Math.PI) ids[y * w + x] = sample(wrapPi(l + lng0 * DEG) / DEG, lat);
    }
  }
  return ids;
}

// Colours from the samples. A pixel whose right or lower neighbour is another country (or the
// sea) is a border or coast.
function paint(ids, w, h) {
  const img = new ImageData(w, h);
  const px = new Uint32Array(img.data.buffer);
  for (let i = 0; i < w * h; i++) {
    const k = ids[i];
    if (k === OFF) px[i] = OFF_MAP;
    else if (borders && edgeAt(ids, i, w, h)) px[i] = BORDER;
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
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }
  if (!shot || shot.at.s !== at.s || shot.at.x !== at.x || shot.at.y !== at.y) {
    clearTimeout(settleTimer);
    settleTimer = setTimeout(render, SETTLE_MS);
  }
  // GeoGuessr's own pin picture (marks.js)
  if (pin) marks.drawPin(ctx, toCanvas(pin));
}
// Borders on or off: the same view, drawn again.
const redraw = () => render();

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
