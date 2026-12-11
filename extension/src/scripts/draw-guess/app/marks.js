// The guess pin, shared by the boards (jack-guess loads this file by relative path): GeoGuessr's
// own pin picture, drawn on a canvas or as SVG. Drawing only. Nothing here reads or sends anything.
(() => {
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

  globalThis.marks = { setPin, drawPin, pinSvg };
})();
