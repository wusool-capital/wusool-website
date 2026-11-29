// The consent banner's glow: a field of two crossing waves, one sine and one
// cosine, drawn on a small canvas that CSS stretches to the banner's width.
//
//   a = sin(2π·x/L1 + 2π·y/L3 − ω1·t)     a wave travelling right
//   b = cos(2π·x/L2 − 2π·y/L3 + ω2·t)     a second one travelling left
//   brightness = (a + b + 2) / 4 · (1 − y/H)²    0 to 1, fading downward
//
// x and y are in CSS pixels. Under prefers-reduced-motion it draws one frame.
const L1 = 260; // wavelength of the sine wave
const L2 = 170; // wavelength of the cosine wave
const L3 = 150; // vertical wavelength, which tilts the wave fronts
const W1 = 0.9; // radians per second
const W2 = 0.6;
const SCALE = 4; // CSS pixels per canvas pixel; the glow is soft anyway
const TAU = Math.PI * 2;

const canvas = document.querySelector<HTMLCanvasElement>(
  "#site-choices-panel canvas",
);
const ctx = canvas?.getContext("2d");

if (canvas && ctx) {
  // The colour comes from the --flow token, set on the canvas as its colour.
  const rgb = getComputedStyle(canvas)
    .color.match(/[\d.]+/g)
    ?.map(Number);
  const [r = 0, g = 0, b = 0] = rgb ?? [];
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let frame = 0;

  const draw = (ms: number) => {
    const w = Math.ceil(canvas.clientWidth / SCALE);
    const h = Math.ceil(canvas.clientHeight / SCALE);
    if (!w || !h) return;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const t = ms / 1000;
    const image = ctx.createImageData(w, h);
    for (let j = 0; j < h; j++) {
      const y = j * SCALE;
      const fade = (1 - j / h) ** 2;
      for (let i = 0; i < w; i++) {
        const x = i * SCALE;
        const a = Math.sin((TAU * x) / L1 + (TAU * y) / L3 - W1 * t);
        const c = Math.cos((TAU * x) / L2 - (TAU * y) / L3 + W2 * t);
        const k = 4 * (j * w + i);
        image.data.set([r, g, b, 255 * ((a + c + 2) / 4) * fade], k);
      }
    }
    ctx.putImageData(image, 0, 0);
  };

  const loop = (ms: number) => {
    draw(ms);
    frame = requestAnimationFrame(loop);
  };

  // Runs only while the banner is on screen; hidden banners cost nothing.
  new IntersectionObserver(([entry]) => {
    cancelAnimationFrame(frame);
    if (!entry?.isIntersecting) return;
    if (still) draw(0);
    else frame = requestAnimationFrame(loop);
  }).observe(canvas);
}
