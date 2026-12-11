// The Different map board's projection, Equal Earth, in degrees: forward(lng, lat) gives x, y
// with y up; inverse(x, y) goes back, or null off the map. Made for one era, centred on its land.
// The board calls inverse for every pixel. Maths only.
(() => {
  const D = Math.PI / 180;
  const wrap = l => l - 360 * Math.round(l / 360);

  // Equal Earth (Šavrič, Patterson and Jenny, 2018), the whole world around lng0.
  const [A1, A2, A3, A4] = [1.340264, -0.081106, 0.000893, 0.003796];
  const K = Math.sqrt(3) / 2;
  const eeY = t => t * (A1 + t * t * (A2 + t ** 4 * (A3 + A4 * t * t)));
  const eeDy = t => A1 + t * t * (3 * A2 + t ** 4 * (7 * A3 + 9 * A4 * t * t));
  const TOP = eeY(Math.PI / 3);
  function equalEarth(lng0) {
    // A row of pixels shares its y, so the last row's latitude is kept.
    let row = { y: Number.NaN };
    function rowAt(y) {
      if (y === row.y) return row;
      let t = y / A1;
      for (let i = 0; i < 20; i++) {
        const d = (eeY(t) - y) / eeDy(t);
        t -= d;
        if (Math.abs(d) < 1e-12) break;
      }
      row = { y, lat: Math.asin(Math.sin(t) / K) / D, k: (3 * eeDy(t)) / (2 * Math.sqrt(3) * Math.cos(t)) };
      return row;
    }
    const forward = (lng, lat) => {
      const t = Math.asin(K * Math.sin(lat * D));
      return [(2 * Math.sqrt(3) * wrap(lng - lng0) * D * Math.cos(t)) / (3 * eeDy(t)), eeY(t)];
    };
    const halfW = (2 * Math.PI) / (Math.sqrt(3) * A1);
    return {
      box: [-halfW, -TOP, halfW, TOP],
      forward,
      inverse(x, y) {
        if (Math.abs(y) > TOP) return null;
        const r = rowAt(y);
        const l = x * r.k;
        return Math.abs(l) > Math.PI ? null : [wrap(lng0 + l / D), r.lat];
      },
    };
  }

  globalThis.projections = { equalEarth };
})();
