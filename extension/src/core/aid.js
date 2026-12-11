// Map aids: scripts that work on the guess map during a round. One loop per script tracks
// the guess map, the round and its real location, and calls the script's hooks.
//   ggs.aid(id, hooks) -> { start(cfg) } for ggs.scripts. All hooks are optional.
//     shapes(ctx) -> [{ type: 'Polygon' | 'Polyline' | 'Circle' | 'Marker', ...options }], or a
//       Promise of that. Drawn once the location is known, redrawn when the round or settings change.
//     round(ctx): a new round started. Shapes and ctx.add() overlays are already cleared.
//     attach(ctx) -> cleanup?: a guess map was found. GeoGuessr can make a new one mid-game.
//     tick(ctx): every 300 ms while there's a guess map.
//     click(latLng, ctx): the player clicked the guess map (not our own placeGuess).
//     unpin(ctx): the player shift-clicked the guess map, which GeoGuessr takes as "remove the pin".
//     beforeGuess(ctx) -> { lat, lng } | false | null: Guess was pressed. A point moves the guess
//       there first, false stops it. ctx.loc may still be null.
//     usesLocation: false when the script doesn't need the round's location, so it isn't fetched.
//     css: a stylesheet added while the script runs.
//     colour: the shapes' colour, or (ctx) -> colour. The note then shows the script's name on
//       it, so hints drawn together can be told apart. A lie looks just like the truth.
//     name(ctx): the name on that note, when it isn't the script's own.
//     lies: true for a 50% chance each round that ctx.loc is a made-up spot (Lying hints).
//       Settings with `lies` (as Chaos mode's have) do the same.
//     away(ctx): the guess map left the screen (the round is over, or it blinked) or the player
//       has guessed. attach()'s cleanup has run; attach() runs again when it's back. Anything
//       that should only show while guessing (a mask over the map) goes in attach(), since
//       shapes and ctx.add() overlays stay on for the results.
//     stop(ctx): the script is about to stop. Its overlays are still on the map.
// ctx: { cfg, map, loc (null until known), gm, rand(), pick(), add(spec), remove(overlay),
//   note(text, { pics, extra }), status(text) }. rand() is a stream seeded by loc. pick() is
//   seeded by the real round, so it's the same whether lying or not. note() puts a badge on the
//   map ('' hides it); pics (image URLs) before the text and extra words after it show only
//   while the map is big enough.
// ggs.aid.hints[id] = { shapes(ctx), random(rand) -> cfg } lists the hint scripts for Lying
// hints to pick from. ggs.aid also carries geo.js's geometry helpers (ggs.aid.distance etc).
// The location is only used to draw an area it's inside, a distance, or to pick between the
// player's own pins. It's never drawn itself.
(() => {
  const ggs = globalThis.__ggs;
  const { seeded, covers, loadGeo } = ggs.geo;
  const RING_PX = 9;
  // Not clickable, so clicks still reach the map to place the guess.
  const STYLE = {
    strokeColor: '#2b8a3e',
    strokeOpacity: 0.9,
    strokeWeight: 2,
    fillColor: '#40c057',
    fillOpacity: 0.3,
    clickable: false,
    zIndex: 1,
  };
  // Notes from every script stack at the top middle of the map, clear of GeoGuessr's zoom
  // buttons. A note's `more` part (pictures before the text, words after it) folds away while
  // the map is small, and opens smoothly as it grows on hover.
  const NOTES_CSS = `
    [data-ggs-notes] { position: absolute; top: 8px; left: 0; right: 0; z-index: 10; display: flex;
      flex-direction: column; align-items: center; gap: 6px; pointer-events: none;
      container-type: inline-size; }
    [data-ggs-note] { display: flex; align-items: center; padding: 4px 9px; border-radius: 6px;
      background: ${ggs.PAPER}; color: ${ggs.INK}; border: 1px solid ${ggs.INK}33;
      font: 800 13px/1.2 system-ui, sans-serif; white-space: nowrap; }
    [data-ggs-note][hidden] { display: none; }
    [data-ggs-note] .ggs-more { display: inline-flex; align-items: center; gap: 6px; overflow: hidden;
      max-width: 240px; opacity: 1; transition: max-width .25s ease, opacity .25s ease, margin .25s ease; }
    [data-ggs-note] .ggs-more.pics { margin-right: 6px; }
    [data-ggs-note] img { width: 30px; height: 20px; outline: 1px solid ${ggs.INK}; }
    @container (max-width: 380px) {
      [data-ggs-note] .ggs-more { max-width: 0; opacity: 0; margin: 0; }
    }`;
  let notesStyle = null;
  // The note's badge (made the first time): its text, with { pics, extra } folding away on a
  // small map.
  function fillNote(el, text, { pics = [], extra = '' } = {}) {
    if (!el) {
      el = document.createElement('div');
      el.dataset.ggsNote = '';
    }
    el.textContent = text;
    const part = cls => Object.assign(document.createElement('span'), { className: `ggs-more ${cls}` });
    if (pics.length) {
      const box = part('pics');
      for (const src of pics) box.append(Object.assign(document.createElement('img'), { src, alt: '' }));
      el.prepend(box);
    }
    if (extra) el.append(Object.assign(part('extra'), { textContent: extra }));
    el.hidden = !text;
    return el;
  }
  function notesIn(div) {
    if (!notesStyle?.isConnected) {
      notesStyle = Object.assign(document.createElement('style'), { textContent: NOTES_CSS });
      document.head.append(notesStyle);
    }
    let box = div.querySelector(':scope > [data-ggs-notes]');
    if (!box) {
      box = document.createElement('div');
      box.dataset.ggsNotes = '';
      div.append(box);
    }
    return box;
  }

  // Guess presses (the button's click or Space), caught before GeoGuessr sees them, for the
  // scripts with a beforeGuess hook. `passing` lets our own press afterwards through.
  // beforeGuess hook -> its script's id
  const guessHooks = new Map();
  let passing = false;
  let swallowUp = false;
  function isGuessPress(e) {
    if (e.type === 'keydown') return e.code === 'Space' && !ggs.isTyping(e) && !!ggs.maps.guessMapElement();
    return !!ggs.maps.guessButton()?.contains(e.target);
  }
  // A hook that threw answers this: the press is held back once (see guessHook below).
  const ERRORED = Symbol('errored');
  // Any hook returning false blocks the guess. Otherwise the last point given wins, and `by`
  // is the script that gave it. errored: a hook threw.
  function askGuessHooks() {
    let point = null;
    let by = null;
    let block = false;
    let errored = false;
    for (const [fn, id] of guessHooks) {
      const r = fn();
      if (r === false || r === ERRORED) block = true;
      else if (r) [point, by] = [r, id];
      errored ||= r === ERRORED;
    }
    return { point, by, block, errored };
  }
  // The press was already held back, so a pin that can't be moved is said out loud, and for
  // the rest of the round presses go through as they are, so the player can still guess.
  let guessFailedIn = null;
  function guessAt(p, by) {
    try {
      ggs.maps.placeGuess(p.lat, p.lng, { pan: false });
    } catch (err) {
      ggs.log('could not move the guess', err);
      guessFailedIn = ggs.game.roundKey();
      ggs.status(by, "Couldn't move the guess, press Guess again to guess as it is. Please tell Orlando");
      return;
    }
    passing = true;
    // Waits so GeoGuessr takes the new pin first.
    setTimeout(() => {
      if (!ggs.maps.submitGuess()) ggs.maps.pressSpace();
      passing = false;
    }, 150);
  }
  // The keyup after a swallowed Space press goes too (the player's, not our own pressSpace's).
  // Leaving the window while it's held loses that keyup, so the wait is dropped then.
  addEventListener('blur', () => {
    swallowUp = false;
  });
  function onKeyUp(e) {
    if (!swallowUp || e.code !== 'Space' || !e.isTrusted || ggs.isTyping(e)) return;
    swallowUp = false;
    e.stopImmediatePropagation();
  }
  // When a hook last held a press back on purpose (performance.now()), for boards pressing
  // Guess. A hook that threw doesn't count: the board's next press goes past it.
  let heldAt = -1;
  // Space held down repeats; only the first press counts, so repeats can't slip past a hook.
  function swallowRepeat(e) {
    if (!(e.type === 'keydown' && e.repeat && isGuessPress(e))) return false;
    e.preventDefault();
    e.stopImmediatePropagation();
    return true;
  }
  // Our own press going through, or the pin couldn't be moved this round.
  const standingAside = () => passing || guessFailedIn === ggs.game.roundKey();
  function onPress(e) {
    if (e.type === 'keyup') return onKeyUp(e);
    if (!guessHooks.size || swallowRepeat(e) || standingAside() || !isGuessPress(e)) return;
    const asked = askGuessHooks();
    if (asked.point || asked.block) holdBack(e, asked);
  }
  // The press is swallowed, then moved to the hooks' point or stopped.
  function holdBack(e, { point, by, block, errored }) {
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.type === 'keydown') swallowUp = true;
    if (block && !errored) heldAt = performance.now();
    if (!block) guessAt(point, by);
  }
  for (const type of ['click', 'keydown', 'keyup']) window.addEventListener(type, onPress, true);

  // A hint that lied says so in its own note ("Area was a lie") once the player has guessed or
  // the round is over. A guess is Guess clicked or Space with a pin down (board guesses press
  // the same button). Over is the guess map gone OVER_MS, and the note stays on the results map.
  const OVER_MS = 1500;
  // Lookups of the round's location, RETRY_MS apart.
  const LOCATION_TRIES = 3;
  const RETRY_MS = 5000;
  // Each running aid's own-up, called on a guess.
  const owners = new Set();
  const onGuessed = e => {
    if (isGuessPress(e) && ggs.maps.lastGuess()) for (const fn of owners) fn();
  };
  for (const type of ['click', 'keydown']) window.addEventListener(type, onGuessed, true);

  // Lying (an aid with `lies`): each round there's a 50% chance it works from a made-up spot
  // instead of the real one. The coin and the spots are seeded like the shapes, so a reload
  // doesn't flip them. Made-up spots are points on random countries' outlines. For aids that
  // draw shapes, the first spot whose shapes leave the real location out is used.
  async function fakes(rand) {
    const geo = await loadGeo();
    const codes = Object.keys(geo).sort();
    const pick = list => list[Math.floor(rand() * list.length)];
    return Array.from({ length: 20 }, () => {
      const [lng, lat] = pick(pick(pick(geo[pick(codes)])));
      return { lat, lng };
    });
  }

  // A circle's ring: a marker RING_PX in radius on its centre, so it can be found zoomed out.
  const ringIcon = look => ({
    path: 0,
    scale: RING_PX,
    strokeColor: look.strokeColor,
    strokeWeight: 3,
    fillColor: look.fillColor,
    fillOpacity: 0.3,
  });

  ggs.aid = (id, hooks) => ({
    start(cfg) {
      let map = null;
      let round = null;
      let real = null;
      let loc = null;
      let lying = null;
      let lies = null;
      let stopped = false;
      const shapes = [];
      let shapesKey = '';
      let extras = [];
      let listener = null;
      let zoomListener = null;
      let note = null;
      let noteText = '';
      let noteMore;
      let detach = null;
      // the map the guess map left, until it's back
      let left = null;
      const gm = () => window.google.maps;
      const colour = () => (typeof hooks.colour === 'function' ? hooks.colour(ctx) : hooks.colour);
      const look = () => {
        const c = colour();
        return c ? { ...STYLE, strokeColor: c, fillColor: c } : STYLE;
      };
      const make = ({ type, ...o }) => new (gm()[type])({ ...look(), ...o, map });
      const clear = list => {
        for (const o of list) o.setMap(null);
        list.length = 0;
      };
      const seed = (what, p) => seeded(`${id}|${what}|${ggs.game.context()?.token}|${p?.lat}|${p?.lng}`);
      const ctx = {
        get cfg() {
          return cfg;
        },
        get map() {
          return map;
        },
        get loc() {
          return loc;
        },
        get gm() {
          return gm();
        },
        rand: () => seed('shape', loc),
        pick: () => seed('pick', real),
        // Takes a spec or a ready-made overlay.
        add(spec) {
          const o = spec.setMap ? spec : make(spec);
          if (o === spec) o.setMap(map);
          extras.push(o);
          return o;
        },
        remove(o) {
          o.setMap(null);
          extras = extras.filter(x => x !== o);
        },
        note(text, more) {
          if (stopped) return;
          note = fillNote(note, text, more);
          noteText = text;
          noteMore = more;
          if (text && map && note.parentNode?.parentNode !== map.getDiv()) notesIn(map.getDiv()).append(note);
        },
        status: text => ggs.status(id, text),
      };
      // A hook that throws holds that press back and says so; on the next press of the round it
      // stands aside, so the player is never stuck unable to guess.
      let hookFailedIn = null;
      const guessHook =
        hooks.beforeGuess &&
        (() => {
          if (hookFailedIn === ggs.game.roundKey()) return null;
          try {
            return hooks.beforeGuess(ctx);
          } catch (err) {
            hookFailedIn = ggs.game.roundKey();
            ggs.log(`${id} beforeGuess failed`, err);
            const msg = `Something went wrong, press Guess again to guess without ${name()}`;
            ctx.status(msg);
            ctx.note(msg);
            return ERRORED;
          }
        });
      if (guessHook) guessHooks.set(guessHook, id);
      const css = hooks.css && Object.assign(document.createElement('style'), { textContent: hooks.css });
      if (css) document.head.append(css);

      // The key for a coloured hint: its name on its colour.
      const name = () => hooks.name?.(ctx) ?? ggs.registry.find(m => m.id === id)?.name ?? id;
      // owned is the round whose lie was owned up to.
      let goneSince = 0;
      let owned = null;
      function ownUp() {
        if (!lying || !loc || loc === real || !note?.textContent) return;
        owned = round;
        ctx.note(`${name()} was a lie`);
      }
      owners.add(ownUp);
      function label() {
        ctx.note(name());
        if (note) Object.assign(note.style, { background: colour(), color: '#fff' });
      }

      // A circle under RING_PX in radius on screen is swapped for its ring, so the two never
      // show at once. Metres per pixel come from the zoom.
      function rings() {
        const z = map?.getZoom();
        for (const o of shapes) {
          if (!o.ring || z == null) continue;
          const px = o.getRadius() / ((156543 * Math.cos((o.getCenter().lat() * Math.PI) / 180)) / 2 ** z);
          o.ring.setVisible(px < RING_PX);
          o.setVisible(px >= RING_PX);
        }
      }

      // GeoGuessr made a new map, so move everything onto it.
      function moveTo(now) {
        map = now;
        listener?.remove();
        zoomListener?.remove();
        listener = gm().event.addListener(map, 'click', e => {
          if (ggs.maps.placing() || !e?.latLng) return;
          if (e.domEvent?.shiftKey) hooks.unpin?.(ctx);
          else hooks.click?.(e.latLng, ctx);
        });
        // At once, not on the next tick, so the swap doesn't trail the zoom.
        zoomListener = gm().event.addListener(map, 'zoom_changed', rings);
        for (const o of extras) o.setMap(map);
        shapesKey = '';
        if (noteText) ctx.note(noteText, noteMore);
        detach?.();
        detach = hooks.attach?.(ctx) ?? null;
      }

      function newRound(key) {
        round = key;
        real = loc = lying = lies = null;
        clear(shapes);
        clear(extras);
        shapesKey = '';
        ctx.note('');
        hooks.round?.(ctx);
        if (hooks.usesLocation !== false) findLocation(key);
      }

      // A failed lookup (a network blip) is tried again a few times before giving up.
      function findLocation(key, tries = 1) {
        ggs.game.roundLocation().then(l => gotLocation(key, l, tries));
      }
      function gotLocation(key, l, tries) {
        // Moved on, or stopped.
        if (round !== key) return;
        real = l;
        ctx.status(l ? '' : ggs.game.whyNoRound());
        if (!l && tries < LOCATION_TRIES) setTimeout(() => findLocation(key, tries + 1), RETRY_MS);
      }

      // Tosses this round's coin, the first time the real location is known. With lies on, the
      // made-up spots are waited for even when telling the truth, so a lie isn't drawn any later.
      function tossCoin(key) {
        const canLie = !!(hooks.lies || cfg.lies);
        const lie = canLie && seed('lie', real)() < 0.5;
        if (lie === lying) return;
        lying = lie;
        lies = null;
        loc = canLie ? null : real;
        shapesKey = '';
        if (!canLie) return;
        const current = () => round === key && lying === lie;
        fakes(seed('fake', real)).then(
          list => {
            if (!current()) return;
            lies = lie ? list : null;
            loc = lie ? list[0] : real;
          },
          () => {
            // No outlines to lie with, so tell the truth.
            if (current()) loc = real;
          },
        );
      }

      // The shapes for the current spot. When lying, made-up spots are tried until the shapes
      // miss the real one. loc stays on the one it settled on, for the other hooks too. If none
      // misses it (a huge area), the truth is told, so a "lie" is never secretly the truth.
      // loc is only moved while this draw is still the current one.
      async function draw(want) {
        const current = () => shapesKey === want;
        const specs = await hooks.shapes(ctx);
        const lie = lies ? await nextLie(specs, current) : specs;
        if (!current()) return null;
        if (!lies || !covers(lie, real)) return lie;
        loc = real;
        return hooks.shapes(ctx);
      }
      async function nextLie(specs, current) {
        for (let i = 1; i < lies.length && covers(specs, real) && current(); i++) {
          loc = lies[i];
          specs = await hooks.shapes(ctx);
        }
        return specs;
      }

      // rings() shows a circle's ring in its place while the circle is smaller than it.
      function show(specs) {
        clear(shapes);
        shapes.push(...specs.map(make));
        for (const o of [...shapes]) {
          if (!(o instanceof gm().Circle)) continue;
          o.ring = make({ type: 'Marker', position: o.getCenter(), visible: false, icon: ringIcon(look()) });
          shapes.push(o.ring);
        }
        rings();
        if (hooks.colour) label();
      }

      function redraw(want) {
        shapesKey = want;
        if (lies) loc = lies[0];
        draw(want).then(
          specs => {
            // The settings or round moved on (or it stopped) while it loaded.
            if (specs && shapesKey === want) show(specs);
          },
          err => {
            if (shapesKey === want) ctx.status(`Couldn't draw it (${err.message})`);
          },
        );
      }

      // Follows GeoGuessr onto a new guess map or into a new round, or back onto the same one.
      function catchUp(now, key) {
        if (now !== map || left) moveTo(now);
        left = null;
        if (key !== round) newRound(key);
      }

      function withLocation(key) {
        tossCoin(key);
        // A redraw after the guess put the plain name back.
        if (owned === key) ownUp();
        const want = `${round}|${lying}|${JSON.stringify(cfg)}`;
        if (loc && hooks.shapes && want !== shapesKey) redraw(want);
      }

      // GeoGuessr can move the guess map's Google Map into the results (World mode does), so
      // everything that's only for guessing comes off it: clicks, the script's attach() and
      // its away(). Shapes, overlays and notes stay. Back on the map, attach() runs again.
      function mapGone() {
        if (!goneSince) leaveMap();
        goneSince ||= Date.now();
        if (Date.now() - goneSince > OVER_MS) ownUp();
      }
      function leaveMap() {
        if (!map) return;
        listener?.remove();
        listener = null;
        detach?.();
        detach = null;
        hooks.away?.(ctx);
        left = map;
      }

      const tick = setInterval(() => {
        const now = ggs.maps.findGuessMap();
        const key = ggs.game.roundKey();
        // Guessed counts as gone: the results can show on this same map (and a duel's
        // spectating brings it back), so attach()'s changes come off until the next round.
        if (!now || ggs.game.guessed()) return mapGone();
        goneSince = 0;
        catchUp(now, key);
        hooks.tick?.(ctx);
        rings();
        if (real) withLocation(key);
      }, 300);

      return {
        update(next) {
          cfg = next;
        },
        stop() {
          try {
            hooks.stop?.(ctx);
          } catch (err) {
            ggs.log(`${id} stop failed`, err);
          }
          stopped = true;
          owners.delete(ownUp);
          // Late promises see this and drop their results.
          round = shapesKey = null;
          clearInterval(tick);
          guessHooks.delete(guessHook);
          listener?.remove();
          zoomListener?.remove();
          detach?.();
          clear(shapes);
          clear(extras);
          const box = note?.parentNode;
          note?.remove();
          // The last script's note takes the corner box with it.
          if (box && !box.children.length) box.remove();
          css?.remove();
          ctx.status('');
        },
      };
    },
  });
  // Scripts use the geometry helpers from here. heldSince(t): a hook held a press back since t.
  Object.assign(ggs.aid, ggs.geo, { hints: {}, heldSince: t => heldAt >= t });
})();
