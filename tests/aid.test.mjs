// core/aid.js: map aids drawing on the guess map, and the guess presses they hold back.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CORE, fakeGoogle, fakeMaps, makePage, plain, read } from './page.mjs';

// A page with a fake game: each round is a key and a real location.
function aidPage() {
  const geo = JSON.parse(read('extension/src/scripts/draw-guess/app/data/geo.json'));
  const page = makePage({ fetch: url => (url.endsWith('geo.json') ? geo : {}) });
  page.load(...CORE);
  page.ggs.extBase = 'https://ext/';
  const maps = fakeMaps(page);
  const round = { key: 'G|1', loc: { lat: 51.5, lng: -0.12 }, guessed: false };
  page.ggs.game = {
    roundKey: () => round.key,
    guessed: () => round.guessed,
    roundLocation: async () => round.loc,
    whyNoRound: () => '',
    context: () => ({ token: 'G' }),
  };
  page.load('src/core/geo.js', 'src/core/aid.js');
  const google = fakeGoogle(page);
  return { page, maps, round, google, ggs: page.ggs };
}

test('Show area: a small circle and its ring never show at once, and they swap as soon as the zoom changes', async () => {
  const { page, maps, google, ggs } = aidPage();
  const aid = ggs.aid('t', { shapes: ctx => [{ type: 'Circle', center: ctx.loc, radius: 50_000 }] });
  aid.start({});
  await page.tick(1000);
  for (let zoom = 1; zoom <= 14; zoom++) {
    maps.state.zoom = zoom;
    // no waiting for the next tick
    google.fire('zoom_changed');
    const circles = google.shown('Circle').length;
    const rings = google.shown('Marker').length;
    assert.equal(circles + rings, 1, `zoom ${zoom}: ${circles} circles, ${rings} rings`);
  }
  maps.state.zoom = 2;
  google.fire('zoom_changed');
  assert.deepEqual([google.shown('Circle').length, google.shown('Marker').length], [0, 1]);
  maps.state.zoom = 12;
  google.fire('zoom_changed');
  assert.deepEqual([google.shown('Circle').length, google.shown('Marker').length], [1, 0]);
});

// Lying hints: a lie must leave the real location out, or the truth is told instead.
async function playRounds(radius, n = 12) {
  const { page, round, google, ggs } = aidPage();
  const seen = [];
  const aid = ggs.aid('t', {
    lies: true,
    shapes: ctx => [{ type: 'Circle', center: ctx.loc, radius }],
  });
  aid.start({});
  for (let i = 0; i < n; i++) {
    round.key = `G|${i}`;
    round.loc = { lat: -40 + i * 7, lng: -170 + i * 29 };
    await page.tick(3000);
    const [c] = google.shown('Circle');
    seen.push({
      real: { ...round.loc },
      center: { ...c.center },
      covers: ggs.aid.covers([{ type: 'Circle', center: c.center, radius }], round.loc),
    });
  }
  return seen;
}

test('Terrible hints: a lie never covers the real location', async () => {
  const seen = await playRounds(300_000);
  const lies = seen.filter(s => s.center.lat !== s.real.lat || s.center.lng !== s.real.lng);
  assert.ok(lies.length > 0, 'some rounds lie');
  assert.ok(lies.length < seen.length, 'some rounds tell the truth');
  for (const s of seen) {
    const lying = lies.includes(s);
    assert.equal(
      s.covers,
      !lying,
      `a ${lying ? 'lie' : 'truth'} that ${s.covers ? 'covers' : 'misses'} the answer`,
    );
  }
});

test('Terrible hints: when every lie would cover the answer, the truth is told', async () => {
  // a circle bigger than the world covers everything
  for (const s of await playRounds(25_000_000, 6)) {
    assert.ok(s.covers);
    assert.deepEqual(s.center, s.real);
  }
});

test('a beforeGuess hook that throws holds back one press, then lets the player guess', async () => {
  const { page, maps, ggs } = aidPage();
  ggs
    .aid('t', {
      usesLocation: false,
      beforeGuess: () => {
        throw new Error('boom');
      },
    })
    .start({});
  await page.tick(500);
  assert.equal(page.dispatch('click', { target: maps.button }).stopped, true);
  assert.equal(page.dispatch('click', { target: maps.button }).stopped, false);
});

test('a hook that blocks the guess holds it back and says so to the boards', async () => {
  const { page, maps, ggs } = aidPage();
  ggs.aid('t', { usesLocation: false, beforeGuess: () => false }).start({});
  await page.tick(500);
  const t = page.now();
  assert.equal(page.dispatch('click', { target: maps.button }).stopped, true);
  assert.ok(ggs.aid.heldSince(t));
});

test('a hook that moves the guess puts the pin there, then presses Guess itself', async () => {
  const { page, maps, ggs } = aidPage();
  ggs.aid('t', { usesLocation: false, beforeGuess: () => ({ lat: 10, lng: 20 }) }).start({});
  await page.tick(500);
  assert.equal(page.dispatch('click', { target: maps.button }).stopped, true);
  await page.tick(200);
  assert.deepEqual({ ...maps.state.pin }, { lat: 10, lng: 20 });
  assert.equal(maps.state.presses, 1);
});

test('held Space repeats are swallowed, so they cannot slip past a hook', async () => {
  const { page, maps, ggs } = aidPage();
  ggs.aid('t', { usesLocation: false, beforeGuess: () => null }).start({});
  await page.tick(500);
  maps.state.pin = { lat: 1, lng: 1 };
  assert.equal(page.dispatch('keydown', { code: 'Space', repeat: true }).stopped, true);
});

test('shift-click is "remove the pin", not a new pin', async () => {
  const { page, google, ggs } = aidPage();
  const calls = [];
  ggs
    .aid('t', {
      usesLocation: false,
      click: () => calls.push('click'),
      unpin: () => calls.push('unpin'),
    })
    .start({});
  await page.tick(500);
  google.fire('click', { latLng: {}, domEvent: { shiftKey: true } });
  google.fire('click', { latLng: {}, domEvent: { shiftKey: false } });
  assert.deepEqual(calls, ['unpin', 'click']);
});

test('stopping an aid takes its shapes off the map', async () => {
  const { page, google, ggs } = aidPage();
  const aid = ggs.aid('t', { shapes: ctx => [{ type: 'Circle', center: ctx.loc, radius: 5e6 }] }).start({});
  await page.tick(2000);
  assert.ok(google.shown().length > 0);
  aid.stop();
  assert.equal(google.shown().length, 0);
});

// Scripts whose pins aren't where GeoGuessr's pin is (core/pins.js). The round timer running out
// guesses wherever GeoGuessr's own pin is, without pressing Guess, so it has to be on the right
// spot all along, not only once Guess is pressed.
function pinPage(...scripts) {
  const t = aidPage();
  const { page, ggs, google } = t;
  ggs.html = () => {};
  ggs.maps.clearGuess = () => {
    t.maps.state.pin = null;
  };
  Object.assign(ggs.maps.findGuessMap(), { get: () => null, setOptions() {}, fitBounds() {} });
  const gm = page.window.google.maps;
  gm.LatLng = class {
    constructor(lat, lng) {
      this.lat = () => lat;
      this.lng = () => lng;
    }
  };
  gm.OverlayView = class {
    setMap(m) {
      this.map = m;
    }
    getProjection() {
      return null;
    }
  };
  gm.OverlayView.preventMapHitsAndGesturesFrom = () => {};
  t.drawn = [];
  gm.Data = class {
    setMap(m) {
      this.map = m;
    }
    addGeoJson(json) {
      t.drawn.push(json);
    }
    setStyle() {}
  };
  page.load('src/core/pins.js', ...scripts);
  // a player's click: GeoGuessr puts its pin there, then the scripts hear of it
  t.click = (lat, lng) => {
    t.maps.state.pin = { lat, lng };
    google.fire('click', { latLng: new gm.LatLng(lat, lng), domEvent: {} });
  };
  return t;
}

test('Extra guesses: GeoGuessr pin sits on the closest pin, so the timer guesses it too', async () => {
  const { page, maps, ggs, click } = pinPage('src/scripts/guesses/main.js');
  const run = ggs.scripts.guesses.start({ pins: 1 });
  await page.tick(1000);
  click(48.8, 2.3); // Paris, closest to London
  await page.tick(100);
  click(40.4, -3.7); // Madrid, the newest
  await page.tick(2000);
  assert.deepEqual(plain(maps.state.pin), { lat: 48.8, lng: 2.3 });
  // switched off mid-round: back on the newest, so toggling doesn't show the closest
  run.stop();
  assert.deepEqual(plain(maps.state.pin), { lat: 40.4, lng: -3.7 });
});

test('Guess in a country: GeoGuessr pin sits on the world spot, so the timer guesses it too', async () => {
  const { page, maps, ggs, click } = pinPage(
    'src/scripts/in-country/meta.js',
    'src/scripts/in-country/rows.js',
    'src/scripts/in-country/main.js',
  );
  ggs.scripts['in-country'].start({ country: 'AUS', world: false });
  await page.tick(2000);
  click(-25, 120); // the west of Australia: the Americas
  await page.tick(2000);
  const pin = plain(maps.state.pin);
  assert.ok(pin.lng < -30, `pin at ${JSON.stringify(pin)}, not moved to the Americas`);
  // a click outside the country takes the pin off
  click(10, 10);
  await page.tick(500);
  assert.equal(maps.state.pin, null);
});

test('Guess in a country: the squashed continents are one shape each, under the grey', async () => {
  const t = pinPage(
    'src/scripts/radius/continents.js',
    'src/scripts/in-country/meta.js',
    'src/scripts/in-country/rows.js',
    'src/scripts/in-country/main.js',
  );
  t.ggs.scripts['in-country'].start({ country: 'AUS', world: false, continents: true });
  await t.page.tick(2000);
  const kinds = t.drawn.at(-1).features.map(f => f.properties.name ?? f.properties.kind);
  assert.deepEqual(plain(kinds.filter(k => k !== 'mask').sort()), [
    'Africa',
    'Asia',
    'Europe',
    'North America',
    'Oceania',
    'South America',
    'outline',
  ]);
});

test('Guess in a country: its view comes off the Google Map once the guess map has gone', async () => {
  // World mode moves the guess map's Google Map into the results, and a round the timer ended
  // has no Guess press to go by
  const { page, maps, ggs, click } = pinPage(
    'src/scripts/in-country/meta.js',
    'src/scripts/in-country/rows.js',
    'src/scripts/in-country/main.js',
  );
  const made = [];
  const Data = page.window.google.maps.Data;
  page.window.google.maps.Data = class extends Data {
    constructor(o) {
      super();
      this.map = o?.map;
      made.push(this);
    }
  };
  ggs.scripts['in-country'].start({ country: 'AUS', world: false });
  await page.tick(2000);
  click(-25, 120);
  await page.tick(2000);
  const onMap = () => made.filter(d => d.map).length;
  assert.equal(onMap(), 1, 'the country view is up');
  maps.state.map = false;
  await page.tick(400);
  assert.equal(onMap(), 0, 'the country view is off the results');
  // a blink: back in the same round, the view comes back
  maps.state.map = true;
  await page.tick(2000);
  assert.equal(onMap(), 1);
});

test('Guess in a country: its view comes off once guessed, when the results show on the same map', async () => {
  const { page, ggs, click, round } = pinPage(
    'src/scripts/in-country/meta.js',
    'src/scripts/in-country/rows.js',
    'src/scripts/in-country/main.js',
  );
  const made = [];
  const Data = page.window.google.maps.Data;
  page.window.google.maps.Data = class extends Data {
    constructor(o) {
      super();
      this.map = o?.map;
      made.push(this);
    }
  };
  ggs.scripts['in-country'].start({ country: 'AUS', world: false });
  await page.tick(2000);
  click(-25, 120);
  await page.tick(2000);
  const onMap = () => made.filter(d => d.map).length;
  assert.equal(onMap(), 1);
  round.guessed = true;
  await page.tick(400);
  assert.equal(onMap(), 0, 'the grey is off the results');
  // and it doesn't come back later in the same round
  await page.tick(3000);
  assert.equal(onMap(), 0);
});
