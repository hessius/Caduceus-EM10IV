// Example pictures for looks: a rough imitation of each look's colour and tone, computed from the same bytes
// that go into LOOKS.BIN. It is not the camera's processing, and leaves out grain, glow, halation and clarity.
const W = 240, H = 160;
// The camera's 12 colours (yellow, orange, orange-red, red, magenta, violet, blue, azure, cyan, teal, green, lime)
// as hue angles. A positive hue value turns a colour towards the previous one in this list, a larger angle.
const ANGLES = [55, 33, 16, 0, 320, 275, 230, 207, 185, 160, 120, 85];
const TINTS = ["f0d838", "f09020", "e86028", "e63939", "e040b0", "9858e8", "3888f0", "30b0e8", "30d0d0", "30c890", "48c048", "a0d838"]
  .map((h) => [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255 - 0.5));
const CURVES = [null, null, null, [0.08, 0.95, -0.25], [0, 1, 0, 0.82], [0, 1, 0.45], [0.07, 0.93, -0.45], [0.14, 0.86, -0.6]];
const clamp = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const s8 = (v) => (v << 24) >> 24;
const s4 = (v) => (v << 28) >> 28;
const toLinear = Array.from({ length: 256 }, (_, i) => (i / 255) ** 2.2);

export function decode({ record, ext, curves }) {
  const r = Uint8Array.from(record.match(/../g), (h) => parseInt(h, 16));
  const e = Uint8Array.from(ext.match(/../g), (h) => parseInt(h, 16));
  const tone = r[32] === 1;
  const c = curves ? Uint8Array.from(curves.match(/../g), (h) => parseInt(h, 16)) : new Uint8Array(8);
  return {
    rgb: [0, 1, 2].map((ch) => [0, 1, 2, 3, 4].map((i) => { const k = ch * 5 + i; return s4(c[k >> 1] >> (4 * (k & 1))); })),
    hue: Array.from(r.subarray(0, 12), s8),
    light: Array.from(r.subarray(12, 24), s8),
    sat: Array.from({ length: 12 }, (_, i) => (tone ? s4(r[38 + (i >> 1)] >> (4 * (i & 1))) : s8(r[33 + i]))),
    tone: tone ? Array.from(r.subarray(33, 38), s8) : [0, 0, 0, 0, 0],
    curve: e[0],
    matrix: Array.from(e.subarray(1, 7), (v) => (s8(v) << e[10]) / 128),
    split: [e[7], e[8]].map((b) => ({ color: b & 15, strength: s4(b >> 4) })),
  };
}

function toneCurve({ tone: [blacks, whites, high, mid, shadow], curve }) {
  const [lo, hi, contrast, gamma = 1] = CURVES[curve] ?? [0, 1, 0];
  return Array.from({ length: 256 }, (_, i) => {
    let v = (i / 255) ** gamma;
    v += contrast * (v * v * (3 - 2 * v) - v);
    v = lo + (hi - lo) * v;
    v += blacks * 0.016 * (1 - v) ** 3 + whites * 0.016 * v ** 3;
    v += shadow * 0.07 * v * (1 - v) ** 2 + high * 0.07 * v * v * (1 - v) + mid * 0.05 * v * (1 - v);
    return clamp(v);
  });
}

function rgbToHsl(r, g, b) {
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  if (!d) return [0, 0, l];
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, d / (1 - Math.abs(2 * l - 1)), l];
}

function hslToRgb(h, s, l) {
  const a = s * Math.min(l, 1 - l);
  return [0, 8, 4].map((n) => {
    const k = (n + h / 30) % 12;
    return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  });
}

// The two camera colours either side of a hue angle, and how far between them it is.
function sector(h) {
  for (let i = 0; i < 12; i++) {
    const a = ANGLES[i], b = ANGLES[(i + 1) % 12];
    const span = (a - b + 360) % 360, at = (a - h + 360) % 360;
    if (at <= span) return [i, (i + 1) % 12, at / span];
  }
  return [0, 0, 0];
}

export function apply(source, look, hueSign) {
  const out = new ImageData(source.width, source.height);
  const [m01, m02, m10, m12, m20, m21] = look.matrix;
  const curve = toneCurve(look);
  const mix = (list, [i, j, t]) => list[i] * (1 - t) + list[j] * t;
  for (let p = 0; p < source.data.length; p += 4) {
    const lr = toLinear[source.data[p]], lg = toLinear[source.data[p + 1]], lb = toLinear[source.data[p + 2]];
    const r = clamp(lr * (1 - m01 - m02) + lg * m01 + lb * m02) ** (1 / 2.2);
    const g = clamp(lr * m10 + lg * (1 - m10 - m12) + lb * m12) ** (1 / 2.2);
    const b = clamp(lr * m20 + lg * m21 + lb * (1 - m20 - m21)) ** (1 / 2.2);
    let [h, s, l] = rgbToHsl(r, g, b);
    const at = sector(h), colourful = s * (1 - Math.abs(2 * l - 1));
    const sat = mix(look.sat, at);
    h = (h + hueSign * 4 * mix(look.hue, at) + 360) % 360;
    l = clamp(l + mix(look.light, at) * 0.025 * colourful);
    s = clamp(s * (1 + sat * (sat < 0 ? 0.2 : 0.12)));
    const rgb = hslToRgb(h, s, l);
    const y = 0.3 * rgb[0] + 0.59 * rgb[1] + 0.11 * rgb[2];
    for (let c = 0; c < 3; c++) {
      let v = curve[Math.round(clamp(rgb[c]) * 255)];
      const [shade, bright] = look.split;
      if (shade.strength && shade.color < 12) v += TINTS[shade.color][c] * shade.strength * 0.07 * (1 - y) ** 2;
      if (bright.strength && bright.color < 12) v += TINTS[bright.color][c] * bright.strength * 0.07 * y * y;
      const at5 = clamp(v) * 4, i = Math.min(3, at5 | 0);
      v += (look.rgb[c][i] * (1 - at5 + i) + look.rgb[c][i + 1] * (at5 - i)) * 0.015;
      out.data[p + c] = v * 255;
    }
    out.data[p + 3] = 255;
  }
  return out;
}

// A drawn scene with sky, foliage, water, warm and cool paint, skin tones and a grey ramp.
function drawSample(ctx) {
  const box = (colour, x, y, w, h) => { ctx.fillStyle = colour; ctx.fillRect(x, y, w, h); };
  const disc = (colour, x, y, r) => { ctx.fillStyle = colour; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); };
  const poly = (colour, ...pts) => {
    ctx.fillStyle = colour; ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.fill();
  };
  const sky = ctx.createLinearGradient(0, 0, 0, 90);
  sky.addColorStop(0, "#3c74b8"); sky.addColorStop(0.7, "#93bbe0"); sky.addColorStop(1, "#f3d3a4");
  box(sky, 0, 0, W, 90);
  disc("#fff3cf", 196, 30, 13);
  for (const [x, y, r] of [[48, 26, 11], [62, 22, 14], [78, 28, 10]]) disc("#f4f1ec", x, y, r);
  poly("#5f7390", [0, 90], [40, 52], [92, 90]);
  poly("#7b8aa0", [60, 90], [126, 46], [200, 90]);
  box("#2f6f8f", 0, 90, W, 26);
  box("#7fb0c4", 120, 96, 60, 2);
  box("#56803a", 0, 112, W, 48);
  for (const [x, y, r, c] of [[18, 92, 22, "#2f5a2a"], [36, 104, 18, "#4f7d2e"], [10, 112, 16, "#8a9a2c"], [46, 88, 11, "#c58a23"]]) disc(c, x, y, r);
  box("#b23a2c", 150, 72, 44, 46);
  poly("#5a3428", [144, 74], [172, 52], [200, 74]);
  box("#f2e8d5", 158, 82, 11, 12); box("#f2c43d", 176, 82, 11, 12); box("#1f5f8b", 166, 100, 13, 18);
  box("#d9691f", 196, 88, 30, 30);
  // portrait
  box("#27406e", 78, 112, 44, 48);
  disc("#3b2418", 100, 88, 21);
  disc("#e6b08e", 100, 94, 17);
  box("#d79a78", 94, 108, 12, 8);
  disc("#3b2418", 93, 91, 2); disc("#3b2418", 107, 91, 2);
  box("#b5524a", 94, 101, 12, 3);
  disc("#c2405a", 138, 130, 8); disc("#7a3d8c", 152, 142, 7); disc("#f0d23a", 134, 148, 6);
  for (let i = 0; i < 8; i++) { const v = Math.round((i / 7) * 245 + 5); box(`rgb(${v},${v},${v})`, 160 + i * 10, 148, 10, 12); }
}

function canvasFrom(paint) {
  const c = Object.assign(document.createElement("canvas"), { width: W, height: H });
  const ctx = c.getContext("2d", { willReadFrequently: true });
  paint(ctx);
  return ctx.getImageData(0, 0, W, H);
}
export const sample = () => canvasFrom(drawSample);

// The visitor's own picture, cropped to the thumbnail's shape. It stays in the browser.
export async function fromFile(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = Math.max(W / img.width, H / img.height);
    return canvasFrom((ctx) => ctx.drawImage(img, (W - img.width * k) / 2, (H - img.height * k) / 2, img.width * k, img.height * k));
  } finally {
    URL.revokeObjectURL(url);
  }
}
