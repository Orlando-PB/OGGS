// Street View tile filters (scripts/gradient). Each test is a bug that was seen in a real game.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import vm from 'node:vm';
import { read } from './page.mjs';

// Runs gradient/main.js with a fake ggs.tiles and canvases that note every source drawn.
function gradientPage() {
  const drawn = [];
  class OffscreenCanvas {
    constructor(w, h) {
      this.width = w;
      this.height = h;
    }
    getContext() {
      return {
        drawImage: src => drawn.push(src),
        clearRect() {},
        save() {},
        restore() {},
        translate() {},
        scale() {},
      };
    }
  }
  let tileFilter = null;
  const ggs = {
    scripts: {},
    debug() {},
    log() {},
    tiles: {
      filter: fn => {
        tileFilter = fn;
      },
      replay: () => Promise.resolve(),
      reupload: () => true,
      live: () => true,
      repaint() {},
    },
  };
  const ctx = { __ggs: ggs, OffscreenCanvas, setTimeout: () => 0, clearTimeout() {}, performance };
  ctx.globalThis = ctx;
  vm.runInNewContext(read('extension/src/scripts/gradient/main.js'), ctx);
  ggs.scripts.gradient.start({ strength: 8 });
  const tile = (x, y, z = 3) => {
    const src = { width: 512, height: 512, name: `${z}/${x}/${y}` };
    const rec = { key: { pano: 'p', x, y, z } };
    drawn.length = 0;
    tileFilter(rec, src);
    return drawn.map(s => s.name).filter(Boolean);
  };
  return { tile };
}

test('gradient: the last column and column 0 blend, as the panorama wraps round', () => {
  // A view facing the panorama's own zero heading shows columns 7 and 0 side by side. Melted
  // without each other they met in a hard seam down the middle of the screen.
  const { tile } = gradientPage();
  tile(7, 1);
  assert.ok(tile(0, 1).includes('3/7/1'), 'column 0 uses column 7 as its left neighbour');
  assert.ok(tile(7, 1).includes('3/0/1'), 'column 7 uses column 0 as its right neighbour');
});
