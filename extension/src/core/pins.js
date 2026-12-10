// GeoGuessr's guess pin as a picture, for scripts and boards that draw their own pins. GeoGuessr
// draws its pins with three.js on a see-through canvas over the guess map (outside Google's
// .gm-style), so that canvas's pixels are the pin. grab() copies them in the frame they're drawn
// and trims to the pin. The picture is kept in localStorage, so the next game has it from the
// start, and every grab replaces it, so it follows GeoGuessr's design and the player's avatar.
//   ggs.pins.look() -> { src, w, h }: the picture (a data URL), w x h in CSS px, tip at bottom
//     centre. A plain pin until one has been grabbed.
//   ggs.pins.grab() -> Promise of the new look, or null when no pin showed up in time.
//   ggs.pins.make(ctx, latLng, { onClick, onCopied, copy }) -> overlay, for ctx.add() (core/aid.js)
//     onClick: the pin takes clicks (and keeps them off the map). Without it clicks go through.
//     onCopied: called once the pin has been grabbed (or given up on). Until then GeoGuessr's own
//       pin must stay on latLng, as that's the pin being grabbed.
//     copy: false to use the last look without grabbing.
//   ggs.pins.HIDE_CSS hides GeoGuessr's pins. Their canvas can still be read while it's hidden.
(() => {
  const ggs = globalThis.__ggs;
  const KEY = 'ggs-pin';
  const CANVAS = '[data-qa="guess-map"] canvas:not(.gm-style *)';
  const HIDE_CSS = `${CANVAS} { opacity: 0 !important; }`;
  const TRIES = 30; // frames to wait for GeoGuessr to draw its pin
  const PLAIN = {
    src: `data:image/svg+xml,${encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="46" viewBox="-17 -47 34 48">' +
        '<path d="M0,0 C-5,-12 -16,-19 -16,-30 A16,16 0 1 1 16,-30 C16,-19 5,-12 0,0Z" fill="#7950f2" stroke="#fff" stroke-width="2"/></svg>',
    )}`,
    w: 32,
    h: 46,
  };
  let saved = ggs.store.get(KEY);
  const look = () => saved ?? PLAIN;

  // This frame's pixels of GeoGuessr's pin canvas, trimmed to what's drawn. Null if it's empty.
  function snap() {
    const c = document.querySelector(CANVAS);
    if (!c?.width) return null;
    const g = Object.assign(document.createElement('canvas'), {
      width: c.width,
      height: c.height,
    }).getContext('2d', { willReadFrequently: true });
    g.drawImage(c, 0, 0);
    const { data, width, height } = g.getImageData(0, 0, c.width, c.height);
    let [x0, y0, x1, y1] = [width, height, -1, -1];
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] < 8) continue;
      const x = ((i - 3) / 4) % width;
      const y = Math.floor((i - 3) / 4 / width);
      [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
    }
    if (x1 < 0) return null;
    const out = Object.assign(document.createElement('canvas'), { width: x1 - x0 + 1, height: y1 - y0 + 1 });
    out.getContext('2d').drawImage(g.canvas, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
    const k = c.width / c.clientWidth || 1;
    return { src: out.toDataURL(), w: out.width / k, h: out.height / k };
  }

  // Read inside an animation frame: outside one the canvas has already been cleared.
  const grab = () =>
    new Promise(done => {
      const tryFrame = n =>
        requestAnimationFrame(() => {
          const l = snap();
          if (l) {
            saved = l;
            ggs.store.set(KEY, l);
          }
          if (l || n >= TRIES) done(l);
          else tryFrame(n + 1);
        });
      tryFrame(0);
    });

  function make(ctx, latLng, { onClick, onCopied, copy = true } = {}) {
    const { gm } = ctx;
    const pin = new gm.OverlayView();
    const img = document.createElement('img');
    img.style.cssText = `position:absolute;${onClick ? 'cursor:pointer;' : 'pointer-events:none;'}`;
    if (onClick) {
      gm.OverlayView.preventMapHitsAndGesturesFrom(img);
      img.addEventListener('click', e => {
        e.stopPropagation();
        onClick();
      });
    }
    let l = look();
    pin.onAdd = () => pin.getPanes().overlayMouseTarget.append(img);
    pin.draw = () => {
      const p = pin.getProjection()?.fromLatLngToDivPixel(latLng);
      img.src = l.src;
      if (p)
        Object.assign(img.style, { left: `${p.x - l.w / 2}px`, top: `${p.y - l.h}px`, width: `${l.w}px` });
    };
    pin.onRemove = () => img.remove();
    pin.getPosition = () => latLng;
    if (copy) {
      grab().then(got => {
        l = got ?? l;
        pin.draw();
        onCopied?.();
      });
    }
    return pin;
  }

  ggs.pins = { look, grab, make, HIDE_CSS };
})();
