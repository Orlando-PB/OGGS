// Draw the flag: the paint board inside flag-guess's iframe. You paint a flag with a few colours
// and it's matched against every flag in flags.json (built by dev/tools/build_flags.mjs). The best
// match's outline (draw-guess's geo.json) is then shown to click your guess into. The guess goes
// up to the page (main.js), which puts it on GeoGuessr's hidden map and presses Guess.
// Talks to the page only by postMessage. Up: 'ready', 'height', 'guess', 'done' after the zoom
// out to the right spot, and 'retry' after 'failed'. Down: 'reset', 'answer', 'placed' { ok }
// after 'guess', 'failed' when GeoGuessr's Guess couldn't be pressed, 'strict' (guess must
// go inside the matched country) and 'ai' (the AI setting).
// Suggested by @Dilbot447 on YouTube.
// Part 5 of 5: the stages and the wiring. paint.js, match.js, map.js and raise.js come first.
let stage = 'draw';
let chosen = null;
// the page sends the setting on start
let strict = true;
let ai = true;
// the round's real spot
let answerLL = null;

// draw -> raise (the flag goes up a pole) -> pick (click in the outline) -> done, or failed
// when GeoGuessr's Guess couldn't be pressed (Guess tries again, the pin stays put)
const TIPS = {
  draw: 'Paint the flag',
  raise: 'Raising your flag…',
  done: 'Guess placed',
  failed: "Couldn't press GeoGuessr's Guess. Try again",
};
function setStage(s) {
  stage = s;
  const drawing = s === 'draw';
  const named = s === 'pick' || s === 'done' || s === 'failed';
  for (const id of ['drawBar', 'palette', 'drawGo']) $(id).hidden = !drawing;
  paper.hidden = !drawing;
  pick.hidden = !named;
  $('zoom').hidden = s !== 'pick' && s !== 'failed';
  pole.hidden = !(s === 'raise' || s === 'pick');
  $('pickBar').hidden = s !== 'pick' && s !== 'failed';
  if (s === 'failed') $('guess').disabled = false;
  for (const id of ['mini', 'name', 'yours']) $(id).hidden = !named;
  $('score').textContent = named ? `${chosen.score}% match` : '';
  $('tip').textContent = s === 'pick' ? pickTip() : TIPS[s];
  if (drawing && data) show();
}

const pickTip = () =>
  strict ? `Click where in ${chosen.name} you think you are` : 'Click where you think you are';

// The matched country's real flag, and beside the score the painting, to compare with it.
function showMini(f) {
  const m = $('mini');
  const [sx, sy] = spriteAt(f.code);
  m.getContext('2d').clearRect(0, 0, m.width, m.height);
  m.getContext('2d').drawImage(sprite, sx, sy, SPRITE_W, SPRITE_H, 0, 0, m.width, m.height);
  $('name').textContent = f.name;
  const y = $('yours').getContext('2d');
  y.clearRect(0, 0, y.canvas.width, y.canvas.height);
  y.drawImage(paper, 0, 0, y.canvas.width, y.canvas.height);
}

function choose(r) {
  chosen = r;
  pin = answerAt = null;
  // England, Scotland and Wales use the UK outline
  view = makeView(r.country ?? r.code);
  view.at = view.start;
  showMini(r);
  $('guess').disabled = true;
  setStage('pick');
  drawPick();
}

async function findCountry() {
  if ($('match').disabled) return;
  $('match').disabled = true;
  // a new round may reset the board meanwhile, here and during raise()
  const run = runId;
  try {
    await Promise.all([loadFlags(), loadGeo(), spriteReady]);
  } catch (err) {
    if (run === runId) showError(err.message);
    return;
  }
  if (run !== runId || stage !== 'draw') return;
  // The flag goes up while the AI thinks (at most AI_WAIT); the morph waits for the answer.
  const picked = (ai ? aiPicks() : Promise.resolve([])).then(picks => bestMatch(ai, picks));
  await raise(picked);
  const best = await picked;
  if (run !== runId) return;
  choose(best);
  // the pole fades, uncovering the outline, then goes
  pole.classList.add('out');
  setTimeout(() => {
    if (stage !== 'raise') pole.hidden = true;
  }, 700);
}
$('match').addEventListener('click', findCountry);

// A click on the outline (map.js tells a click from a drag), in canvas pixels.
function pickAt(p) {
  if (stage !== 'pick') return;
  if (strict && !inCountry(p)) {
    $('tip').textContent = `Click inside ${chosen.name}`;
    return;
  }
  // without strict, anywhere: over the border or out to sea
  pin = fromScreen(p);
  $('tip').textContent = '';
  $('guess').disabled = false;
  drawPick();
}

function showError(text) {
  $('tip').textContent = text;
  show();
}

function submit() {
  if (stage === 'failed') {
    toParent({ ggs: 'retry' });
    setStage('done');
    return;
  }
  if (stage !== 'pick' || !pin) return;
  toParent({ ggs: 'guess', guess: view.back(pin) });
  setStage('done');
}

// The answer shows only once the pin is down on GeoGuessr's map. If it didn't go down,
// back to the outline to click again.
function placed(ok) {
  if (stage !== 'done') return;
  if (ok) {
    showAnswer().then(shown => shown && toParent({ ggs: 'done' }));
    return;
  }
  setStage('pick');
  $('tip').textContent = "Couldn't place the guess. Try again";
}
$('guess').addEventListener('click', submit);

const TOOL_KEYS = { q: 'fine', w: 'medium', e: 'thick', f: 'fill' };
window.addEventListener('keydown', e => {
  const key = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && (key === 'z' || key === 'y')) {
    e.preventDefault();
    $(key === 'y' || e.shiftKey ? 'redo' : 'undo').click();
    return;
  }
  if (e.key === 'Enter') return stage === 'draw' ? findCountry() : submit();
  if (stage !== 'draw') return;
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
  if (d.ggs === 'placed') placed(!!d.ok);
  if (d.ggs === 'failed' && stage === 'done') setStage('failed');
  if (d.ggs === 'strict') strict = !!d.on;
  if (d.ggs === 'ai') ai = !!d.on;
  if (d.ggs === 'pin') marks.setPin(d, () => view && drawPick());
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
