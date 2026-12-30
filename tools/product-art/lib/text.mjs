/**
 * Text for SVG artwork. Widths come from the same rasteriser that draws the final image: a string that has
 * not been measured yet gets an estimate and is queued, and settle() redraws until everything is exact.
 */
import sharp from 'sharp';

const FACES = {
  black: { weight: 900, stack: ['Noto Sans', 'Segoe UI', 'Arial'] },
  bold: { weight: 700, stack: ['Noto Sans', 'Segoe UI', 'Arial'] },
  semi: { weight: 600, stack: ['Noto Sans', 'Segoe UI', 'Arial'] },
  sans: { weight: 400, stack: ['Noto Sans', 'Segoe UI', 'Arial'] },
  tight: { weight: 700, stack: ['Noto Sans Condensed', 'Bahnschrift', 'Arial Narrow', 'Arial'] },
  poster: { weight: 400, stack: ['Anton', 'Impact', 'Arial Black', 'Arial'] },
  serif: { weight: 700, stack: ['Noto Serif', 'Cambria', 'Georgia', 'Times New Roman'] },
  hand: { weight: 700, stack: ['Kalam', 'Segoe Print', 'Comic Sans MS', 'Arial'] },
};
const INDIC = /[\u0900-\u097f]/;
const INDIC_STACK = ['Noto Sans Devanagari', 'Nirmala UI', 'Mangal'];

export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const family = {};
const widths = new Map();
const pending = new Set();

async function inkWidth(font, weight, s) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${120 + s.length * 110}" height="190"><rect width="100%" height="100%" fill="#fff"/><text x="60" y="125" font-family="${esc(font)}" font-weight="${weight}" font-size="100">${esc(s)}</text></svg>`;
  const { info } = await sharp(Buffer.from(svg)).trim({ background: '#ffffff', threshold: 20 }).raw().toBuffer({ resolveWithObject: true });
  return info.width / 100;
}

/** Picks the first installed font of every stack (a missing family measures like a nonsense one). */
export async function loadFonts() {
  const probe = 'Rag 2026 mWi', missing = await inkWidth('No Such Family Here', 400, probe);
  const pick = async (stack) => {
    for (const name of stack) if ((await inkWidth(name, 400, probe)) !== missing) return name;
    return 'sans-serif';
  };
  const indic = await pick(INDIC_STACK);
  for (const [face, { weight, stack }] of Object.entries(FACES)) family[face] = { latin: await pick(stack), indic, weight };
  return family;
}

const fontOf = (face, s) => (INDIC.test(s) ? family[face].indic : family[face].latin);

/** Width of a string at font-size 1. */
export function measure(s, face = 'bold') {
  s = String(s);
  if (!s.trim()) return 0;
  const id = `${face}|${s}`;
  if (widths.has(id)) return widths.get(id);
  pending.add(id);
  return s.length * 0.56;
}

/** Runs a synchronous drawing function until all the text it measured has exact widths. */
export async function settle(draw) {
  for (;;) {
    pending.clear();
    const result = draw();
    if (!pending.size) return result;
    await Promise.all([...pending].map(async (id) => {
      const at = id.indexOf('|'), face = id.slice(0, at), s = id.slice(at + 1);
      widths.set(id, await inkWidth(fontOf(face, s), family[face].weight, s));
    }));
  }
}

/** One line of text, shrunk to `max` width when needed. */
export function text(s, x, y, size, { face = 'bold', fill = '#fff', anchor = 'start', max = 0, track = 0, extra = '' } = {}) {
  s = String(s);
  if (!s) return '';
  const w = measure(s, face) + (track * (s.length - 1)) / size;
  if (max && w * size > max) {
    track *= max / (w * size);
    size = max / w;
  }
  const spacing = track ? ` letter-spacing="${track.toFixed(2)}"` : '';
  return `<text x="${x}" y="${y}" font-family="${esc(fontOf(face, s))}" font-weight="${family[face].weight}" font-size="${size.toFixed(2)}" fill="${fill}" text-anchor="${anchor}"${spacing} ${extra}>${esc(s)}</text>`;
}

/** All ways to break words into n lines, reduced to the one with the shortest longest line. */
function wrap(words, n, face) {
  let best = null;
  const go = (from, left, acc) => {
    if (left === 1) {
      const lines = [...acc, words.slice(from).join(' ')];
      const w = Math.max(...lines.map((l) => measure(l, face)));
      if (!best || w < best.w) best = { w, lines };
      return;
    }
    for (let k = from + 1; k <= words.length - left + 1; k++) go(k, left - 1, [...acc, words.slice(from, k).join(' ')]);
  };
  if (n <= words.length) go(0, n, []);
  return best?.lines;
}

/**
 * Fits a title into a box. Keeps the given line breaks unless re-wrapping allows clearly larger type.
 * Short lines may grow up to `swell` times the base size. Returns { lines: [{ s, size, y }], height, size }.
 */
export function fitTitle(lines, { w, h, face = 'black', maxSize = 150, lead = 1.02, swell = 1.4 }) {
  const measured = (set) => {
    const units = set.map((l) => measure(l, face) || 1), widest = Math.max(...units);
    const base = Math.min(maxSize, w / widest, h / (set.length * lead));
    const grow = set.length > 3 ? Math.min(swell, 1.12) : swell;
    const sizes = units.map((u) => Math.min(base * grow, w / u, maxSize));
    const total = sizes.reduce((s, v) => s + v, 0) * lead;
    if (total > h) {
      const spare = Math.max(0, h / lead - base * set.length), extra = total / lead - base * set.length;
      sizes.forEach((v, k) => { sizes[k] = base + (v - base) * (extra ? spare / extra : 0); });
    }
    return { set, sizes, base };
  };
  const words = lines.join(' ').split(/\s+/).filter(Boolean);
  let best = measured(lines.filter(Boolean));
  for (let n = 1; n <= Math.min(5, words.length); n++) {
    const set = wrap(words, n, face), m = set && measured(set);
    if (m && m.base > best.base * 1.18) best = m;
  }
  let y = 0;
  const out = best.set.map((s, k) => {
    const size = best.sizes[k];
    y += size * (k ? lead : 0.8);
    return { s, size, y };
  });
  return { lines: out, height: y + best.sizes.at(-1) * 0.2, size: best.base };
}
