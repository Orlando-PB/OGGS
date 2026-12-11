// Drawing boards over GeoGuessr's guess map (draw-guess, flag-guess, jack-guess). An app page in an
// iframe sits where the guess map was. The real map stays in the page, invisible, and the
// guess goes through it. This handles the hidden map, the frame and its messages, the
// hover-to-expand size, a blank board each round, placing the pin and pressing Guess.
//   ggs.board({ id, app, size(roomW, roomH, boardH) -> { w, h }, guessDelay, answer,
//               onMessage(d), onTick(inRound) })
//     -> { post(msg), place(guess) -> ok, press(guess, waitMs), showMap(), status(text), created,
//          stop() }
//   showMap() puts GeoGuessr's own map back and hides the board for the rest of the round.
// Messages up from the app:
//   'ready', 'height' { h }
//   'guess' { guess: { lat, lng } } when its Guess is pressed. The pin goes down at once.
//   'done' once its animation is over. GeoGuessr's Guess is pressed guessDelay ms later.
//   'retry' to press GeoGuessr's Guess again after 'failed', with the same pin.
//   anything else goes to onMessage.
// Messages down to the app:
//   'reset' each round
//   'answer' { lat, lng } each round when `answer` is set (lat null until it's known)
//   'placed' { ok } after each 'guess': whether the pin went down. Show the answer only when ok.
//   'failed' { why } when GeoGuessr's Guess couldn't be pressed
//   'pin' { src, w, h } GeoGuessr's pin picture (core/pins.js): once ready, and again after each
//     placed pin, in case it changed
//   plus whatever the script posts.
(() => {
  const ggs = globalThis.__ggs;

  // The real map and its Guess button stay in the page, only invisible.
  // The data-qa names are World mode's, whose class names carry no names.
  const HIDE_MAP_CSS = `
    [class*="guess-map_canvas"], [data-qa="guess-map-canvas"]
      { opacity: 0 !important; pointer-events: none !important; }
    [class*="guess-map_guessMap"] > :not(:has([data-qa="perform-guess"])):not([data-qa="perform-guess"]),
    [data-qa="guess-map"] > :not(:has([data-qa="perform-guess"])):not([data-qa="perform-guess"]),
    [class*="guess-map_controls"], [class*="guess-map_zoom"], [data-qa^="guess-map__control"],
    [data-qa="perform-guess"] { visibility: hidden !important; pointer-events: none !important; }`;
  const CSS = `
    :host { all: initial; position: fixed; z-index: 2147483000; transform-origin: bottom right;
            transition: transform .18s ease-out, opacity .18s ease-out; }
    :host(.collapsed) { opacity: .6; }
    :host([hidden]) { display: none !important; }
    iframe { display: block; width: 100%; height: 100%; border: 0; border-radius: 12px;
             background: #f4efe6; box-shadow: 0 16px 40px -12px rgba(0, 0, 0, .6); }
    .status { position: absolute; left: 0; bottom: 100%; margin-bottom: 6px; padding: 4px 10px;
              border-radius: 999px; font: 600 12px/1.4 system-ui, -apple-system, "Segoe UI", sans-serif;
              color: #fff; background: #c92a2a; }
    .status:empty { display: none; }`;
  const MARGIN = 16;
  // Small until hovered, like GeoGuessr's map.
  const COLLAPSED_W = 320;
  const COLLAPSE_DELAY = 600;
  const RETRY_MS = 500;
  const TRIES = 10;
  // The guess map gone this long means a result screen, so the board clears.
  const AWAY_MS = 1500;
  // Lookups of the round's location for the board, ANSWER_RETRY_MS apart.
  const ANSWER_TRIES = 3;
  const ANSWER_RETRY_MS = 5000;

  ggs.board = ({ id, app, size, guessDelay, answer, onMessage, onTick }) => {
    const origin = new URL(ggs.extBase).origin;
    let host = null;
    let frame;
    let statusEl;
    let ready = false;
    const queued = [];
    let expanded = false;
    let collapseTimer = 0;
    let pressTimer = 0;
    let boardH = 0;
    let wasInRound = false;
    let awaySince = 0;
    let placed = false;
    let mapShown = false;
    let answerRound;
    // The app's guess ('guess'), on the map but maybe not sent in yet. The app may be
    // showing the answer by then, so stop() sends it in before the real map comes back.
    let boardGuess = null;
    let answerTimer = 0;
    // Where the board sits. Measured once per round and window size.
    let spot = null;
    let spotKey = '';

    const hideMap = document.createElement('style');
    hideMap.textContent = HIDE_MAP_CSS;
    (document.head ?? document.documentElement).append(hideMap);

    // contentWindow is null once the frame is gone (after stop)
    const post = msg => (ready ? frame.contentWindow?.postMessage(msg, origin) : queued.push(msg));
    const status = text => {
      if (statusEl) statusEl.textContent = text ?? '';
    };

    function create() {
      host = document.createElement('div');
      host.setAttribute('data-ggs-ui', id);
      const root = host.attachShadow({ mode: 'open' });
      ggs.html(root, `<style>${CSS}</style><div class="status"></div><iframe></iframe>`);
      frame = root.querySelector('iframe');
      statusEl = root.querySelector('.status');
      frame.src = ggs.extBase + app;
      host.addEventListener('mouseenter', () => {
        clearTimeout(collapseTimer);
        setExpanded(true);
      });
      host.addEventListener('mouseleave', () => {
        clearTimeout(collapseTimer);
        collapseTimer = setTimeout(() => setExpanded(false), COLLAPSE_DELAY);
      });
      setExpanded(false);
      document.body.append(host);
    }

    function setExpanded(on) {
      expanded = on;
      host.classList.toggle('collapsed', !on);
      if (host.style.width) layout();
    }

    // Right-aligned with the guess map, down to the bottom of its hidden Guess button.
    function layout() {
      const key = `${innerWidth}x${innerHeight}|${ggs.game.roundKey()}`;
      const el = (!spot || key !== spotKey) && (ggs.maps.guessButton() ?? ggs.maps.guessMapElement());
      // With no map on screen (between rounds) the last spot stays.
      if (el) {
        const anchor = el.getBoundingClientRect();
        const right = Math.max(MARGIN, innerWidth - anchor.right);
        const bottom = Math.max(MARGIN, innerHeight - anchor.bottom);
        spot = { right, bottom, roomW: innerWidth - right - MARGIN, roomH: innerHeight - bottom - MARGIN };
        spotKey = key;
      }
      if (!spot) return;
      const { w, h } = size(spot.roomW, spot.roomH, boardH);
      const scale = expanded ? 1 : Math.min(1, COLLAPSED_W / w);
      Object.assign(host.style, {
        right: `${spot.right}px`,
        bottom: `${spot.bottom}px`,
        width: `${w}px`,
        height: `${h}px`,
        transform: `scale(${scale})`,
      });
    }

    // Messages up from the app, by their ggs name. Anything else goes to onMessage.
    const handlers = {
      ready() {
        ready = true;
        queued.splice(0).forEach(post);
        post({ ggs: 'pin', ...ggs.pins.look() });
      },
      height(d) {
        boardH = d.h;
        if (host.style.width) layout();
      },
      guess(d) {
        const ok = place(d.guess);
        boardGuess = ok ? d.guess : null;
        post({ ggs: 'placed', ok });
      },
      done() {
        if (boardGuess) press(boardGuess, guessDelay);
      },
      retry() {
        if (boardGuess) press(boardGuess, 0);
      },
    };
    const onFrameMessage = e => {
      if (!frame || e.origin !== origin || e.source !== frame.contentWindow) return;
      const d = e.data ?? {};
      if (Object.hasOwn(handlers, d.ggs)) handlers[d.ggs](d);
      else onMessage?.(d);
    };
    window.addEventListener('message', onFrameMessage);

    // A guess is a click on the invisible map (maps.js), so GeoGuessr places its own pin.
    function place(guess) {
      try {
        ggs.maps.placeGuess(guess.lat, guess.lng);
      } catch (err) {
        status(err.message);
        ggs.maps.debug();
        return false;
      }
      placed = true;
      status('');
      ggs.pins.grab().then(l => l && post({ ggs: 'pin', ...l }));
      return true;
    }

    // GeoGuessr's Guess button can take a moment to appear or enable after the pin goes down.
    // So keep trying for a few seconds, and put the pin down again once in case it was missed.
    // With no button on the page at all (some layouts only show it on hover), press Space.
    // A new round clears pressTimer (tick below), so this never presses into the next round.
    // then() runs once it's over, pressed or not.
    function press(guess, wait, n = 1, then) {
      clearTimeout(pressTimer);
      pressTimer = setTimeout(() => {
        if (tryPress(guess, n)) return then?.();
        if (n < TRIES) return press(guess, RETRY_MS, n + 1, then);
        const why = ggs.maps.guessButton() ? 'button stayed disabled' : 'no Guess button found';
        status(`Guess placed, but couldn't press Guess (${why})`);
        post({ ggs: 'failed', why });
        ggs.maps.debug();
        then?.();
      }, wait);
    }

    // Try n at pressing Guess. True once there's nothing left to do: guessed or moved on.
    // A press can be held back (core/aid.js beforeGuess hooks), so pressing alone isn't done.
    // A script holding the press back (Ocean only on land) says why itself, so the board stops.
    function tryPress(guess, n) {
      if (!ggs.maps.guessMapElement() || ggs.game.guessed()) return true;
      const t = performance.now();
      if (!ggs.maps.submitGuess()) pressAnotherWay(guess, n);
      return ggs.aid.heldSince(t);
    }

    // The button wasn't there or was disabled: put the pin down again once, then try Space.
    function pressAnotherWay(guess, n) {
      if (n === 2) {
        try {
          ggs.maps.placeGuess(guess.lat, guess.lng, { pan: false });
        } catch {}
      }
      if (n >= 3 && !ggs.maps.guessButton()) ggs.maps.pressSpace();
    }

    // The round's real location, for boards that show it once the guess is in. A failed
    // lookup is tried again a few times, then the reason shows on the board.
    function sendAnswer(round) {
      if (round === answerRound) return;
      answerRound = round;
      post({ ggs: 'answer', lat: null });
      findAnswer(round);
    }
    function findAnswer(round, tries = 1) {
      ggs.game.roundLocation().then(loc => {
        if (ggs.game.roundKey() !== round || answerRound !== round) return;
        if (loc) return post({ ggs: 'answer', lat: loc.lat, lng: loc.lng });
        if (tries < ANSWER_TRIES)
          answerTimer = setTimeout(() => findAnswer(round, tries + 1), ANSWER_RETRY_MS);
        else status(ggs.game.whyNoRound());
      });
    }

    // Guessing goes on with GeoGuessr's own map: its pin, its Guess button and its timer.
    function showMap() {
      mapShown = true;
      // so the next round always gets a blank board
      placed = true;
      hideMap.remove();
      if (host) host.hidden = true;
    }

    function clearBoard() {
      post({ ggs: 'reset' });
      if (mapShown) (document.head ?? document.documentElement).append(hideMap);
      mapShown = false;
      clearTimeout(pressTimer);
      placed = false;
      boardGuess = null;
      status('');
    }

    // A new round gets a blank board. The guess map can blink out for a moment mid-round,
    // so the board only clears after a guess or once the map was gone for a while.
    function noteRound(inRound) {
      if (!inRound && wasInRound) awaySince = Date.now();
      if (inRound && !wasInRound && (placed || Date.now() - awaySince > AWAY_MS)) clearBoard();
      wasInRound = inRound;
    }

    function follow(inRound) {
      noteRound(inRound);
      host.hidden = !inRound || mapShown;
      if (!inRound || mapShown) return;
      layout();
      if (answer) sendAnswer(ggs.game.roundKey());
    }

    // After a guess the round is over for the board, even when the guess map comes back
    // (back from spectating the other player in a duel).
    const tick = setInterval(() => {
      const inRound = !!ggs.maps.guessMapElement() && !ggs.game.guessed();
      if (inRound && !host) create();
      if (host) follow(inRound);
      onTick?.(inRound);
    }, 500);

    return {
      post,
      place,
      press,
      showMap,
      status,
      get created() {
        return !!host;
      },
      stop() {
        clearInterval(tick);
        clearTimeout(collapseTimer);
        clearTimeout(pressTimer);
        clearTimeout(answerTimer);
        window.removeEventListener('message', onFrameMessage);
        host?.remove();
        // Switching off mid-reveal would bring the map back with the pin still movable and the
        // answer just seen, so the guess goes in first.
        if (boardGuess && !ggs.game.guessed()) press(boardGuess, 0, 1, () => hideMap.remove());
        else hideMap.remove();
      },
    };
  };
})();
