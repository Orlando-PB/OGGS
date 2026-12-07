// Extra guesses: every click on the guess map leaves a pin that looks just like GeoGuessr's own
// (core/pins.js, with the original hidden), so you can't tell which is the guess. GeoGuessr's
// hidden pin sits on the newest pin until the round's location is known, then on the pin closest
// to it, so the round timer running out guesses the same pin as Guess. Stopping mid-round (Chaos
// mode) puts it back on the newest pin, so toggling can't show which pin is closest. Click a pin
// to take it back, or shift-click the map to take back the newest. With all pins down, a click
// moves the oldest.
(() => {
  const ggs = globalThis.__ggs;
  const COUNTS = [2, 3, 4, 5, 6, 8, 10, Infinity]; // by the Pins slider
  const most = cfg => COUNTS[cfg.pins] ?? 3;
  const show = ctx => {
    const max = most(ctx.cfg);
    const n = ctx.pins.length;
    ctx.note(!n ? '' : max < Infinity ? `${n} of ${max} pins` : `${n} pin${n > 1 ? 's' : ''}`);
  };

  const spot = pin => ({ lat: pin.getPosition().lat(), lng: pin.getPosition().lng() });

  function closest({ loc, pins }) {
    if (!loc || !pins) return null;
    return pins.map(spot).sort((a, b) => ggs.aid.distance(a, loc) - ggs.aid.distance(b, loc))[0] ?? null;
  }

  // Where GeoGuessr's hidden pin belongs: the closest pin once the round's location is known,
  // the newest before that. So the round timer running out guesses the same pin as Guess does.
  const target = ctx => closest(ctx) ?? (ctx.pins.length ? spot(ctx.pins.at(-1)) : null);
  const same = (a, b) => a?.lat === b?.lat && a?.lng === b?.lng;

  // Puts GeoGuessr's hidden pin on `to`, or takes it off with none, so a pin taken back is never
  // still the guess. ctx.at is where it is now.
  function moveReal(ctx, to) {
    if (same(to, ctx.at)) return;
    try {
      if (to) ggs.maps.placeGuess(to.lat, to.lng, { pan: false });
      else ggs.maps.clearGuess();
      ctx.at = to;
    } catch (err) {
      ggs.log('could not move the guess', err);
      ctx.note("Couldn't move the guess. Please tell Orlando");
    }
  }

  // Not while a new pin is still being copied: the copy is measured from GeoGuessr's pin.
  function follow(ctx) {
    if (!ctx.copying) moveReal(ctx, target(ctx));
  }

  function removePin(ctx, pin) {
    ctx.remove(pin);
    ctx.pins = ctx.pins.filter(p => p !== pin);
    show(ctx);
  }

  function addPin(ctx, latLng) {
    ctx.copying++;
    const pin = ctx.add(
      ggs.pins.make(ctx, latLng, {
        onClick() {
          removePin(ctx, pin);
          follow(ctx);
        },
        onCopied() {
          ctx.copying--;
          follow(ctx);
        },
      }),
    );
    ctx.pins.push(pin);
  }

  ggs.scripts.guesses = ggs.aid('guesses', {
    css: ggs.pins.HIDE_CSS,
    round(ctx) {
      ctx.pins = [];
      ctx.copying = 0;
      ctx.at = ggs.maps.lastGuess();
      if (ctx.at) addPin(ctx, new ctx.gm.LatLng(ctx.at.lat, ctx.at.lng));
      show(ctx);
    },
    // The Pins slider turned down: the newest pins go until there are few enough. The round's
    // location can turn up after the pins went down, so the hidden pin is checked every tick.
    tick(ctx) {
      if (ctx.pins.length > most(ctx.cfg)) {
        while (ctx.pins.length > most(ctx.cfg)) ctx.remove(ctx.pins.pop());
        show(ctx);
      }
      follow(ctx);
    },
    click(latLng, ctx) {
      // GeoGuessr puts its pin on every click
      ctx.at = { lat: latLng.lat(), lng: latLng.lng() };
      // full: the oldest pin makes way
      if (ctx.pins.length >= most(ctx.cfg)) ctx.remove(ctx.pins.shift());
      addPin(ctx, latLng);
      show(ctx);
    },
    // GeoGuessr has taken its pin off, so the newest of ours goes with it. The best pin left
    // becomes the guess once GeoGuessr is done with the click.
    unpin(ctx) {
      ctx.at = null;
      const pin = ctx.pins.at(-1);
      if (!pin) return;
      removePin(ctx, pin);
      if (ctx.pins.length) setTimeout(() => follow(ctx));
    },
    // Without the location yet, the first press is held so the player knows the guess would be
    // their last pin, not the closest. The next press goes through as it is.
    beforeGuess(ctx) {
      if (ctx.loc || ctx.pins.length < 2) return closest(ctx);
      const round = ggs.game.roundKey();
      if (ctx.heldIn === round) return null;
      ctx.heldIn = round;
      ctx.note('Still finding the round, press Guess again to use your last pin');
      return false;
    },
    // Switched off mid-round (Chaos mode): back on the newest pin, so toggling can't show which
    // pin is closest.
    stop(ctx) {
      const newest = ctx.pins?.at(-1);
      if (newest && ggs.maps.findGuessMap() && !ggs.game.guessed()) moveReal(ctx, spot(newest));
    },
  });
})();
