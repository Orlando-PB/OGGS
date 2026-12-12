// Draw the flag: the paint board inside flag-guess's iframe. You paint a flag with a few colours
// and it's matched against every flag in flags.json (built by dev/tools/build_flags.mjs). The best
// match goes up to the page (main.js), which shows GeoGuessr's own map with that country picked
// out, to guess on as normal.
// Talks to the page only by postMessage. Up: 'ready', 'height', and 'country' { code, name,
// score, painting and flag (small PNG data URLs of the painting and the matched flag) } once
// matched. Down: 'reset', 'answer' (the round's spot, for the round lift in
// match.js) and 'ai' (the AI setting).
// Suggested by @Dilbot447 on YouTube.
// Part 3 of 3: the stages and the wiring. paint.js and match.js come first.
let stage = 'draw';
// the page sends the setting on start
let ai = true;
// the round's real spot
let answerLL = null;
// a new round resets the board, and a match still on its way is dropped
let runId = 0;

// draw -> match (the painting stays up while the country is found) -> morph (the painting
// turns into the matched flag) -> done (the page shows the map)
const TIPS = {
  draw: 'Paint the flag',
  match: 'Finding the country',
  morph: '',
  done: '',
};
function setStage(s, tip = TIPS[s]) {
  stage = s;
  const drawing = s === 'draw';
  for (const id of ['drawBar', 'palette', 'drawGo']) $(id).hidden = !drawing;
  // Cloudflare can serve the userscript an older index.html without the scan line for a day
  // after a deploy, so the board works without it.
  const scan = $('scan');
  if (scan) scan.hidden = s !== 'match';
  $('tip').classList.toggle('busy', s === 'match');
  $('tip').textContent = tip;
  if (drawing && data) show();
}

// The morph: the painting breaks into ever bigger blocks, the blocks take on the flag's colours,
// then shrink until the flag is sharp. Only the canvas changes, not the painting (px), and a new
// round's reset puts the painting back.
const MORPH_MS = 2200;
const HOLD_MS = 300;
// block size in the middle of the morph, in paper pixels
const BIG = 24;
// how long to wait for the matched flag's 480x320 picture before using the small one
const PIC_WAIT = 500;
const blockCanvas = document.createElement('canvas');
function drawBlocks(src, part, size, alpha) {
  blockCanvas.width = Math.round(PW / size);
  blockCanvas.height = Math.round(PH / size);
  const b = blockCanvas.getContext('2d');
  b.imageSmoothingQuality = 'high';
  b.drawImage(src, ...part, 0, 0, blockCanvas.width, blockCanvas.height);
  pctx.imageSmoothingEnabled = false;
  pctx.globalAlpha = alpha;
  pctx.drawImage(blockCanvas, 0, 0, PW, PH);
  pctx.globalAlpha = 1;
}
function drawSharp(flag) {
  pctx.imageSmoothingEnabled = true;
  pctx.imageSmoothingQuality = 'high';
  pctx.drawImage(flag.src, ...flag.part, 0, 0, PW, PH);
}
// The matched flag as { src, part, w }: its own picture (flags/<code>.webp), or its 96x64 cell of
// the sprite if that doesn't load in time.
async function flagPicture(code) {
  const pic = new Image();
  pic.src = `flags/${code}.webp`;
  const loaded = await Promise.race([
    pic.decode().then(
      () => true,
      () => false,
    ),
    new Promise(r => setTimeout(r, PIC_WAIT, false)),
  ]);
  if (loaded) return { src: pic, part: [], w: pic.naturalWidth };
  return { src: sprite, part: [...spriteAt(code), SPRITE_W, SPRITE_H], w: SPRITE_W };
}
// a hidden tab gets no animation frames, so it goes on by timer
const nextFrame = () => new Promise(r => (document.hidden ? setTimeout(r, 16) : requestAnimationFrame(r)));
const ease = t => t * t * (3 - 2 * t);
function morphFrame(from, flag, p) {
  if (p === 1) return drawSharp(flag);
  const end = Math.max(1, PW / flag.w);
  const size = p < 0.5 ? BIG ** (2 * p) : BIG * (end / BIG) ** (2 * p - 1);
  const mix = ease(Math.min(1, Math.max(0, (p - 0.35) / 0.3)));
  if (mix < 1) drawBlocks(from, [], size, 1);
  if (mix > 0) drawBlocks(flag.src, flag.part, size, mix);
}
// Resolves true once the flag has been up for HOLD_MS, false if a new round started meanwhile.
async function morph(code, run) {
  if (!sprite.naturalWidth || matchMedia('(prefers-reduced-motion: reduce)').matches) return true;
  const flag = await flagPicture(code);
  if (run !== runId) return false;
  const from = Object.assign(document.createElement('canvas'), { width: PW, height: PH });
  from.getContext('2d').drawImage(paper, 0, 0);
  const t0 = performance.now();
  for (;;) {
    const p = Math.min(1, (performance.now() - t0) / MORPH_MS);
    morphFrame(from, flag, p);
    if (p === 1) break;
    await nextFrame();
    if (run !== runId) return false;
  }
  await new Promise(r => setTimeout(r, HOLD_MS));
  return run === runId;
}

async function findCountry() {
  if ($('match').disabled) return;
  $('match').disabled = true;
  const run = runId;
  try {
    await Promise.all([loadFlags(), loadGeo(), spriteReady]);
  } catch (err) {
    if (run === runId) showError(err.message);
    return;
  }
  if (run !== runId || stage !== 'draw') return;
  // The AI answers within AI_WAIT, or the plain match is used.
  setStage('match');
  const best = bestMatch(ai, ai ? await aiPicks() : []);
  if (run !== runId || stage !== 'match') return;
  const painting = small(paper);
  setStage('morph', best.name);
  if (!(await morph(best.code, run))) return;
  // England, Scotland and Wales use the UK outline
  toParent({
    ggs: 'country',
    code: best.country ?? best.code,
    name: best.name,
    score: best.score,
    painting,
    flag: small(sprite, ...spriteAt(best.code), SPRITE_W, SPRITE_H),
  });
  setStage('done');
}
$('match').addEventListener('click', findCountry);

// A picture (or part of one) at 60x40, for the page's note beside the matched country's name.
function small(src, ...part) {
  const c = Object.assign(document.createElement('canvas'), { width: 60, height: 40 });
  const g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(src, ...part, 0, 0, c.width, c.height);
  return c.toDataURL('image/png');
}

function showError(text) {
  $('tip').textContent = text;
  show();
}

const TOOL_KEYS = { q: 'fine', w: 'medium', e: 'thick', f: 'fill' };
window.addEventListener('keydown', e => {
  const key = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && (key === 'z' || key === 'y')) {
    e.preventDefault();
    $(key === 'y' || e.shiftKey ? 'redo' : 'undo').click();
    return;
  }
  if (stage !== 'draw') return;
  if (e.key === 'Enter') return findCountry();
  // 1, 2, ... pick a colour; Q, W, E, F a tool
  const n = Number(e.key);
  if (n >= 1 && n <= pots.length) setColor(n - 1);
  else if (TOOL_KEYS[key]) setTool(TOOL_KEYS[key]);
});

window.addEventListener('message', e => {
  if (e.source !== parent) return;
  const d = e.data ?? {};
  if (d.ggs === 'reset') {
    runId++;
    setStage('draw');
    loadFlags().then(clearPaper, err => showError(err.message));
  }
  if (d.ggs === 'ai') ai = !!d.on;
  if (d.ggs === 'answer') answerLL = typeof d.lat === 'number' ? { lat: d.lat, lng: d.lng } : null;
});

// The page sizes the frame to the board (plus the body's 10px padding top and bottom).
const board = document.querySelector('.board');
const boardHeight = () => Math.ceil(board.getBoundingClientRect().height) + 20;
new ResizeObserver(() => toParent({ ggs: 'height', h: boardHeight() })).observe(board);
setStage('draw');
// ready even without the flags, so the page's messages arrive and the tip says what's wrong
loadFlags()
  .then(clearPaper, err => showError(err.message))
  .then(() => toParent({ ggs: 'ready' }));
