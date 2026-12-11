// Draw the country: a drawing board (app/) over GeoGuessr's guess map, through core/board.js.
// Sketch the country and pin your spot, and the board snaps the drawing onto the closest real
// country. The pin becomes the guess, and a few seconds after the animation GeoGuessr's own Guess
// button is pressed.
(() => {
  const ggs = globalThis.__ggs;
  const MAX_H = 640;
  const AUTO_GUESS_MS = 6000;
  const MAP_RETRY_MS = 5000;

  function start(cfg) {
    let lastToken;

    const board = ggs.board({
      id: 'draw-guess',
      // for the boost (the round's country gets a little extra leeway)
      answer: true,
      app: 'src/scripts/draw-guess/app/index.html',
      size: (roomW, roomH, boardH) => {
        // the board is 52px taller than it is wide
        const h = Math.min(MAX_H, roomH);
        const w = Math.min(h - 52, roomW);
        return { w, h: boardH ? Math.min(boardH, roomH) : h };
      },
      guessDelay: AUTO_GUESS_MS,
      onMessage(d) {
        if (d.ggs !== 'pool') return;
        ggs.debug(`draw-guess: map "${d.map}" -> ${d.pool} (${d.how}): ${d.count} countries possible`);
      },
      onTick(inRound) {
        if (!inRound || !board.created) return;
        const token = ggs.game.context()?.token;
        if (token === lastToken) return;
        // new game: pick the country pool from the map name
        lastToken = token;
        ggs.game
          .mapInfo()
          .then(m => {
            if (!m?.name) ggs.debug('draw-guess: no map name, using world coverage');
            board.post({ ggs: 'map', name: m?.name ?? null });
          })
          .catch(err => {
            ggs.log('draw-guess: could not read the map, using world coverage for now', err);
            board.post({ ggs: 'map', name: null });
            // tried again shortly
            setTimeout(() => {
              if (lastToken === token) lastToken = undefined;
            }, MAP_RETRY_MS);
          });
      },
    });
    board.post({ ggs: 'hard', on: !!cfg.hardMode });
    board.post({ ggs: 'strict', on: !!cfg.forceInside });

    return {
      update(next) {
        if (!!next.hardMode !== !!cfg.hardMode) board.post({ ggs: 'hard', on: !!next.hardMode });
        if (!!next.forceInside !== !!cfg.forceInside) board.post({ ggs: 'strict', on: !!next.forceInside });
        cfg = next;
      },
      stop: board.stop,
    };
  }

  ggs.scripts['draw-guess'] = { start };
})();
