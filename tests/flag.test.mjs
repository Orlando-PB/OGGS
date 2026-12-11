// The flag board's matcher (flag-guess/app/match.js) on its own in a vm: the AI setting's
// lift, and the AI guess falling back silently when the server is slow or answers junk.
import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import { plain, read } from './page.mjs';

const APP = 'extension/src/scripts/flag-guess/app/';
const PW = 720;
const PH = 480;

function board(fetch) {
  const timers = [];
  const canvas = () => ({
    getContext: () => ({ drawImage() {} }),
    toDataURL: () => 'data:image/png;base64,AA==',
  });
  const ctx = vm.createContext({
    console,
    PW,
    PH,
    px: new Uint32Array(PW * PH),
    paper: canvas(),
    document: { createElement: canvas },
    answerLL: null,
    buildPalette() {},
    URLSearchParams,
    AbortController,
    setTimeout: fn => timers.push(fn),
    clearTimeout() {},
    fetch,
    Image: class {
      decode() {
        return Promise.resolve();
      }
    },
  });
  vm.runInContext(read(`${APP}match.js`), ctx);
  ctx.__flags = JSON.parse(read(`${APP}flags.json`));
  ctx.__geo = JSON.parse(read('extension/src/scripts/draw-guess/app/data/geo.json'));
  vm.runInContext('useFlags(__flags); geo = __geo', ctx);
  const run = code => vm.runInContext(code, ctx);
  // Indonesia's flag, which is Monaco's too: red over white
  run(`px.fill(pots[data.palette.findIndex(p => p.name === 'Red')], 0, ${(PW * PH) / 2});
       px.fill(pots[0], ${(PW * PH) / 2})`);
  return { run, timers, ctx };
}

test('flag board: AI off is the plain match, AI on adds the round lift and the picks', () => {
  const { run } = board();
  run('answerLL = { lat: 43.735, lng: 7.42 }'); // Monaco
  assert.equal(run('bestMatch(false).code'), 'IDN');
  assert.equal(run('bestMatch(true).code'), 'MCO');
  assert.equal(run("bestMatch(true, ['IDN']).code"), 'IDN');
});

test('flag board: the AI guess gives no picks after 3 s without an answer, or for junk', async () => {
  let aborted = false;
  const hang = (_url, { signal }) =>
    new Promise((_, reject) =>
      signal.addEventListener('abort', () => {
        aborted = true;
        reject(new Error('aborted'));
      }),
    );
  const slow = board(hang);
  const picks = slow.run('aiPicks()');
  assert.equal(slow.timers.length, 1);
  slow.timers[0]();
  assert.deepEqual(plain(await picks), []);
  assert.ok(aborted);

  const junk = board(async () => ({ json: async () => ({ picks: ['XXX', 'FRA', 'GBR'] }) }));
  assert.deepEqual(plain(await junk.run('aiPicks()')), ['FRA', 'GBR']);
  const down = board(async () => ({ json: async () => ({ error: 'Limit reached for today' }) }));
  assert.deepEqual(plain(await down.run('aiPicks()')), []);
});
