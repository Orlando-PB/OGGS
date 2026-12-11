// Different map: the plate maths, shared by app.js and the tests. A map's plates are rotations
// from today to then, as GPlates gives them (pole longitude, latitude, angle in degrees,
// right-handed); turning a point back uses the transpose. Maths only.
(() => {
  const D = Math.PI / 180;
  const vec = (lng, lat) => [
    Math.cos(lat * D) * Math.cos(lng * D),
    Math.cos(lat * D) * Math.sin(lng * D),
    Math.sin(lat * D),
  ];

  function matrix(plng, plat, a) {
    const [x, y, z] = vec(plng, plat);
    const c = Math.cos(a * D);
    const s = Math.sin(a * D);
    const t = 1 - c;
    return [
      [t * x * x + c, t * x * y - s * z, t * x * z + s * y],
      [t * x * y + s * z, t * y * y + c, t * y * z - s * x],
      [t * x * z - s * y, t * y * z + s * x, t * z * z + c],
    ];
  }

  // [lng, lat] on the old globe -> [lat, lng] today and the raster cell it was in, into `out`
  // (reused, as the board calls this for every pixel). ids is the map's raster (top row north,
  // w x h), each cell an index into plates (matrices) plus one.
  const out = [0, 0, 0];
  function back({ ids, w, h, plates }, lng, lat) {
    const x = Math.min(w - 1, Math.max(0, Math.floor(((lng + 180) / 360) * w)));
    const y = Math.min(h - 1, Math.max(0, Math.floor(((90 - lat) / 180) * h)));
    out[2] = y * w + x;
    const m = plates[ids[out[2]] - 1];
    const cl = Math.cos(lat * D);
    const vx = cl * Math.cos(lng * D);
    const vy = cl * Math.sin(lng * D);
    const vz = Math.sin(lat * D);
    // the transpose turns the rotation back
    const a = m[0][0] * vx + m[1][0] * vy + m[2][0] * vz;
    const b = m[0][1] * vx + m[1][1] * vy + m[2][1] * vz;
    const c = m[0][2] * vx + m[1][2] * vy + m[2][2] * vz;
    out[0] = Math.asin(Math.max(-1, Math.min(1, c))) / D;
    out[1] = Math.atan2(b, a) / D;
    return out;
  }

  const today = (map, [lng, lat]) => {
    const [la, ln] = back(map, lng, lat);
    return { lat: la, lng: ln };
  };

  globalThis.plates = { matrix, back, today };
})();
