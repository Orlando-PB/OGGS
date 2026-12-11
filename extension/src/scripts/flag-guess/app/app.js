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

// draw -> match (the painting stays up while the country is found) -> done (the page shows
// the map)
const TIPS = {
  draw: 'Paint the flag',
  match: 'Finding the country…',
  done: '',
};
function setStage(s) {
  stage = s;
  const drawing = s === 'draw';
  for (const id of ['drawBar', 'palette', 'drawGo']) $(id).hidden = !drawing;
  $('tip').textContent = TIPS[s];
  if (drawing && data) show();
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
  // England, Scotland and Wales use the UK outline
  toParent({
    ggs: 'country',
    code: best.country ?? best.code,
    name: best.name,
    score: best.score,
    painting: small(paper),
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
