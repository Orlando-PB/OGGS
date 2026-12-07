// Clean map: one stylesheet hides, each behind its own option, the small Google overlays on both
// maps (the Terms / Map data / Keyboard shortcuts strip and the Google logo) and the GeoGuessr
// logo. Only their display changes. Google's key handlers sit on the map element, so the
// shortcuts still work.
(() => {
  const ggs = globalThis.__ggs;
  const GOOGLE = [
    // Terms, Map data, Keyboard shortcuts (both maps)
    '.gm-style-cc',
    // Google logo. The map and Street View build it differently, so match the link's href, title
    // or label, or the image itself. Not scoped to .gm-style, as the panorama's copy can sit outside.
    'a[href*="google.com/maps"]',
    'a[title^="Open this area in Google Maps"]',
    'a[aria-label^="Open this area in Google Maps"]',
    'a:has(> img[alt="Google"])',
    'img[alt="Google"]',
    // Street View address card
    '.gm-style .gm-iv-address',
    // GeoGuessr's own copy of the logo over Street View
    'img[alt="Google Maps Logo"]',
    'img[src*="google-logo"]',
  ];
  // GeoGuessr class names are CSS-module hashed, so match on the prefix.
  const LOGO = [
    '[class*="header_logo"]',
    '[class*="game_logo"]',
    'a[href="/"] img[alt="GeoGuessr"]',
    'img[alt="GeoGuessr"]',
  ];
  const rule = sels => `${sels.join(',\n')} { display: none !important; }\n`;
  const css = cfg => (cfg.google ? rule(GOOGLE) : '') + (cfg.logo ? rule(LOGO) : '');

  function start(cfg) {
    const style = document.createElement('style');
    style.textContent = css(cfg);
    document.documentElement.appendChild(style);
    ggs.debug('clean on', cfg);
    return {
      stop: () => style.remove(),
      update(next) {
        style.textContent = css(next);
      },
    };
  }
  ggs.scripts.clean = { start };
})();
