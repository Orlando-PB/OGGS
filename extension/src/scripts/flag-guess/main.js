// Draw the flag: a paint board (app/) over GeoGuessr's guess map, through core/board.js. Paint
// the flag and the board finds the country with the closest flag. Then the board goes and
// GeoGuessr's own map comes back with the rest of the world greyed out, so the guess is made
// as normal: GeoGuessr's pin, its Guess button, and the round timer guessing a pin left down.
// With "guess must go inside" on, a pin outside the country comes off again and Guess is held.
(() => {
  const ggs = globalThis.__ggs;
  const MAX_W = 620;
  // Pieces under this share of the biggest are left out of the first view, so France opens on
  // France, not on the ocean between Guiana and Réunion. They're still in play.
  const VIEW_PIECE = 0.25;
  const STYLES = {
    mask: { fillColor: '#dee2e6', fillOpacity: 0.94, strokeWeight: 0, zIndex: 2, clickable: false },
    outline: { strokeColor: '#1c1a2e', strokeWeight: 2, strokeOpacity: 0.9, zIndex: 3, clickable: false },
  };

  function start(cfg) {
    // the matched country, for this round: { code, name, round }
    let country = null;
    let polys = null;
    let mapCtx = null;

    function showCountry(ctx, geo) {
      // in-country/rows.js loads after this file, so it's read here, not at load
      const { shapeOf, area, wrap } = ggs.countryRows;
      polys = geo[country.code];
      if (!polys || !ctx.map) return;
      const all = shapeOf(polys).bounds;
      const layer = new ctx.gm.Data();
      layer.addGeoJson({
        type: 'FeatureCollection',
        features: ggs.aid.countryMask(polys, (all.west + all.east) / 2),
      });
      layer.setStyle(f => STYLES[f.getProperty('kind')]);
      ctx.add(layer);
      const biggest = Math.max(...polys.map(([outer]) => area(outer)));
      const b = shapeOf(polys.filter(([outer]) => area(outer) >= VIEW_PIECE * biggest)).bounds;
      ctx.map.fitBounds({ south: b.south, north: b.north, west: wrap(b.west), east: wrap(b.east) }, 10);
      ctx.note(matchNote());
    }
    const matchNote = () => `${country.name}, ${country.score}% match`;

    function matched(d) {
      country = { code: d.code, name: d.name, score: d.score, round: ggs.game.roundKey() };
      board.showMap();
      const ctx = mapCtx;
      ggs.aid.loadGeo().then(
        geo => {
          if (ctx && country?.round === ggs.game.roundKey()) showCountry(ctx, geo);
        },
        () => ctx?.status("Couldn't load the country outlines"),
      );
    }

    const outside = latLng => polys && !ggs.aid.inCountry(polys, latLng);
    const warn = ctx => ctx.note(`Guess inside ${country.name}!`);

    const map = ggs
      .aid('flag-guess', {
        usesLocation: false,
        attach(ctx) {
          mapCtx = ctx;
        },
        round() {
          country = polys = null;
        },
        click(latLng, ctx) {
          if (!country || !polys) return;
          if (!ctx.cfg.forceInside || !outside({ lat: latLng.lat(), lng: latLng.lng() })) {
            ctx.note(matchNote());
            return;
          }
          // wait until GeoGuessr has placed the pin
          setTimeout(() => ggs.maps.clearGuess());
          warn(ctx);
        },
        beforeGuess(ctx) {
          if (!country || !ctx.cfg.forceInside) return null;
          const pin = ggs.maps.lastGuess();
          if (pin && !outside(pin)) return null;
          warn(ctx);
          return false;
        },
      })
      .start(cfg);

    const board = ggs.board({
      id: 'flag-guess',
      // the round's spot, for the AI setting's round lift (match.js)
      answer: true,
      app: 'src/scripts/flag-guess/app/index.html',
      size: (roomW, roomH, boardH) => {
        const w = Math.min(MAX_W, roomW);
        return { w, h: Math.min(boardH || w * 0.9, roomH) };
      },
      onMessage(d) {
        if (d.ggs === 'country' && typeof d.code === 'string') matched(d);
      },
    });
    board.post({ ggs: 'ai', on: cfg.ai !== false });

    return {
      update(next) {
        if ((next.ai !== false) !== (cfg.ai !== false)) board.post({ ggs: 'ai', on: next.ai !== false });
        cfg = next;
        map.update(next);
      },
      stop() {
        map.stop();
        board.stop();
      },
    };
  }

  ggs.scripts['flag-guess'] = { start };
})();
