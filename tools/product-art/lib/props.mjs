/** Materials and small reusable models shared by the product scenes. */
import { at, box, cyl, extrude, fillet, lathe, ngon, polar, repeat, rrect, spline, tube } from './geom.mjs';
import { art, line, lin, path, rect, times } from './svg.mjs';
import { darken, lighten, onColor, readable, rgb } from './color.mjs';
import { fitTitle, text } from './text.mjs';

export const plastic = (c, o) => ({ c, rough: 0.28, ...o });
export const matte = (c, o) => ({ c, rough: 0.62, ...o });
export const rubber = (c, o) => ({ c, rough: 0.8, ...o });
export const paper = (c = '#fbfaf5', o) => ({ c, rough: 0.95, gloss: 0.4, soft: 0.2, ...o });
export const cloth = (c, o) => ({ c, rough: 0.9, gloss: 0.5, sheen: 0.1, soft: 0.25, kind: 'cloth', ...o });
export const wood = (c = '#d8a463', o) => ({ c, rough: 0.55, kind: 'wood', ...o });
export const steel = (c = '#d5dae2', o) => ({ c, rough: 0.22, metal: 1, ...o });
export const glass = (c = '#cfe8f7', alpha = 0.22, o) => ({ c, rough: 0.05, gloss: 3.2, alpha, ...o });
export const glow = (c, v = 0.5) => ({ c, rough: 0.4, glow: v });
export const print = (tex, c = '#ffffff', o) => ({ c, tex, rough: 0.42, ...o });
/** Printed artwork straight from a drawing function. */
export const printed = (w, h, draw, c = '#ffffff', o) => print(art(w, h, draw), c, o);

export const RAINBOW = ['#e5383b', '#ff8c1a', '#ffc929', '#3fae5a', '#1f9bd8', '#4a56d2', '#8b44c9', '#e85aa0', '#7a4a2b', '#22252f', '#17a2a2', '#a3cf3b'];
/** Whether the label or the product name mentions something, which selects a variant of the drawing. */
export const says = ({ label = '', name = '' }, words) => words.test(`${label} ${name}`);
/** Product colours first, then a rainbow (or another palette) without near repeats. */
export const colours = (n, c1, c2, palette = RAINBOW) => {
  const near = (a, b) => Math.hypot(...rgb(a).map((v, k) => v - rgb(b)[k])) < 75;
  const list = [c1, c2, ...palette.filter((c) => !near(c, c1) && !near(c, c2))];
  return Array.from({ length: n }, (_, k) => list[k % list.length]);
};

/** Multi-line label centred in a box. */
export function fitLabel(s, x, y, w, h, fill, face = 'black', maxSize = 400) {
  const t = fitTitle([s], { w, h, face, maxSize });
  return t.lines.map((l) => text(l.s, x, y - t.height / 2 + l.y, l.size, { face, fill, anchor: 'middle', max: w })).join('');
}

/** Generic packaging print: colour block, swoosh and label. */
export const pack = (w, h, c1, c2, label, { icon = '' } = {}) => art(w, h, () => {
  const on = onColor(c1);
  return rect(0, 0, w, h, lin([lighten(c1, 0.14), c1, darken(c1, 0.18)], 25))
    + path(`M0 ${h * 0.72}Q${w * 0.3} ${h * 0.56} ${w * 0.62} ${h * 0.7}T${w} ${h * 0.6}V${h}H0Z`, lin([lighten(c2, 0.2), c2], 90))
    + path(`M0 ${h * 0.82}Q${w * 0.34} ${h * 0.68} ${w * 0.64} ${h * 0.8}T${w} ${h * 0.74}V${h}H0Z`, darken(c1, 0.35))
    + icon
    + (label ? fitLabel(label, w / 2, icon ? h * 0.2 : h * 0.36, w * 0.82, icon ? h * 0.24 : h * 0.4, on) : '');
});

/** Lined name plate, as printed on notebooks and files. */
export const namePlate = (x, y, w, h, c, head) => rect(x, y, w, h, '#ffffff', { rx: h * 0.06 }) + rect(x + w * 0.025, y + h * 0.04, w * 0.95, h * 0.92, 'none', { stroke: c, strokeWidth: h * 0.014, rx: h * 0.045 })
  + fitLabel(head, x + w / 2, y + h * 0.25, w * 0.84, h * 0.25, readable(c, '#ffffff', 4.5))
  + ['Name', 'Class', 'Subject'].map((s, k) => text(s, x + w * 0.08, y + h * (0.56 + k * 0.15), h * 0.085, { face: 'semi', fill: '#5b5d78' }) + line(`M${x + w * 0.32} ${y + h * (0.57 + k * 0.15)}H${x + w * 0.92}`, '#b9bdd2', h * 0.01)).join('');

export const PAGES = art(64, 512, () => rect(0, 0, 64, 512, '#fbf8f0') + times(64, (k) => rect(0, k * 8 + (k % 3), 64, 1.6, k % 5 ? '#ddd6c6' : '#c9c0ac')));
const EDGES = art(512, 64, () => rect(0, 0, 512, 64, '#fbf8f0') + times(64, (k) => rect(k * 8 + (k % 3), 0, 1.6, 64, k % 5 ? '#ddd6c6' : '#c9c0ac')));
/** Paper block whose sheets lie parallel to the xy plane. */
export const pageBlock = (w, h, d) => {
  const e = print(EDGES, '#fbf8f0', { rough: 0.95, gloss: 0.3 }), v = print(PAGES, '#fbf8f0', { rough: 0.95, gloss: 0.3 });
  return box(w, h, d, 0.04, paper(), { left: e, right: e, top: v, bottom: v }, 1);
};

/**
 * Standing book: front cover towards the camera, spine on the left.
 * `hard` adds overhanging boards; `front` is the printed material.
 */
export function volume(w, h, d, { front, jacket, spine, hard = false, r = 0.1 }) {
  const t = hard ? 0.28 : 0.07, over = hard ? 0.32 : 0.02, shell = matte(jacket, { rough: 0.4 });
  const board = rrect(w, h, [0.03, r, r, 0.03], 5);
  return [
    at(extrude(board, t, shell, { bevel: t * 0.35, front, seg: 2 }), { z: d / 2 }),
    at(extrude(board, t, shell, { bevel: t * 0.35, seg: 2 }), { z: -d / 2 }),
    at(pageBlock(w - over - 0.1, h - over * 2, d - t), { x: -over / 2 }),
    at(box(t * 1.6, h, d + t, t * 0.6, shell, spine ? { left: spine } : {}), { x: -w / 2 + t * 0.4 }),
  ];
}

/** Barrel for pens and markers lying along +y; base at the origin. */
const barrel = (pts, m) => lathe(fillet(pts, false, 3), m, { seg: 32 });

export function pencil(c, len = 17, { r = 0.42, tip = c, band = true } = {}) {
  const hexm = plastic(c), woodC = matte('#edc48f');
  const hexagon = ngon(r, 6, 30);
  return [
    at(extrude(hexagon, len - 2.4, hexm, { bevel: 0.04, seg: 1, crease: 20 }), { rx: -90, y: (len - 2.4) / 2 }),
    at(lathe([[r * 0.93, 0], [r * 0.36, 1.45]], woodC, { seg: 24 }), { y: len - 2.4 }),
    at(lathe([[r * 0.36, 0], [0.03, 0.72], [0, 0.74]], matte(tip), { seg: 24 }), { y: len - 0.95 }),
    band ? at(cyl(r * 0.95, 0.5, steel('#e8c566')), { y: 0.9 }) : [],
  ];
}
export function ballpen(c, { len = 14, grip = darken(c, 0.35), body = c, clip = steel() } = {}) {
  return [
    barrel([[0, 0], [0.1, 0.02], [0.14, 0.5], [0.34, 1.5], [0.5, 2.1, 0.2], [0.5, len - 1.6, 0.15], [0.42, len - 1.2], [0, len - 1.2]], plastic(body)),
    at(barrel([[0.16, 0], [0.38, 1.1]], steel()), { y: 0.46 }),
    ...repeat(6, (k) => at(cyl(0.55, 0.5, rubber(grip), { bevel: 0.14 }), { y: 2.3 + k * 0.48 })),
    at(cyl(0.53, 0.28, steel()), { y: 5.6 }),
    at(cyl(0.24, 1.1, steel(), { bevel: 0.1 }), { y: len - 0.7 }),
    at(box(0.3, 4.2, 0.12, 0.06, clip), { y: len - 3.6, z: 0.72 }),
    at(box(0.3, 0.3, 0.4, 0.06, clip), { y: len - 1.65, z: 0.55 }),
  ];
}
export function marker(c, { len = 12, r = 0.85, body = '#f7f7fa', word = '' } = {}) {
  const wrap = printed(800, 1370, () => rect(0, 0, 800, 1370, body) + rect(0, 1010, 800, 90, c) + (word ? `<g transform="translate(400 620) rotate(-90)">${text(word, 0, 34, 100, { face: 'black', fill: readable(c, body), anchor: 'middle', max: 640 })}</g>` : ''), body, { rough: 0.3 });
  return [
    at(cyl(r, len * 0.62, wrap, { bevel: 0.12 }), { y: len * 0.31 }),
    at(lathe(fillet([[r * 1.05, 0], [r * 1.05, len * 0.3, 0.2], [r * 0.74, len * 0.38, 0.25], [0, len * 0.38]], false, 4), plastic(c), { seg: 40 }), { y: len * 0.62 }),
    at(box(0.34, len * 0.26, 0.22, 0.1, plastic(darken(c, 0.12))), { y: len * 0.79, z: r * 1.12 }),
  ];
}
export function brush(c, len = 20, { r = 0.42, hair = '#7a4a22', flat = false } = {}) {
  const tip = flat ? [[r * 1.5, 0], [r * 1.65, 1.5], [r * 1.5, 2.4], [0, 2.5]] : [[r, 0], [r * 1.22, 0.9], [r * 0.7, 2], [0.02, 2.9]];
  return [
    lathe(fillet([[0, 0], [r * 0.55, 0.05, 0.1], [r * 0.7, len * 0.3], [r * 1.05, len * 0.62, 1], [r * 0.7, len * 0.74]], false, 6), plastic(c), { seg: 28 }),
    at(lathe([[r * 0.74, 0], [r * 0.82, 0.2], [r * 0.78, 0.4], [r * 0.9, 1.4], [r * (flat ? 1.5 : 1), 2.6]], steel(), { seg: 28, flat: flat ? 0.6 : 1 }), { y: len * 0.735 }),
    at(lathe(tip, matte(hair, { rough: 0.8 }), { seg: 28, flat: flat ? 0.45 : 1 }), { y: len * 0.735 + 2.6 }),
  ];
}
export const ruler = (c, len = 18, w = 2.6) => {
  const tex = art(1200, 180, () => rect(0, 0, 1200, 180, c) + times(61, (k) => rect(28 + k * 19, 0, 3, k % 10 ? (k % 5 ? 38 : 54) : 76, onColor(c))) + times(7, (k) => text(String(k * 2), 32 + k * 190, 128, 46, { face: 'bold', fill: onColor(c), anchor: 'middle' })));
  return box(len, w, 0.22, 0.08, plastic(c), { front: print(tex, c, { rough: 0.2 }) });
};

/** Open-topped box made of walls; origin at the centre of its base. */
export const bin = (w, h, d, m, { t = 0.3, r = 0.12, front = m, floor = m } = {}) => [
  at(box(w, t, d, t * 0.4, floor), { y: t / 2 }),
  at(box(w, h, t, r, m, { front }), { y: h / 2, z: d / 2 - t / 2 }),
  at(box(w, h, t, r, m), { y: h / 2, z: -d / 2 + t / 2 }),
  at(box(t, h, d - t, r, m), { y: h / 2, x: w / 2 - t / 2 }),
  at(box(t, h, d - t, r, m), { y: h / 2, x: -w / 2 + t / 2 }),
];
/** Round open cup standing on the origin. */
export const cup = (r, h, m, { r2 = r * 1.08, t = 0.25 } = {}) => lathe(fillet([[0, 0], [r, 0, 0.3], [r2, h, 0.1], [r2 - t, h, 0.1], [r - t, t], [0, t]], false, 5), m);

/** Row of wire rings joining a cover's edge at x = 0, along y. */
export const wireRings = (h, n, r, m = steel('#b9bfca')) => repeat(n, (k, t) => [-0.12, 0.12].map((o) =>
  at(tube(Array.from({ length: 24 }, (_, j) => { const [a, b] = polar(r, j * 15); return [a, 0, b]; }), 0.055, m, { closed: true, seg: 8 }), { y: (t - 0.5) * h + o })));

export const zip = (pts, c = '#2b2e3a', r = 0.16) => [tube(pts, r, rubber(c), { seg: 10 }), tube(pts.map(([x, y, z]) => [x, y, z + r * 0.75]), r * 0.35, steel('#c3c8d2'), { seg: 6 })];

/** Points a y-aligned part from a to b. */
export function aim(parts, a, b) {
  const d = b.map((v, k) => v - a[k]), l = Math.hypot(...d);
  const tilt = (Math.acos(d[1] / l) * 180) / Math.PI, turn = (Math.atan2(d[0], d[2]) * 180) / Math.PI;
  return at(at(parts, { rx: tilt }), { ry: turn, x: a[0], y: a[1], z: a[2] });
}

/** Rewrites texture coordinates so that a part shows one cell of an atlas. */
export const cellOf = (parts, u, v, w, h) => parts.flat(9).map((q) => ({ ...q, t: q.t.map((c, k) => (k % 2 ? v + c * h : u + c * w)) }));

export const cable = (pts, r, c, closed = false) => tube(spline(pts, 12, closed), r, rubber(c, { rough: 0.5 }), { seg: 12, closed });
export const badgeOn = (w, h, label, bg, fg = onColor(bg)) => printed(600, Math.round((600 * h) / w), (a, b) => rect(0, 0, a, b, bg) + fitLabel(label, a / 2, b / 2, a * 0.84, b * 0.7, fg), bg);
export const plate = (w, h, r, t, mat, edge = mat) => extrude(rrect(w, h, r), t, edge, { bevel: Math.min(t * 0.3, 0.1), front: mat, seg: 2 });
