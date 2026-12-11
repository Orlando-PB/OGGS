// Different map's board maths (extension/src/scripts/different-map/app/): a click on the old
// world has to land where that crust is today, the projection has to undo itself, and the
// popup's era slider has to match the eras built.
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

function loadMap(file) {
  const data = JSON.parse(readFileSync(new URL(`maps/${file}.json`, APP), 'utf8'));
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

test('different map: a spot on an old map turns back to where that land is today', () => {
  // where GPlates' own service puts these (MULLER2022): file, today, then
  const cases = [
    ['200', 'Recife', { lng: -35, lat: -8 }, [-9.5747, -18.345]],
    ['200', 'Germany', { lng: 10, lat: 52 }, [18.5687, 27.2791]],
    ['200', 'India', { lng: 78, lat: 22 }, [34.966, -44.7126]],
    ['1000', 'Recife', { lng: -35, lat: -8 }, [47.8182, 17.3634]],
    ['1000', 'Australia', { lng: 134, lat: -25 }, [-141.382, -60.8182]],
    ['0', 'Recife', { lng: -35, lat: -8 }, [-35, -8]],
  ];
  for (const [file, name, now, then] of cases) {
    const got = plates.today(loadMap(file), then);
    assert.ok(km(got, now) < 5, `${name} at ${file} Ma came back ${km(got, now).toFixed(0)} km off`);
  }
});

test('different map: Equal Earth undoes itself', () => {
  const p = projections.equalEarth(30);
  for (const lng of [-149, -60, 0, 8, 45, 120, 209]) {
    for (const lat of [-80, -30, 0, 20, 85]) {
      const back = p.inverse(...p.forward(lng, lat));
      const dl = ((back[0] - lng + 540) % 360) - 180;
      assert.ok(Math.abs(dl) < 1e-6 && Math.abs(back[1] - lat) < 1e-6, `at ${lng}, ${lat}`);
    }
  }
});

test('different map: the popup slider has one stop per era, with the same names', () => {
  const eras = JSON.parse(readFileSync(new URL('maps/eras.json', APP), 'utf8'));
  const page = vm.createContext({});
  page.globalThis = page;
  page.__ggs = { registry: [] };
  vm.runInContext(readFileSync(new URL('../meta.js', APP), 'utf8'), page);
  const era = page.__ggs.registry[0].options.find(o => o.key === 'era');
  assert.deepEqual(
    [...era.steps],
    eras.map(e => e.label),
  );
  assert.equal(era.max - era.min + 1, eras.length);
  assert.equal(eras[era.default].t, 200, 'Pangea by default');
});
