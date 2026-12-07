// Lookalike guess pins, for scripts whose pins on the guess map aren't where GeoGuessr's real
// pin is (Extra guesses, Guess in a country). Each is a copy of GeoGuessr's pin element drawn
// in an OverlayView; the scripts hide the real one with ggs.pins.HIDE_CSS.
//   ggs.pins.make(ctx, latLng, { onClick, onCopied, copy }) -> overlay, for ctx.add() (core/aid.js)
//     onClick: the pin takes clicks (and keeps them off the map). Without it clicks go through.
//     onCopied: called once, after the real pin was copied (or given up on). Until then the real
//       pin must stay on latLng, as the copy is measured from it.
//     copy: false when GeoGuessr's pin isn't on latLng: the last copy is used as it is.
(() => {
  const ggs = globalThis.__ggs;
  // the boards' pin (marks.js)
  const PIN = 'M0,0 C-5,-12 -16,-19 -16,-30 A16,16 0 1 1 16,-30 C16,-19 5,-12 0,0Z';
  const OURS = 'data-ggs-pin';
  const FALLBACK =
    '<svg width="32" height="46" viewBox="-17 -47 34 48">' +
    `<path d="${PIN}" fill="#d9480f" stroke="#fff" stroke-width="2"/></svg>`;
  const REAL = ggs.maps.GUESS_PIN_SELECTORS.map(s => `${s}:not([${OURS}] *)`).join(', ');
  const HIDE_CSS = `${REAL} { visibility: hidden !important; }`;
  // GeoGuessr's pin as last seen: its element and its offset from its spot (px)
  let look = null;

  // Copy GeoGuessr's pin for a click once it has drawn it: at least a couple of frames later,
  // and the first pin of a game can take longer, so it keeps looking for up to LOOK_FRAMES.
  const LOOK_FRAMES = 60;
  function copyLook(map, latLng, done, frame = 0) {
    requestAnimationFrame(() => {
      const el = frame >= 1 && document.querySelector(REAL);
      const proj = done.projection;
      if (!(el && proj)) {
        if (frame < LOOK_FRAMES) copyLook(map, latLng, done, frame + 1);
        else done(look);
        return;
      }
      // the outermost marker element, and its offset from the clicked spot
      const root = ggs.maps.pinRoot(el);
      const r = root.getBoundingClientRect();
      const m = map.getDiv().getBoundingClientRect();
      const p = proj.fromLatLngToContainerPixel(latLng);
      look = {
        html: root.outerHTML,
        dx: r.left - m.left - p.x,
        dy: r.top - m.top - p.y,
        w: r.width,
        h: r.height,
      };
      done(look);
    });
  }

  function make(ctx, latLng, { onClick, onCopied, copy = true } = {}) {
    const { gm } = ctx;
    const pin = new gm.OverlayView();
    const node = document.createElement('div');
    node.setAttribute(OURS, '');
    node.style.cssText = `position:absolute;${onClick ? 'cursor:pointer;' : 'pointer-events:none;'}`;
    if (onClick) {
      gm.OverlayView.preventMapHitsAndGesturesFrom(node);
      node.addEventListener('click', e => {
        e.stopPropagation();
        onClick();
      });
    }
    const dress = l => {
      ggs.html(node, l ? l.html : FALLBACK);
      // the copy sits in our box, which is already where the original was drawn
      if (l) {
        Object.assign(node.firstElementChild.style, {
          position: 'relative',
          left: '0',
          top: '0',
          margin: '0',
          transform: 'none',
        });
      }
      const size = l ? { width: `${l.w}px`, height: `${l.h}px` } : { width: '32px', height: '46px' };
      Object.assign(node.style, size);
      pin.offset = l ? [l.dx, l.dy] : [-16, -46];
      pin.draw();
    };
    pin.offset = [-16, -46];
    pin.onAdd = () => pin.getPanes().overlayMouseTarget.append(node);
    pin.draw = () => {
      const p = pin.getProjection()?.fromLatLngToDivPixel(latLng);
      if (p) Object.assign(node.style, { left: `${p.x + pin.offset[0]}px`, top: `${p.y + pin.offset[1]}px` });
    };
    pin.onRemove = () => node.remove();
    pin.getPosition = () => latLng;
    dress(look);
    if (!copy) return pin;
    const later = l => {
      dress(l);
      onCopied?.();
    };
    Object.defineProperty(later, 'projection', { get: () => pin.getProjection() });
    copyLook(ctx.map, latLng, later);
    return pin;
  }

  ggs.pins = { make, HIDE_CSS };
})();
