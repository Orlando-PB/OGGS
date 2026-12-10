// Guess in a country: the guess map shows one country (draw-guess's geo.json outlines) with the
// rest of the world greyed out, and the whole world squashed into it. Rows of the country map to
// rows of the world (north to south), and along each row the country's land, gaps skipped, maps
// to -180..180. So a pin in the west of Australia is a guess in the Americas. Clicks outside the
// country take the pin off again. The player sees a lookalike pin where they clicked (core/pins.js)
// while GeoGuessr's own pin, hidden, sits on the world spot it stands for, so the round timer
// running out guesses that spot too. Once the guess has gone the country view comes off and
// GeoGuessr's pin shows again. Options draw the squashed world's countries, its continents
// (coloured, no borders), or both. If the outlines don't load, it's off for the round.
(() => {
  const ggs = globalThis.__ggs;
  // The world's latitudes that are squashed in: Tierra del Fuego to Greenland.
  const WORLD_S = -56;
  const WORLD_N = 84;
  const MAX_STEP = 1; // degrees: world edges are split this fine before squashing, so they bend
  const GREY = '#dee2e6';
  // country rows, shared with Guess on Jack (rows.js)
  const { mercY, area, shapeOf, row, rowAt, alongRow, wrap } = ggs.countryRows;
  const names = () =>
    Object.fromEntries(
      ggs.registry.find(m => m.id === 'in-country').options[0].choices.map(c => [c.value, c.label]),
    );

  // Square degrees: smaller islands of the squashed world are left out, as clutter.
  const MIN_WORLD_PIECE = 1;

  // A world spot to its place in the country.
  function squash(shape, lat, lng) {
    const t = (Math.min(WORLD_N, Math.max(WORLD_S, lat)) - WORLD_S) / (WORLD_N - WORLD_S);
    return alongRow(rowAt(shape, t), (lng + 180) / 360);
  }

  // A pin in the country to the world spot it stands for. null outside the country.
  function unsquash(shape, lat, lng) {
    const y = mercY(lat);
    const t = (y - shape.y0) / (shape.y1 - shape.y0);
    if (t < 0 || t > 1) return null;
    const { segs, length } = row(shape, y);
    let before = 0;
    for (const x of [lng, lng + 360, lng - 360]) {
      before = 0;
      for (const [a, b] of segs) {
        if (x >= a && x <= b) {
          return { lat: WORLD_S + t * (WORLD_N - WORLD_S), lng: -180 + ((before + x - a) / length) * 360 };
        }
        before += b - a;
      }
    }
    return null;
  }

  // Split long edges so a squashed edge bends with the rows it crosses.
  function densify(ring) {
    const out = [];
    for (let i = 0; i < ring.length; i++) {
      const [x0, y0] = ring[i];
      const [x1, y1] = ring[(i + 1) % ring.length];
      const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) / MAX_STEP));
      for (let k = 0; k < n; k++) out.push([x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n]);
    }
    return out;
  }

  // GeoJSON rings end on their first point.
  const ring = r => [...r, r[0]];

  // The squashed outlines of these land rings, small islands left out.
  function squashedLand(shape, rings) {
    return rings
      .filter(r => area(r) >= MIN_WORLD_PIECE && r.some(([, lat]) => lat > WORLD_S && lat < WORLD_N))
      .map(r =>
        ring(
          densify(r).map(([lng, lat]) => {
            const p = squash(shape, lat, lng);
            return [p.lng, p.lat];
          }),
        ),
      );
  }
  const outers = (geo, code) => geo[code].map(([outer]) => outer);

  // The part of a ring west (or east) of a meridian, with the cut along it. A ring the cut goes
  // in and out of more than once keeps zero-width joins along it, which fill as nothing.
  function cutAt(r, lng, west) {
    const keep = ([x]) => (west ? x <= lng : x >= lng);
    const out = [];
    r.forEach((a, i) => {
      const b = r[(i + 1) % r.length];
      if (keep(a)) out.push(a);
      if (keep(a) !== keep(b)) out.push([lng, a[1] + ((b[1] - a[1]) * (lng - a[0])) / (b[0] - a[0])]);
    });
    return out;
  }

  // Russia and Turkey are split at the Urals and the Bosphorus here, so Siberia isn't coloured as
  // Europe (radius/continents.js puts them in Europe whole).
  const SPLIT = { RUS: 60, TUR: 29 };

  // Russia's pieces past 180 (Chukotka's tip) are wholly at negative longitudes: Asia.
  function splitRings(rings, lng, add) {
    const far = rings.filter(r => r.every(([x]) => x < 0));
    const near = rings.filter(r => !far.includes(r));
    const cut = west => near.map(r => cutAt(r, lng, west)).filter(r => r.length > 2);
    add('Europe', cut(true));
    add('Asia', [...cut(false), ...far]);
  }

  // One shape per continent (radius/continents.js), so the borders inside it don't show.
  function continents(geo, shape) {
    const by = {};
    const add = (name, rings) => {
      by[name] ??= [];
      by[name].push(...rings);
    };
    for (const code of Object.keys(geo)) {
      const name = ggs.CONTINENTS[code];
      if (SPLIT[code]) splitRings(outers(geo, code), SPLIT[code], add);
      else if (name) add(name, outers(geo, code));
    }
    return Object.entries(by).map(([name, rings]) => ({
      type: 'Feature',
      properties: { kind: 'continent', name },
      geometry: { type: 'MultiPolygon', coordinates: squashedLand(shape, rings).map(r => [r]) },
    }));
  }

  // GeoJSON for the map: grey over everything but the country, its outline, and the squashed
  // world (its countries, its continents or both).
  function features(geo, shape, { world, continents: showContinents }) {
    const own = shape.polys;
    // The grey goes right round the world from the country's far side, in steps under 180
    // degrees since Google Maps joins two points the short way. A hair at the far side is left.
    const b = shape.bounds;
    const c = (b.west + b.east) / 2;
    const sea = [-179.9, -90, 0, 90, 179.9]
      .map(d => [wrap(c + d), 85])
      .concat([179.9, 90, 0, -90, -179.9].map(d => [wrap(c + d), -85]));
    sea.push(sea[0]);
    const out = [
      {
        type: 'Feature',
        properties: { kind: 'mask' },
        geometry: { type: 'Polygon', coordinates: [sea, ...own.map(([outer]) => ring(outer))] },
      },
      // the country's own holes (lakes, Lesotho) stay grey
      ...own.flatMap(([, ...holes]) =>
        holes.map(h => ({
          type: 'Feature',
          properties: { kind: 'mask' },
          geometry: { type: 'Polygon', coordinates: [ring(h)] },
        })),
      ),
      {
        type: 'Feature',
        properties: { kind: 'outline' },
        geometry: { type: 'MultiLineString', coordinates: own.flat().map(ring) },
      },
    ];
    if (showContinents) out.push(...continents(geo, shape));
    if (world) {
      const land = squashedLand(
        shape,
        Object.keys(geo).flatMap(code => outers(geo, code)),
      );
      out.push({
        type: 'Feature',
        properties: { kind: 'world' },
        geometry: { type: 'MultiPolygon', coordinates: land.map(r => [r]) },
      });
    }
    return { type: 'FeatureCollection', features: out };
  }

  // The grey goes over the squashed world, which hides where a squashed shape jumps a gap
  // between two parts of the country (a bay, the strait to Tasmania).
  const STYLES = {
    world: {
      fillColor: '#ffffff',
      fillOpacity: 0.45,
      strokeColor: '#1c1a2e',
      strokeWeight: 1,
      strokeOpacity: 0.55,
      zIndex: 1,
    },
    continent: { fillOpacity: 0.5, strokeWeight: 0, zIndex: 0 },
    mask: { fillColor: GREY, fillOpacity: 0.94, strokeWeight: 0, zIndex: 2 },
    outline: { strokeColor: '#1c1a2e', strokeWeight: 2, strokeOpacity: 0.9, zIndex: 3 },
  };

  const CONTINENT_COLOURS = {
    Europe: '#4c6ef5',
    Asia: '#f59f00',
    Africa: '#e8590c',
    'North America': '#2f9e44',
    'South America': '#ae3ec9',
    Oceania: '#1098ad',
  };
  function style(f, cfg) {
    const kind = f.getProperty('kind');
    const own = { ...STYLES[kind], clickable: false };
    if (kind === 'continent') own.fillColor = CONTINENT_COLOURS[f.getProperty('name')];
    // the countries' white would wash out the continents' colours under it
    if (kind === 'world' && cfg.continents) own.fillOpacity = 0;
    return own;
  }

  const shapes = new Map(); // code -> shape
  const shape = (geo, code) => shapes.get(code) ?? shapes.set(code, shapeOf(geo[code])).get(code);

  // Random each round: a country at least this many square degrees (no Vatican), the same one
  // for everyone in the round and after a reload.
  const MIN_RANDOM_AREA = 20;
  let big = null;
  function countryFor(geo, cfg) {
    if (cfg.country !== 'random') return geo[cfg.country] ? cfg.country : 'AUS';
    big ??= Object.keys(geo)
      .sort()
      .filter(c => {
        const b = shape(geo, c).bounds;
        return (b.east - b.west) * (b.north - b.south) >= MIN_RANDOM_AREA;
      });
    const r = ggs.aid.seeded(`in-country|${ggs.game.context()?.token}|${ggs.game.roundKey()}`)();
    return big[Math.floor(r * big.length)];
  }

  function drawCountry(ctx, geo, want) {
    const code = countryFor(geo, ctx.cfg);
    const s = shape(geo, code);
    ctx.layer?.setMap(null);
    ctx.layer = new ctx.gm.Data({ map: ctx.map });
    ctx.layer.addGeoJson(features(geo, s, ctx.cfg));
    ctx.layer.setStyle(f => style(f, ctx.cfg));
    const b = s.bounds;
    const padLat = (b.north - b.south) * 0.6;
    const padLng = (b.east - b.west) * 0.6;
    ctx.map.setOptions({
      restriction: {
        strictBounds: false,
        latLngBounds: {
          south: Math.max(-85, b.south - padLat),
          north: Math.min(85, b.north + padLat),
          west: wrap(b.west - padLng),
          east: wrap(b.east + padLng),
        },
      },
    });
    ctx.map.fitBounds({ south: b.south, north: b.north, west: wrap(b.west), east: wrap(b.east) }, 10);
    ctx.code = code;
    ctx.shape = s;
    ctx.drawn = want;
  }

  // The guess went out on the real world map, so the country view comes off.
  function leave(ctx) {
    ctx.guessed = true;
    dropPin(ctx);
    ctx.layer?.setMap(null);
    ctx.map.setOptions({ restriction: null });
  }

  // The lookalike pin, with GeoGuessr's own hidden while it's up.
  function dropPin(ctx) {
    if (ctx.shown) ctx.remove(ctx.shown);
    ctx.shown = null;
    ctx.hide?.remove();
  }

  // GeoGuessr's pin is on the click for now. It moves to the world spot once it's been copied,
  // unless another click came first. Shown again (copy false) when the guess map is back
  // after a blink, with GeoGuessr's pin already on the world spot.
  function showPin(ctx, latLng, p, copy = true) {
    dropPin(ctx);
    document.head.append(ctx.hide);
    ctx.clicked = latLng;
    const shown = ctx.add(
      ggs.pins.make(ctx, latLng, {
        copy,
        onCopied() {
          if (ctx.shown === shown && ctx.pin === p) moveReal(p);
        },
      }),
    );
    ctx.shown = shown;
  }

  function moveReal(p) {
    try {
      ggs.maps.placeGuess(p.lat, p.lng, { pan: false });
    } catch (err) {
      // Guess still moves it (beforeGuess), only the timer would guess the country spot.
      ggs.log('could not move the guess', err);
    }
  }

  // Tried once a round, so a failed load isn't fetched again every tick.
  function loadFailed(ctx) {
    ctx.failedIn = ggs.game.roundKey();
    ctx.note("Couldn't load the country outlines, Guess in a country is off this round");
    ctx.status("Couldn't load the country outlines");
  }

  ggs.scripts['in-country'] = ggs.aid('in-country', {
    usesLocation: false,
    attach(ctx) {
      const map = ctx.map;
      const before = { restriction: map.get('restriction') ?? null };
      ctx.drawn = '';
      ctx.hide ??= Object.assign(document.createElement('style'), { textContent: ggs.pins.HIDE_CSS });
      if (ctx.pin && !ctx.guessed) showPin(ctx, ctx.clicked, ctx.pin, false);
      return () => {
        ctx.layer?.setMap(null);
        ctx.layer = null;
        map.setOptions(before);
      };
    },
    round(ctx) {
      // the lookalike went with the round's other overlays
      ctx.shown = null;
      ctx.hide?.remove();
      ctx.pin = null;
      ctx.drawn = '';
      ctx.guessed = false;
      // switched on mid-round: a pin already down may be anywhere, so it comes off
      if (!ctx.cleared) {
        ctx.cleared = true;
        ggs.maps.clearGuess();
      }
    },
    tick(ctx) {
      if (!ctx.guessed && ctx.shape && ggs.game.guessed()) leave(ctx);
      const want = `${ggs.game.roundKey()}|${ctx.cfg.country}|${ctx.cfg.world}|${ctx.cfg.continents}`;
      if (ctx.guessed || ctx.drawn === want || ctx.loading || ctx.failedIn === ggs.game.roundKey()) return;
      ctx.loading = true;
      ggs.aid.loadGeo().then(
        geo => {
          ctx.loading = false;
          if (!ctx.guessed && ctx.map) drawCountry(ctx, geo, want);
        },
        () => {
          ctx.loading = false;
          loadFailed(ctx);
        },
      );
    },
    click(latLng, ctx) {
      if (!ctx.shape || ctx.guessed) return;
      const lat = latLng.lat();
      const lng = latLng.lng();
      const p = unsquash(ctx.shape, lat, lng);
      ctx.pin = p;
      if (p) {
        showPin(ctx, latLng, p);
        return ctx.note('');
      }
      dropPin(ctx);
      // wait until GeoGuessr has placed the pin
      setTimeout(() => ggs.maps.clearGuess());
      ctx.note(`Guess inside ${names()[ctx.code] ?? ctx.code}!`);
      clearTimeout(ctx.noteTimer);
      ctx.noteTimer = setTimeout(() => ctx.note(''), 2000);
    },
    // The guess map left the screen (the round is over, or it blinked): its Google Map may be
    // showing the results now, so the country view (attach's cleanup) and the lookalike go.
    away: dropPin,
    unpin(ctx) {
      ctx.pin = null;
      dropPin(ctx);
    },
    beforeGuess(ctx) {
      if (!ctx.shape) return null;
      if (!ctx.pin) {
        ctx.note(`Put a pin inside ${names()[ctx.code] ?? ctx.code}`);
        return false;
      }
      // Moved here too, in case Guess beats the copy. The view stays until the guess has really
      // gone (another script can hold it back).
      return ctx.pin;
    },
    stop(ctx) {
      clearTimeout(ctx.noteTimer);
      // the country view goes, so a pin it placed would make no sense on the world map
      if (ctx.pin && !ctx.guessed) ggs.maps.clearGuess();
      ctx.hide?.remove();
    },
  });
})();
