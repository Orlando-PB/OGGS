// The Different map board's projection, Hammer (equal-area, an oval with curved parallels, as
// textbook old-world maps use), in degrees: forward(lng, lat) gives x, y with y up; inverse(x, y)
// goes back, or null off the oval. Made for one era, centred on its land. The board calls
// inverse for every pixel. Maths only.
(() => {
  const D = Math.PI / 180;
  const R2 = Math.SQRT2;
  const wrap = l => l - 360 * Math.round(l / 360);

  function hammer(lng0) {
    return {
      box: [-2 * R2, -R2, 2 * R2, R2],
      forward(lng, lat) {
        const h = (wrap(lng - lng0) * D) / 2;
        const c = Math.cos(lat * D);
        const z = Math.sqrt(1 + c * Math.cos(h));
        return [(2 * R2 * c * Math.sin(h)) / z, (R2 * Math.sin(lat * D)) / z];
      },
      inverse(x, y) {
        if ((x * x) / 8 + (y * y) / 2 > 1) return null;
        const z = Math.sqrt(Math.max(0, 1 - (x / 4) ** 2 - (y / 2) ** 2));
        const lng = 2 * Math.atan2(z * x, 2 * (2 * z * z - 1));
        return [wrap(lng0 + lng / D), Math.asin(Math.max(-1, Math.min(1, z * y))) / D];
      },
    };
  }

  globalThis.projections = { hammer };
})();
