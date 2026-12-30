/** Tiny SVG writer: art() collects the gradients and filters used by the drawing it wraps. */
let defs = [];
const add = (make) => {
  const id = `d${defs.length}`;
  defs.push(make(id));
  return `url(#${id})`;
};

export function art(w, h, draw) {
  const outer = defs;
  defs = [];
  const body = draw(w, h);
  const svg = `<defs>${defs.join('')}</defs>${body}`;
  defs = outer;
  return { svg, w, h };
}

const stops = (list) => list.map((s, k) => {
  const [c, o = 1, at = k / (list.length - 1)] = Array.isArray(s) ? s : [s];
  return `<stop offset="${at}" stop-color="${c}" stop-opacity="${o}"/>`;
}).join('');
/** Linear gradient; angle 0 runs downwards, 90 runs to the right. */
export const lin = (list, angle = 0) => {
  const g = (angle * Math.PI) / 180, x = Math.sin(g) / 2, y = Math.cos(g) / 2;
  return add((id) => `<linearGradient id="${id}" x1="${0.5 - x}" y1="${0.5 - y}" x2="${0.5 + x}" y2="${0.5 + y}">${stops(list)}</linearGradient>`);
};
export const rad = (list, cx = 0.5, cy = 0.5, r = 0.6) =>
  add((id) => `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}">${stops(list)}</radialGradient>`);
export const clip = (shape) => add((id) => `<clipPath id="${id}">${shape}</clipPath>`);
export const drop = (blur = 8, dy = 6, o = 0.3) =>
  add((id) => `<filter id="${id}" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="${dy}" stdDeviation="${blur}" flood-color="#0a0b2a" flood-opacity="${o}"/></filter>`);

const attrs = (o) => Object.entries(o).map(([k, v]) => ` ${k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())}="${v}"`).join('');
export const rect = (x, y, w, h, fill, o = {}) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"${attrs(o)}/>`;
export const circle = (x, y, r, fill, o = {}) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"${attrs(o)}/>`;
export const oval = (x, y, rx, ry, fill, o = {}) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}"${attrs(o)}/>`;
export const path = (d, fill, o = {}) => `<path d="${d}" fill="${fill}"${attrs(o)}/>`;
export const line = (d, stroke, w, o = {}) => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${attrs(o)}/>`;
export const times = (n, f) => Array.from({ length: n }, (_, k) => f(k)).join('');
/** Star or burst outline around the origin. */
export const star = (n, r1, r2, x = 0, y = 0, turn = -90) => `M${Array.from({ length: n * 2 }, (_, k) => {
  const g = ((turn + (k * 180) / n) * Math.PI) / 180, r = k % 2 ? r2 : r1;
  return `${(x + r * Math.cos(g)).toFixed(1)} ${(y + r * Math.sin(g)).toFixed(1)}`;
}).join('L')}Z`;
