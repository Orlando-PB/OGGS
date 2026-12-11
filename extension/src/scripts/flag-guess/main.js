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

  // A flag emoji from an ISO code: two regional letters ('fr'), or for England, Scotland and
  // Wales ('gb-eng') the black flag with tag letters. '' for anything else.
  function flagEmoji(a2) {
    const cp = c => c.codePointAt(0);
    if (/^[a-z]{2}$/.test(a2 ?? '')) return String.fromCodePoint(...[...a2].map(c => 0x1f1e6 + cp(c) - 97));
    if (/^gb-[a-z]{3}$/.test(a2 ?? '')) {
      const tags = [...a2.replace('-', '')].map(c => 0xe0000 + cp(c));
      return String.fromCodePoint(0x1f3f4, ...tags, 0xe007f);
    }
    return '';
  }

  function start(cfg) {
    // the matched country, for this round: { code, name, round }
    let country = null;
    let polys = null;
    let mapCtx = null;
    // The grey over the rest of the world. Only on the map while guessing (between attach()
    // and its cleanup), so the results map is left plain.
    let mask = null;
    let attachedTo = null;

    function showCountry(ctx, geo) {
      // in-country/rows.js loads after this file, so it's read here, not at load
      const { shapeOf, area, wrap } = ggs.countryRows;
      polys = geo[country.code];
      if (!polys || !ctx.map) return;
      const all = shapeOf(polys).bounds;
      mask = new ctx.gm.Data();
      mask.addGeoJson({
        type: 'FeatureCollection',
        features: ggs.aid.countryMask(polys, (all.west + all.east) / 2),
      });
      mask.setStyle(f => STYLES[f.getProperty('kind')]);
      mask.setMap(attachedTo);
      const biggest = Math.max(...polys.map(([outer]) => area(outer)));
      const b = shapeOf(polys.filter(([outer]) => area(outer) >= VIEW_PIECE * biggest)).bounds;
      ctx.map.fitBounds({ south: b.south, north: b.north, west: wrap(b.west), east: wrap(b.east) }, 10);
      showMatch(ctx);
    }
    // The painting, the matched flag's emoji and the match, in the map's corner.
    const showMatch = ctx =>
      ctx.note(`${flagEmoji(country.a2)} ${country.name}, ${country.score}% match`.trim(), country.painting);

    function matched(d) {
      country = {
        code: d.code,
        name: d.name,
        score: d.score,
        a2: d.a2,
        // only a PNG data URL goes into the page as a picture
        painting: /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(d.painting) ? d.painting : null,
        round: ggs.game.roundKey(),
      };
      board.showMap();
      const ctx = mapCtx;
      ggs.aid.loadGeo().then(
        geo => {
          if (ctx && attachedTo && country?.round === ggs.game.roundKey()) showCountry(ctx, geo);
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
          attachedTo = ctx.map;
          mask?.setMap(attachedTo);
          return () => {
            attachedTo = null;
            mask?.setMap(null);
          };
        },
        round() {
          mask?.setMap(null);
          country = polys = mask = null;
        },
        // after the guess the match note goes too
        away(ctx) {
          if (ggs.game.guessed()) ctx.note('');
        },
        click(latLng, ctx) {
          if (!country || !polys) return;
          if (!ctx.cfg.forceInside || !outside({ lat: latLng.lat(), lng: latLng.lng() })) {
            showMatch(ctx);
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
