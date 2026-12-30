const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

export const rgb = (hex) => {
  const h = hex.replace('#', '');
  const f = h.length === 3 ? [...h].map((c) => c + c).join('') : h;
  return [0, 2, 4].map((i) => parseInt(f.slice(i, i + 2), 16));
};
export const hex = (c) => '#' + c.map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('');

export const toLinear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
export const toSrgb = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

export const mix = (a, b, t) => {
  const [p, q] = [rgb(a), rgb(b)];
  return hex(p.map((v, i) => v + (q[i] - v) * t));
};
export const lighten = (c, t) => mix(c, '#ffffff', t);
export const luminance = (c) => {
  const [r, g, b] = rgb(c).map((v) => toLinear(v / 255));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a, b) => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

const toHsl = (c) => {
  const [r, g, b] = rgb(c).map((v) => v / 255);
  const hi = Math.max(r, g, b), lo = Math.min(r, g, b), d = hi - lo, l = (hi + lo) / 2;
  if (!d) return [0, 0, l];
  const h = hi === r ? ((g - b) / d + 6) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, d / (1 - Math.abs(2 * l - 1)), l];
};
const fromHsl = ([h, s, l]) => {
  const a = s * Math.min(l, 1 - l);
  const f = (n) => {
    const k = (n + h / 30) % 12;
    return 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
  };
  return hex([f(0), f(8), f(4)]);
};
/** Darkens while keeping the hue rich instead of greying it like a mix with black. */
export const darken = (c, t) => {
  const [h, s, l] = toHsl(c);
  return fromHsl([h, clamp(s * (1 + t * 0.15)), l * (1 - t)]);
};

/** Hue angle in degrees. */
export const hue = (c) => toHsl(c)[0];

export const INK = '#14163a';
/** Text colour for a background: white where it reads well, otherwise dark ink. */
export const onColor = (bg) => (contrast(bg, '#ffffff') >= 3 ? '#ffffff' : INK);
/** `accent` when it is readable on `bg`, else a lighter or darker version of it that is. */
export const readable = (accent, bg, min = 3) => {
  if (contrast(accent, bg) >= min) return accent;
  const dir = onColor(bg);
  for (let t = 0.12; t < 0.9; t += 0.12) {
    const c = dir === '#ffffff' ? mix(accent, dir, t) : darken(accent, t);
    if (contrast(c, bg) >= min) return c;
  }
  return dir;
};
