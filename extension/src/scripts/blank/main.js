// Blank screen: a ggs.BLANK sheet over the window (core/view.js) with one hole round the guess map
// and its Guess button. The hole follows the map as it grows on hover. Only shown during a round,
// and OGGS's own tab and panels sit above it.
(() => {
  const ggs = globalThis.__ggs;
  const PAD = 2;

  function cut() {
    const r = ggs.view.guessArea();
    return r && ggs.view.shape.rect(r.left - PAD, r.top - PAD, r.width + 2 * PAD, r.height + 2 * PAD, 12);
  }
  // A second sheet in the panorama, under GeoGuessr's map, so Street View never shows through
  // the see-through map.
  const under = () => (ggs.view.guessArea() ? '' : null);
  ggs.scripts.blank = {
    start() {
      const top = ggs.view.mask({ over: 'screen', look: 'blank', cut });
      const below = ggs.view.mask({ over: 'pano', look: 'blank', cut: under });
      return {
        stop() {
          top.stop();
          below.stop();
        },
      };
    },
  };
})();
