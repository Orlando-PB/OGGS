// Blind map: plain tiles as the guess map's base map and again as an overlay, the whole world in
// view, and dragging, zooming and the controls off. The overlay covers any map style the base
// can't replace, and pins and lines still draw on top. The map's own background is the same
// colour, so ground the tiles haven't reached yet is blank too. The view is reset the moment the
// map resizes (it grows on hover), and on the next tick if GeoGuessr resets its options.
(() => {
  const ggs = globalThis.__ggs;
  const BLANK = '#e9e4d8';
  const TYPE = 'ggs-blind';
  const WORLD = { north: 72, south: -58, west: -180, east: 180 };
  const LOCKED = {
    gestureHandling: 'none',
    disableDefaultUI: true,
    keyboardShortcuts: false,
    disableDoubleClickZoom: true,
    scrollwheel: false,
    draggable: false,
  };

  let tile = null;
  function blankTile() {
    if (!tile) {
      const c = Object.assign(document.createElement('canvas'), { width: 256, height: 256 });
      const g = c.getContext('2d');
      g.fillStyle = BLANK;
      g.fillRect(0, 0, 256, 256);
      tile = c.toDataURL();
    }
    return tile;
  }

  // Only between attach() and its cleanup, so a map that's been given back is left alone.
  function lockView(ctx) {
    const { map } = ctx;
    if (!ctx.attached) return;
    const div = map.getDiv();
    const size = `${div.offsetWidth}x${div.offsetHeight}`;
    if (map.getMapTypeId() !== TYPE) map.setMapTypeId(TYPE);
    if (size !== ctx.size || map.get('draggable') !== false) {
      ctx.size = size;
      map.setOptions(LOCKED);
      map.fitBounds(WORLD, 0);
    }
  }

  ggs.scripts.blind = ggs.aid('blind', {
    usesLocation: false,
    attach(ctx) {
      const { map, gm } = ctx;
      const div = map.getDiv();
      // GeoGuessr's own values, put back on stop
      const saved = Object.fromEntries(Object.keys(LOCKED).map(k => [k, map.get(k)]));
      const savedType = map.getMapTypeId();
      const savedBackground = div.style.backgroundColor;
      const blank = () =>
        // mapTypes.set() refuses a type without maxZoom
        new gm.ImageMapType({
          getTileUrl: blankTile,
          tileSize: new gm.Size(256, 256),
          maxZoom: 22,
          name: 'blind',
        });
      const layer = blank();
      map.mapTypes.set(TYPE, blank());
      map.overlayMapTypes.push(layer);
      div.style.backgroundColor = BLANK;
      const resized = new ResizeObserver(() => lockView(ctx));
      resized.observe(div);
      ctx.attached = true;
      lockView(ctx);
      return () => {
        ctx.attached = false;
        resized.disconnect();
        const i = map.overlayMapTypes.getArray().indexOf(layer);
        if (i >= 0) map.overlayMapTypes.removeAt(i);
        map.setMapTypeId(savedType);
        div.style.backgroundColor = savedBackground;
        ctx.size = null;
        map.setOptions(saved);
      };
    },
    // a new round has cleared the lines
    round(ctx) {
      ctx.grid = null;
    },
    tick(ctx) {
      lockView(ctx);
      // grid lines follow the option live
      if (!!ctx.cfg.grid === !!ctx.grid) return;
      if (ctx.grid) {
        ctx.grid.forEach(ctx.remove);
        ctx.grid = null;
        return;
      }
      const faint = { strokeOpacity: 0.18, strokeWeight: 1 };
      const line = shape => ctx.grid.push(ctx.add({ ...shape, ...faint }));
      ctx.grid = [];
      for (let lat = -60; lat <= 60; lat += 30) line(ggs.aid.latLine(lat));
      for (let lng = -150; lng <= 180; lng += 30) line(ggs.aid.lngLine(lng));
    },
  });
})();
