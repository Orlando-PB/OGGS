// Different map: the world at another era (Pangea by default, from a plate model) over
// GeoGuessr's guess map, through core/board.js. Each click puts GeoGuessr's pin where that bit
// of crust is today, worked out in the board (app/), and the board's Guess presses GeoGuessr's. The result is GeoGuessr's own.
(() => {
  const ggs = globalThis.__ggs;
  const MAX_W = 620;
  // the board's header, buttons and padding round the map
  const CHROME_H = 92;

  function start(cfg) {
    let guess = null;
    // the map's width over height, from the board once it's drawn
    let aspect = 1.6;
    const setup = c => ({ ggs: 'setup', era: Number(c.era), borders: !!c.borders });
    const board = ggs.board({
      id: 'different-map',
      app: 'src/scripts/different-map/app/index.html',
      size: (roomW, roomH, boardH) => {
        const w = Math.min(MAX_W, roomW, (roomH - CHROME_H) * aspect);
        return { w, h: Math.min(boardH || w / aspect + CHROME_H, roomH) };
      },
      guessDelay: 0,
      onMessage(d) {
        if (d.ggs === 'shape') aspect = d.aspect;
        if (d.ggs === 'pick') {
          guess = board.place(d.guess) ? d.guess : null;
          board.post({ ggs: 'placed', ok: !!guess });
        }
        if (d.ggs === 'go' && guess) board.press(guess, 0);
      },
    });
    board.post(setup(cfg));

    return { update: c => board.post(setup(c)), stop: board.stop };
  }

  ggs.scripts['different-map'] = { start };
})();
