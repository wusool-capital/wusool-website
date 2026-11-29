// The consent banner's top glow: a soft mesh gradient of flowing colour, in
// the spirit of a WebGL gradient wave but drawn on a small 2D canvas, so it
// needs no library and costs a few thousand pixels per frame.
//
// Each layer is a colour from the site tokens. Its strength at a point is a
// smooth wave pattern of sines and cosines, bent by a second sine so the
// bands flow instead of marching in straight lines:
//
//   n = ½ + ¼·( sin(fx·X + flow·t + 1.7·sin(fy·Y + speed·t + seed))
//             + cos(0.53·fx·X − 0.6·flow·t + fy·Y + seed) )
//   layer strength = smoothstep(lo, hi, n)³
//
// Layers are blended one over the next on the banner's navy, and the glow
// fades out toward the bottom so the text stays clear. X and Y are CSS pixels
// divided by 300 and 60. It moves for the first 12 seconds and then rests, so a
// banner nobody answers costs nothing. Under prefers-reduced-motion it draws
// one frame.
type RGB = [number, number, number];
interface Layer {
  token: string; // CSS custom property holding the colour
  fx: number;
  fy: number;
  flow: number; // sideways drift, radians per second
  speed: number; // wobble speed, radians per second
  seed: number;
  lo: number; // strength is 0 below this noise value
  hi: number; // and 1 above this one
}
const LAYERS: Layer[] = [
  {
    token: "--flow",
    fx: 2.4,
    fy: 2.1,
    flow: 0.7,
    speed: 0.5,
    seed: 1.1,
    lo: 0.3,
    hi: 0.75,
  },
  {
    token: "--sky",
    fx: 3.1,
    fy: 2.8,
    flow: -0.55,
    speed: 0.4,
    seed: 4.2,
    lo: 0.4,
    hi: 0.85,
  },
  {
    token: "--sky-soft",
    fx: 3.9,
    fy: 3.4,
    flow: 0.4,
    speed: 0.6,
    seed: 7.7,
    lo: 0.55,
    hi: 0.95,
  },
];
const SCALE = 4; // CSS pixels per canvas pixel; the glow is soft anyway
const RUN_MS = 12000; // how long it moves before it rests
const banner = document.getElementById("site-choices-panel");
const canvas = banner?.querySelector("canvas");
const ctx = canvas?.getContext("2d");

const smoothstep = (lo: number, hi: number, v: number) => {
  const k = Math.min(1, Math.max(0, (v - lo) / (hi - lo)));
  return k * k * (3 - 2 * k);
};

if (banner && canvas && ctx) {
  // Reads a token as red, green, blue. Setting fillStyle normalises any CSS
  // colour to "#rrggbb" or "rgba(r, g, b, a)".
  const rgbOf = (token: string): RGB => {
    ctx.fillStyle = getComputedStyle(banner).getPropertyValue(token).trim();
    const c = String(ctx.fillStyle);
    const n = c.startsWith("#")
      ? [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16))
      : (c.match(/[\d.]+/g) ?? []).map(Number);
    return [n[0] ?? 0, n[1] ?? 0, n[2] ?? 0];
  };
  const base = rgbOf("--navy");
  const colours = LAYERS.map((layer) => rgbOf(layer.token));
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let frame = 0;

  let image: ImageData | undefined;
  const draw = (ms: number) => {
    const w = Math.ceil(canvas.clientWidth / SCALE);
    const h = Math.ceil(canvas.clientHeight / SCALE);
    if (!w || !h) return;
    if (!image || canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      image = ctx.createImageData(w, h);
    }
    const data = image.data;
    const t = ms / 1000;
    for (let j = 0; j < h; j++) {
      const Y = (j * SCALE) / 60;
      const fade = (1 - j / h) ** 1.5;
      for (let i = 0; i < w; i++) {
        const X = (i * SCALE) / 300;
        let [r, g, b] = base;
        for (const [n, L] of LAYERS.entries()) {
          const noise =
            0.5 +
            0.25 *
              (Math.sin(
                L.fx * X +
                  L.flow * t +
                  1.7 * Math.sin(L.fy * Y + L.speed * t + L.seed),
              ) +
                Math.cos(
                  0.53 * L.fx * X - 0.6 * L.flow * t + L.fy * Y + L.seed,
                ));
          const a = smoothstep(L.lo, L.hi, noise) ** 3;
          const [cr, cg, cb] = colours[n] ?? base;
          r = r * (1 - a) + cr * a;
          g = g * (1 - a) + cg * a;
          b = b * (1 - a) + cb * a;
        }
        const k = 4 * (j * w + i);
        data[k] = r;
        data[k + 1] = g;
        data[k + 2] = b;
        data[k + 3] = 255 * fade;
      }
    }
    ctx.putImageData(image, 0, 0);
  };

  let began = -1;
  const loop = (ms: number) => {
    if (began < 0) began = ms;
    draw(ms);
    if (ms - began < RUN_MS) frame = requestAnimationFrame(loop);
  };

  // Runs only while the banner is on screen; hidden banners cost nothing.
  new IntersectionObserver(([entry]) => {
    cancelAnimationFrame(frame);
    if (!entry?.isIntersecting) return;
    if (still) draw(0);
    else frame = requestAnimationFrame(loop);
  }).observe(canvas);
}
