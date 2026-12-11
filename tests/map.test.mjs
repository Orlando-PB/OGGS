// Different map's board maths (extension/src/scripts/different-map/app/): a click on the old
// world has to land where that crust is today, and every projection has to undo itself.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import { inflateSync } from 'node:zlib';

const APP = new URL('../extension/src/scripts/different-map/app/', import.meta.url);
const ctx = vm.createContext({ Math });
for (const f of ['plates.js', 'projections.js']) vm.runInContext(readFileSync(new URL(f, APP), 'utf8'), ctx);
const { plates, projections } = ctx;

// The raster PNG as build.mjs writes it: 8-bit RGB, every row filter 0.
function readRaster(file, w, h) {
  const buf = readFileSync(new URL(`maps/${file}`, APP));
  const idat = [];
  for (let at = 8; at < buf.length; ) {
    const len = buf.readUInt32BE(at);
    if (buf.toString('ascii', at + 4, at + 8) === 'IDAT') idat.push(buf.subarray(at + 8, at + 8 + len));
    at += len + 12;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const ids = new Uint16Array(w * h);
  for (let y = 0; y < h; y++) {
    const row = y * (w * 3 + 1);
    assert.equal(raw[row], 0, 'raster row filter');
    for (let x = 0; x < w; x++) ids[y * w + x] = raw[row + 1 + x * 3] + raw[row + 2 + x * 3] * 256;
  }
  return ids;
}

function loadMap(id) {
  const data = JSON.parse(readFileSync(new URL(`maps/${id}.json`, APP), 'utf8'));
  const { w, h } = data.raster;
  return {
    ...data,
    w,
    h,
    ids: readRaster(data.raster.src, w, h),
    plates: data.plates.map(([, plng, plat, a]) => plates.matrix(plng, plat, a)),
  };
}

const km = (a, b) => {
  const r = Math.PI / 180;
  const d =
    Math.sin(a.lat * r) * Math.sin(b.lat * r) +
    Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.cos((a.lng - b.lng) * r);
  return Math.acos(Math.min(1, d)) * 6371;
};

test('different map: a spot on Pangea turns back to where that land is today', () => {
  const map = loadMap('pangea');
  // where GPlates' own service puts these at 200 Ma (MULLER2019): today -> then
  const cases = [
    ['Recife', { lng: -35, lat: -8 }, [-10.9588, -24.6601]],
    ['Germany', { lng: 10, lat: 52 }, [16.1856, 21.4902]],
    ['India', { lng: 78, lat: 22 }, [38.2101, -49.3859]],
  ];
  for (const [name, now, then] of cases) {
    const got = plates.today(map, then);
    assert.ok(km(got, now) < 5, `${name} came back ${km(got, now).toFixed(0)} km off`);
  }
});

test('different map: every projection undoes itself', () => {
  for (const [name, p] of Object.entries(projections)) {
    for (const l of [-3, -1.2, 0, 0.7, 3]) {
      for (const t of [-1.4, -0.6, 0, 0.3, 1.4]) {
        const [x, y] = p.forward(l, t);
        const back = p.inverse(x, y);
        assert.ok(Math.abs(back[0] - l) < 1e-9 && Math.abs(back[1] - t) < 1e-9, `${name} at ${l}, ${t}`);
      }
    }
  }
});
