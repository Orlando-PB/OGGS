// Map markers shared by the boards (flag-guess and jack-guess load this file by relative path):
// the guess pin, a GeoGuessr-style pin on the round's real spot and the dashed line between
// them. Drawing only. Nothing here reads or sends anything.
(() => {
  // The answer marker looks like GeoGuessr's own correct-location pin: a red teardrop with a
  // white middle and a red dot, 32x37 with its tip on the spot (0,0).
  const OUTER = 'M0,0 C-6,-8 -16,-12 -16,-21 A16,16 0 1 1 16,-21 C16,-12 6,-8 0,0Z';
  const INNER = 'M0,-6.5 C-4,-11 -10,-14.5 -10,-21 A10,10 0 1 1 10,-21 C10,-14.5 4,-11 0,-6.5Z';
  const DOT = { y: -23.5, r: 4 };
  const INK = '#1f2a44';
  const RED = '#dc2626';
  const RIM = '#a51c1c';
  const paths = { outer: new Path2D(OUTER), inner: new Path2D(INNER) };

  // SVG for the answer: the line and the pin, placed with setAnswer().
  const answerSvg = `
    <line stroke="${INK}" stroke-width="2.5" stroke-dasharray="7 6" stroke-linecap="round" opacity=".75"/>
    <g class="flag"><path d="${OUTER}" fill="${RED}" stroke="${RIM}" stroke-width="1.5" stroke-linejoin="round"/>
      <path d="${INNER}" fill="#fff"/><circle cy="${DOT.y}" r="${DOT.r}" fill="${RED}"/></g>`;
  function setAnswer(layer, [gx, gy], [ax, ay]) {
    layer.querySelector('.flag').setAttribute('transform', `translate(${ax},${ay})`);
    const line = layer.querySelector('line');
    for (const [k, v] of Object.entries({ x1: gx, y1: gy, x2: ax, y2: ay })) line.setAttribute(k, v);
  }

  // GeoGuessr's own pin picture, sent by the page ('pin' { src, w, h }, core/pins.js). Each board
  // passes its redraw, run once the picture has loaded.
  let pin = null;
  function setPin({ src, w, h }, redraw) {
    const img = new Image();
    img.onload = () => {
      pin = { img, w, h };
      redraw?.();
    };
    img.src = src;
  }
  // The pin with its tip on x, y, at its size on the page whatever the canvas's own size.
  // Nothing until the picture is in.
  function drawPin(ctx, [x, y], alpha = 1) {
    if (!pin) return;
    const scale = ctx.canvas.width / (ctx.canvas.clientWidth || ctx.canvas.width);
    const [w, h] = [pin.w * scale, pin.h * scale];
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.drawImage(pin.img, x - w / 2, y - h, w, h);
    ctx.restore();
  }
  // The same picture as SVG, tip at 0,0, for boards drawn in SVG. scale is SVG units per CSS px.
  function pinSvg(scale) {
    if (!pin) return '';
    const [w, h] = [pin.w * scale, pin.h * scale];
    return `<image href="${pin.img.src}" x="${-w / 2}" y="${-h}" width="${w}" height="${h}"/>`;
  }

  // Canvas version of the answer, for boards drawn on a canvas.
  function drawAnswer(ctx, [gx, gy], [ax, ay]) {
    ctx.save();
    ctx.globalAlpha = 0.75;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.setLineDash([7, 6]);
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.lineTo(ax, ay);
    ctx.stroke();

    ctx.globalAlpha = 1;
    ctx.setLineDash([]);
    // at its size on the page, like drawPin
    const scale = ctx.canvas.width / (ctx.canvas.clientWidth || ctx.canvas.width);
    ctx.translate(ax, ay);
    ctx.scale(scale, scale);
    ctx.fillStyle = RED;
    ctx.strokeStyle = RIM;
    ctx.lineWidth = 1.5;
    ctx.lineJoin = 'round';
    ctx.fill(paths.outer);
    ctx.stroke(paths.outer);
    ctx.fillStyle = '#fff';
    ctx.fill(paths.inner);
    ctx.fillStyle = RED;
    ctx.beginPath();
    ctx.arc(0, DOT.y, DOT.r, 0, 2 * Math.PI);
    ctx.fill();
    ctx.restore();
  }

  globalThis.marks = { answerSvg, setAnswer, setPin, drawPin, pinSvg, drawAnswer };
})();
