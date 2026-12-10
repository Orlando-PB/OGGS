// Map markers shared by the boards (flag-guess and jack-guess load this file by relative path):
// the guess pin, the flag on the round's real spot and the dashed line between them. Drawing
// only. Nothing here reads or sends anything.
(() => {
  const FLAG = 'M-3.5,7 V-7.5 M-3.5,-7.5 L7,-4 L-3.5,-0.5 Z';
  const INK = '#1f2a44';
  const GREEN = '#2b8a3e';
  const flagPath = new Path2D(FLAG);

  // SVG for the answer: the line and a flag in a green disc, placed with setAnswer().
  const answerSvg = `
    <line stroke="${INK}" stroke-width="2.5" stroke-dasharray="7 6" stroke-linecap="round" opacity=".75"/>
    <g class="flag"><circle r="13" fill="${GREEN}" stroke="#fff" stroke-width="3"/>
      <path d="${FLAG}" fill="#fff" stroke="#fff" stroke-width="2" stroke-linejoin="round"/></g>`;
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
    ctx.translate(ax, ay);

    ctx.fillStyle = GREEN;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 13, 0, 2 * Math.PI);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.fill(flagPath);
    ctx.stroke(flagPath);
    ctx.restore();
  }

  globalThis.marks = { answerSvg, setAnswer, setPin, drawPin, pinSvg, drawAnswer };
})();
