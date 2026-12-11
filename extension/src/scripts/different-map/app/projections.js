// Map projections for the Different map board. forward takes a longitude (relative to the map's
// middle) and latitude in radians and gives x, y with y up. All three have x proportional to the
// longitude along each row, so row(y) gives that row's latitude and k with longitude = x * k (or
// null off the map), which lets the board draw a row at a time; inverse is built from it.
// `edge` is how far the map reaches at the poles and the date line. Maths only.
// To add one: an entry here and a choice in ../meta.js.
(() => {
  const MERC_MAX = (85 * Math.PI) / 180;

  const mercator = {
    edge: { x: Math.PI, y: Math.log(Math.tan(Math.PI / 4 + MERC_MAX / 2)) },
    forward: (l, p) => [l, Math.log(Math.tan(Math.PI / 4 + Math.max(-MERC_MAX, Math.min(MERC_MAX, p)) / 2))],
    row: y => [2 * Math.atan(Math.exp(y)) - Math.PI / 2, 1],
  };

  const plateCarree = {
    edge: { x: Math.PI, y: Math.PI / 2 },
    forward: (l, p) => [l, p],
    row: y => (Math.abs(y) <= Math.PI / 2 ? [y, 1] : null),
  };

  // Equal Earth (Šavrič, Patterson and Jenny, 2018).
  const [A1, A2, A3, A4] = [1.340264, -0.081106, 0.000893, 0.003796];
  const K = Math.sqrt(3) / 2;
  const eeY = t => t * (A1 + t * t * (A2 + t ** 4 * (A3 + A4 * t * t)));
  const eeDy = t => A1 + t * t * (3 * A2 + t ** 4 * (7 * A3 + 9 * A4 * t * t));
  const equalEarth = {
    edge: { x: (2 * Math.PI) / (Math.sqrt(3) * A1), y: eeY(Math.PI / 3) },
    forward(l, p) {
      const t = Math.asin(K * Math.sin(p));
      return [(2 * Math.sqrt(3) * l * Math.cos(t)) / (3 * eeDy(t)), eeY(t)];
    },
    row(y) {
      if (Math.abs(y) > eeY(Math.PI / 3)) return null;
      // Newton's method from y / A1, which is close: a few steps
      let t = y / A1;
      for (let i = 0; i < 20; i++) {
        const d = (eeY(t) - y) / eeDy(t);
        t -= d;
        if (Math.abs(d) < 1e-12) break;
      }
      return [Math.asin(Math.sin(t) / K), (3 * eeDy(t)) / (2 * Math.sqrt(3) * Math.cos(t))];
    },
  };

  const all = { mercator, 'plate-carree': plateCarree, 'equal-earth': equalEarth };
  for (const p of Object.values(all))
    p.inverse = (x, y) => {
      const r = p.row(y);
      return r && [x * r[1], r[0]];
    };
  globalThis.projections = all;
})();
