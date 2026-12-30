import { at, box, cyl, extrude, fillet, lathe, patch, polar, repeat, rod, rrect, sheet, sphere, spline, tube } from '../geom.mjs';
import { art, circle, lin, line, path, rect, star, times } from '../svg.mjs';
import { darken, lighten, luminance, mix, onColor, readable } from '../color.mjs';
import { motif } from '../motifs.mjs';
import { text } from '../text.mjs';
import { RAINBOW, cable, cellOf, fitLabel, glow, matte, plastic, plate, print, printed, rubber, says, steel } from '../props.mjs';

const slab = (w, h, d, r, m, o) => extrude(rrect(w, h, r, 10), d, m, { bevel: d * 0.32, seg: 5, ...o });
/** Grid of raised keys that share one printed atlas. */
const keypad = (labels, cols, { w, h, dx, dy, z, r = 0.25, depth = 0.4, colour, ink }) => {
  const rows = Math.ceil(labels.length / cols), cw = 160, ch = Math.round((160 * h) / w);
  const atlas = print(art(cols * cw, rows * ch, () => labels.map((s, k) => {
    const c = colour(s, k), x = (k % cols) * cw, y = Math.floor(k / cols) * ch;
    return rect(x, y, cw, ch, c) + text(s, x + cw / 2, y + ch * 0.68, ch * 0.5, { face: 'bold', fill: ink?.(s, k) ?? onColor(c), anchor: 'middle', max: cw * 0.74 });
  }).join('')), '#888888', { rough: 0.45 });
  return labels.map((s, k) => {
    const [c, l] = [k % cols, Math.floor(k / cols)], cap = matte(darken(colour(s, k), 0.12), { rough: 0.45 });
    const key = extrude(rrect(w, h, r, 4), depth, cap, { bevel: 0.1, seg: 2, front: atlas });
    return at([key[0], ...cellOf([key[1]], c / cols, l / rows, 1 / cols, 1 / rows)], { x: (c - (cols - 1) / 2) * dx, y: ((rows - 1) / 2 - l) * dy, z });
  });
};

const deskCalculator = ({ c1, c2, label }) => {
  const [w, h] = [14, 18.4], light = mix(c1, '#ffffff', luminance(c1) > 0.4 ? 0.7 : 0.84), accent = new Set(['GST+', 'GST−', 'AC', '=']);
  const lcd = printed(1100, 300, (a, b) => rect(0, 0, a, b, lin(['#cfe3cf', '#b3ccb6'])) + text('GST+', 40, 74, 54, { face: 'bold', fill: '#22352a' }) + text('1,180.00', a - 50, b - 60, 170, { face: 'bold', fill: '#17271d', anchor: 'end' }), '#c4dac5', { rough: 0.15 });
  const keys = ['GST+', 'GST−', '%', '√', 'AC', 'MRC', '7', '8', '9', '÷', 'M−', '4', '5', '6', '×', 'M+', '1', '2', '3', '−', '0', '00', '.', '=', '+'];
  return {
    parts: at([slab(w, h, 1.8, 1.4, plastic(c1, { rough: 0.4 })), at(plate(w - 1.2, 4.8, 0.5, 0.2, matte('#14161f'), matte('#14161f')), { y: 6.2, z: 0.88 }), at(sheet(w - 2.2, 3.1, lcd), { y: 5.8, z: 1 }), at(sheet(6, 0.8, printed(750, 100, (a, b) => rect(0, 0, a, b, '#14161f') + text(label || 'DESKTOP', 6, 78, 82, { face: 'bold', fill: '#ffffff', max: 700 }), '#14161f')), { x: -2.9, y: 7.95, z: 1 }),
      at(keypad(keys, 5, { w: 2.1, h: 1.7, dx: 2.48, dy: 2.2, z: 0, r: 0.36, depth: 0.7, colour: (s) => (accent.has(s) ? c2 : /^[\d.]+$/.test(s) ? light : mix(c1, '#ffffff', 0.3)) }), { y: -2.7, z: 1 })], { rx: -22 }),
    view: { az: 22, el: 16, dist: 5.5, w: 0.84, h: 0.86 },
  };
};
const calculator = (a) => {
  if (says(a, /desk|basic|gst/i)) return deskCalculator(a);
  const { c1, c2, label } = a;
  const [w, h] = [9.4, 18], face = mix(c1, '#ffffff', 0.05), light = mix(c1, '#ffffff', luminance(c1) > 0.4 ? 0.7 : 0.82);
  const lcd = printed(900, 330, (a, b) => rect(0, 0, a, b, lin(['#cfe3cf', '#b3ccb6'])) + text('sin(30)+√16', 50, 110, 84, { face: 'semi', fill: '#22352a' }) + text('4.5', a - 50, b - 50, 150, { face: 'bold', fill: '#17271d', anchor: 'end' }), '#c4dac5', { rough: 0.15 });
  const fn = ['SHIFT', 'ALPHA', 'MODE', 'ON', 'x²', '√', 'xʸ', 'log', 'ln', 'x⁻¹', 'sin', 'cos', 'tan', '(', ')'], num = ['7', '8', '9', 'DEL', 'AC', '4', '5', '6', '×', '÷', '1', '2', '3', '+', '−', '0', '.', 'EXP', 'Ans', '='];
  return {
    parts: at([slab(w, h, 1.5, [1.7, 1.7, 1.2, 1.2], plastic(face, { rough: 0.4 })), at(plate(w - 1.1, 4.4, 0.5, 0.2, matte('#14161f'), matte('#14161f')), { y: 6.1, z: 0.72 }), at(sheet(w - 1.9, 2.75, lcd), { y: 5.8, z: 0.84 }), at(sheet(4.6, 0.72, printed(640, 100, (a, b) => rect(0, 0, a, b, '#14161f') + text(label || 'SCIENTIFIC', 6, 76, 78, { face: 'bold', fill: '#ffffff', max: 600 }), '#14161f')), { x: -1.5, y: 7.75, z: 0.84 }),
      at(repeat(4, (k) => sheet(0.55, 0.5, matte('#5b3b36')).map((q) => ({ ...q, p: q.p.map((v, j) => (j % 3 ? v : v + 1.7 + k * 0.62)) }))), { y: 7.8, z: 0.84 }),
      at(keypad(fn, 5, { w: 1.34, h: 0.86, dx: 1.62, dy: 1.3, z: 0, r: 0.38, depth: 0.5, colour: (s) => (s === 'ON' || s === 'SHIFT' ? c2 : mix(c1, '#ffffff', 0.24)) }), { y: 1.55, z: 0.85 }),
      at(keypad(num, 5, { w: 1.4, h: 1.16, dx: 1.62, dy: 1.52, z: 0, r: 0.3, depth: 0.55, colour: (s) => (s === 'DEL' || s === 'AC' || s === '=' ? c2 : light) }), { y: -4.5, z: 0.9 })], { rx: -14 }),
    view: { az: 22, el: 14, dist: 5.5, h: 0.86 },
  };
};
const writingPad = ({ c1, c2, label }) => {
  const [w, h] = [17, 25], neon = [readable(c1, '#151924', 6), '#ffe14d', '#59e0ff', readable(c2, '#151924', 5)];
  const screen = printed(900, 1200, (a, b) => rect(0, 0, a, b, lin(['#1c2130', '#10131d'], 40)) + `<g transform="translate(450 430)" fill="none" stroke-linecap="round" stroke-width="15">${line('M-210 90L-60 -150L110 90Z', neon[2], 15)}${line('M-60 -150V90', neon[1], 11, { strokeDasharray: '24 22' })}${circle(180, -130, 62, 'none', { stroke: neon[1], strokeWidth: 14 })}${times(8, (k) => line(`M${180 + 84 * Math.cos(k * 0.785)} ${-130 + 84 * Math.sin(k * 0.785)}L${180 + 112 * Math.cos(k * 0.785)} ${-130 + 112 * Math.sin(k * 0.785)}`, neon[1], 12))}</g>`
    + text(label || 'a² + b² = c²', 450, 700, 124, { face: 'hand', fill: neon[0], anchor: 'middle', max: 720 }) + line('M170 760Q300 730 450 760T740 750', neon[3], 14) + text('Write. Erase. Repeat.', 450, 900, 66, { face: 'hand', fill: '#d7f5e2', anchor: 'middle', max: 660 }) + path(star(5, 48, 20, 170, 1050), neon[1]) + path(star(5, 34, 14, 740, 1040), neon[3]), '#151924', { rough: 0.2 });
  return {
    parts: at([slab(w, h, 0.9, 1.4, plastic(c1)), at(plate(w - 1.8, h - 4.4, 0.6, 0.15, screen, matte('#11141d')), { y: 0.8, z: 0.42 }), at(cyl(0.95, 0.3, plastic('#ffffff')), { rx: 90, y: -h / 2 + 1.35, z: 0.5 }),
      at(rod([0, -6.5, 0], [0, 6, 0], 0.42, plastic(c2)), { x: w / 2 + 1.6, y: 1, z: 1.4, rz: -9 }), at(lathe([[0.4, 0], [0.12, -1.2], [0.1, -1.5]], plastic('#22252f')), { x: w / 2 + 0.6, y: -5.5, z: 1.4, rz: -9 })], { rx: -12 }),
    view: { az: 22, el: 11, dist: 5.5, h: 0.85 },
  };
};
const appGrid = (w, h, c1, c2, title) => {
  const names = [['Maths', 'calculator'], ['Science', 'atom'], ['English', 'abc'], ['Coding', 'code'], ['Maps', 'globe'], ['Music', 'music']], inks = [c1, '#0ea5a4', c2, '#334155', '#2563eb', '#db2777'];
  return rect(0, 0, w, h, lin([lighten(c1, 0.86), '#ffffff', lighten(c2, 0.8)], 30)) + rect(0, 0, w, h * 0.2, c1) + text(title, w * 0.07, h * 0.13, h * 0.09, { face: 'black', fill: onColor(c1) }) + circle(w * 0.9, h * 0.1, h * 0.04, c2)
    + names.map(([s, m], k) => { const cw = w * 0.27, x = w * 0.07 + (k % 3) * w * 0.295, y = h * 0.25 + Math.floor(k / 3) * h * 0.37, ch = h * 0.33; return rect(x, y, cw, ch, inks[k], { rx: 26 }) + motif(m, { a: '#ffd95a', b: '#ffffff', l: '#ffffff', d: darken(inks[k], 0.4) }, x + cw / 2, y + ch * 0.42, ch * 0.62) + text(s, x + cw / 2, y + ch * 0.9, ch * 0.14, { face: 'bold', fill: onColor(inks[k]), anchor: 'middle', max: cw * 0.9 }); }).join('');
};
const tablet = ({ c1, c2, label }) => {
  const [w, h] = [25, 17], ui = c1 === '#1f2937' ? c2 : c1, screen = printed(1500, 1000, (a, b) => appGrid(a, b, luminance(ui) > 0.5 || luminance(ui) < 0.03 ? '#5b14d6' : ui, '#ffb020', label || 'My lessons'), '#ffffff', { rough: 0.12, glow: 0.1 });
  return {
    parts: [at([slab(w, h, 0.85, 1.5, plastic(c1)), at(plate(w - 0.7, h - 0.7, 1.2, 0.1, matte('#0f1118', { rough: 0.15 })), { z: 0.41 }), at(sheet(w - 2.4, h - 2.2, screen), { z: 0.48 }), at(cyl(0.18, 0.06, plastic('#39415a')), { rx: 90, x: -w / 2 + 0.75, z: 0.46 })], { rx: -16 }), at(box(15, 9, 0.4, 0.2, matte(darken(c1, 0.2))), { rx: 32, y: -4.4, z: -4.6 }),
      at([rod([-7.5, 0, 0], [6.2, 0, 0], 0.42, plastic('#f7f8fb')), at(lathe([[0.42, 0], [0.1, 1.5], [0, 1.6]], matte('#d5d9e3')), { rz: -90, x: 6.2 })], { y: -7.8, z: 7.6, ry: 12, x: 1 })],
    view: { az: 22, el: 14, dist: 5.5, w: 0.87 },
  };
};
const headphones = (a) => {
  const { c1, c2 } = a, boom = says(a, /\bmic|headset/i) ? [cable([[10.6, -5.4, 1.6], [10.8, -8.2, 5], [9, -10, 8.6], [5.6, -10.4, 10.6]], 0.34, '#2a2d38'), at(cyl(0.95, 2.4, rubber('#14161f'), { bevel: 0.5 }), { rz: 78, ry: 28, x: 4.8, y: -10.45, z: 11 })] : [];
  const shell = plastic(c1, { rough: 0.3 }), soft = rubber(darken(c1, 0.35), { rough: 0.7 }), arc = (r, a) => Array.from({ length: 41 }, (_, k) => { const [x, y] = polar(r, 180 + a - (k * (180 + 2 * a)) / 40); return [x, y * 1.05, 0]; });
  const cupOf = (s) => at([at(cyl(4.5, 2.6, shell, { bevel: 0.9 }), { rz: 90, x: s * 1.3 }), at(cyl(3.3, 0.5, steel(mix(c2, '#ffffff', 0.2)), { bevel: 0.2 }), { rz: 90, x: s * 2.7 }), at(cyl(2.5, 0.4, shell, { bevel: 0.15 }), { rz: 90, x: s * 2.95 }), at(tube(Array.from({ length: 48 }, (_, k) => { const [y, z] = polar(3.1, k * 7.5); return [0, y * 1.05, z]; }), 1.35, soft, { closed: true, seg: 18 }), { x: -s * 0.4 }), at(cyl(2.6, 0.6, matte('#1a1c25')), { rz: 90, x: -s * 0.3 })], { x: s * 8.3, y: -4.5, rz: s * -5 });
  return {
    parts: [tube(arc(9.4, 8), 1.05, shell, { ry: 0.42, up: [0, 0, 1] }), tube(arc(8.75, -28), 1.5, soft, { ry: 0.6, up: [0, 0, 1] }), [-1, 1].map((s) => [tube([[s * 9.5, -0.6, 0], [s * 9.7, -2.6, 0]], 0.75, steel(mix(c2, '#ffffff', 0.3)), { ry: 0.3, up: [0, 0, 1] }), at(box(0.7, 3.4, 1.9, 0.3, shell), { x: s * 9.9, y: -3.2 })]), cupOf(1), cupOf(-1), boom],
    view: { az: 32, el: 13, dist: 6, w: 0.82, h: 0.82 },
  };
};
const earphones = ({ c1, c2 }) => {
  const m = plastic(c1), wire = darken(c1, 0.1), bud = (s) => at([at(cyl(1.3, 1.5, m, { bevel: 0.45 }), { rx: 90 }), at(cyl(1, 0.3, steel(mix(c2, '#ffffff', 0.25)), { bevel: 0.1 }), { rx: 90, z: 0.85 }), at(lathe([[0.62, 0], [0.55, 1.1]], m), { rx: -90, ry: s * 40, z: -0.5 }), at(sphere(1, rubber(mix(c2, '#ffffff', 0.05))), { s: [1, 1, 0.8], x: -s * 0.8, z: -1.8 }), at(rod([0, -0.9, 0], [0, -3.2, 0], 0.4, m), {})], { rx: -8 });
  return {
    parts: [at(bud(-1), { x: -4.2, y: 12, ry: -18 }), at(bud(1), { x: 4.2, y: 12.6, ry: 18 }), cable([[-4.2, 9, 0], [-4, 5, 0.2], [-1.4, 0.6, 0], [0, -1.4, 0]], 0.2, wire), cable([[4.2, 9.6, 0], [4, 5, 0.2], [1.4, 0.6, 0], [0, -1.4, 0]], 0.2, wire), at(cyl(0.5, 1.7, plastic(c2)), { y: -2 }), at(box(0.9, 3, 0.7, 0.3, m), { x: 3.95, y: 4.6 }),
      repeat(3, (k) => at(cyl(0.2, 0.2, plastic(c2)), { rx: 90, x: 3.95, y: 5.4 - k * 0.8, z: 0.4 })), cable([[0, -2.6, 0], [0.4, -6, 0.5], [-5, -8.6, 1], [-6.2, -4.6, 1.4], [-2, -3.4, 1.6], [4.6, -5.6, 1.4], [6.4, -9, 1], [1.6, -10.4, 0.6], [-3.4, -10, 0.4], [-7, -11.4, 0.2]], 0.24, wire),
      at([cyl(0.55, 2.4, m), at(cyl(0.28, 1.6, steel('#e6c25a')), { y: 1.9 }), at(cyl(0.2, 0.5, steel('#e6c25a')), { y: 2.9 })], { rz: 82, x: -8, y: -11.5, z: 0.2 })],
    view: { az: 14, el: 6, dist: 6, h: 0.86, w: 0.8 },
  };
};
const usbDrive = ({ c1, c2, label }) => {
  const print1 = printed(1000, 360, (a, b) => rect(0, 0, a, b, lin([lighten(c1, 0.14), c1, darken(c1, 0.12)], 20)) + fitLabel(label || 'USB 3.0', a * 0.52, b / 2, a * 0.6, b * 0.5, onColor(c1)), c1);
  const drive = [at(extrude(rrect(7.2, 2.6, [0.9, 0.35, 0.35, 0.9]), 1.2, plastic(c1), { bevel: 0.3, front: print1 }), {}), at(box(2.7, 1.75, 0.68, 0.06, steel()), { x: 4.7 }), [0.42, -0.42].map((y) => at(box(0.5, 0.36, 0.02, 0.01, matte('#2a2d36')), { x: 5.2, y, z: 0.35 })), at(box(0.1, 1.5, 0.5, 0.02, matte('#1b1d26')), { x: 6.03 }), at(tube(Array.from({ length: 24 }, (_, k) => { const [x, y] = polar(0.8, k * 15); return [x, y, 0]; }), 0.14, steel(), { closed: true, seg: 8 }), { x: -4.2 })];
  const cap = [at(extrude(rrect(3.4, 2.6, [0.3, 0.8, 0.8, 0.3]), 1.2, plastic(c2), { bevel: 0.3 }), {}), at(box(0.1, 1.9, 0.7, 0.03, matte('#101218')), { x: -1.68 })];
  return { parts: [at(drive, { rx: -90, y: 0.6, ry: 24 }), at(cap, { rx: -90, x: 5.6, y: 0.6, z: 1.6, ry: -18 })], view: { az: 10, el: 40, dist: 6, w: 0.84 } };
};
const mouse = ({ c1, c2 }) => {
  const m = plastic(c1, { rough: 0.34 }), trim = plastic(darken(c1, 0.45), { rough: 0.5 });
  const crown = (z) => 3.5 - 0.055 * (z + 1.6) ** 2, edge = (g) => (Math.abs(Math.sin(g)) ** 2.5 + Math.abs(Math.cos(g)) ** 2.5) ** -0.4;
  const shell = (g, q) => { const e = edge(g) * q, z = 5.7 * e * Math.cos(g), x = 3.15 * e * Math.sin(g) * (1 - 0.05 * Math.cos((z + 1) * 0.8)); return [x, 0.35 + crown(z) * (1 - q ** 5) ** 0.5, z]; };
  const on = (x, z) => { const g = Math.atan2(x / 3.15, z / 5.7); return shell(g, Math.min(0.995, Math.hypot(x / 3.15, z / 5.7) / edge(g))); };
  const seam = (pts) => tube(pts, 0.055, matte(darken(c1, 0.6)), { seg: 6 }), wheelY = crown(2.9) - 0.32;
  return {
    parts: [patch((u, v) => shell(u * 2 * Math.PI, Math.max(0.003, Math.sin((v * Math.PI) / 2))), 80, 44, m), at(extrude(Array.from({ length: 64 }, (_, k) => { const [x, , z] = shell((k / 64) * 2 * Math.PI, 1); return [x * 1.01, -z * 1.01]; }), 0.5, trim, { bevel: 0.12 }), { rx: -90, y: 0.25 }),
      seam(Array.from({ length: 24 }, (_, k) => on(0, 0.5 + (k / 23) * 5))), seam(Array.from({ length: 30 }, (_, k) => on(-3 + (k / 29) * 6, 0.5))), at(box(1.05, 0.4, 2.5, 0.18, trim), { y: crown(2.9) + 0.2, z: 2.9, rx: 26 }),
      at(cyl(0.92, 0.52, rubber('#2b2f3a'), { bevel: 0.14 }), { rz: 90, y: wheelY + 0.3, z: 2.95 }), [-0.2, 0.2].map((x) => at(cyl(0.95, 0.09, plastic(c2)), { rz: 90, x, y: wheelY + 0.3, z: 2.95 })), at(cyl(0.16, 0.08, glow(c2, 0.8)), { y: on(0, 1)[1] + 0.03, z: 1 }),
      [-0.6, 1.1].map((z) => { const [x, y] = on(-2.75, z); return at(box(0.34, 0.6, 1.5, 0.15, plastic(c2)), { x: x - 0.02, y: y - 0.35, z, rz: 24 }); })],
    view: { az: -34, el: 32, dist: 6, w: 0.76 },
  };
};
const keyboard = ({ c1, c2 }) => {
  const rows = [['Esc', ...'1234567890-=', '⌫'], ['Tab', ...'QWERTYUIOP[]', '\\'], ['Caps', ...'ASDFGHJKL;', '\'', '↵', ''], ['Shift', ...'ZXCVBNM,./', '', '↑', '']], labels = rows.flatMap((r) => r.slice(0, 14)), n = 14;
  const key = mix(c1, '#ffffff', luminance(c1) > 0.5 ? 0.5 : 0.14), special = (s, k) => k === 0 || s === '↵' || s === '⌫';
  const W = 14 * 1.95 + 1.2, H = 5 * 1.95 + 1.3, wide = (w, x, c) => at(extrude(rrect(w, 1.62, 0.3, 4), 0.7, matte(c, { rough: 0.45 }), { bevel: 0.16, seg: 3 }), { x, y: -3.9, z: 0.8 });
  return {
    parts: at([slab(W, H, 1.1, 0.9, plastic(c1, { rough: 0.4 })), at(keypad(labels, n, { w: 1.68, h: 1.62, dx: 1.95, dy: 1.95, z: 0, r: 0.3, depth: 0.7, colour: (s, k) => (special(s, k) ? c2 : key) }), { y: 0.98, z: 0.8 }), wide(2.6, -11.7, key), wide(2.4, -8.8, key), wide(12.4, -0.95, key), wide(2.4, 6.9, key), wide(3.8, 10.4, key), at(box(W - 3, 0.1, 0.1, 0.04, glow(c2, 0.6)), { y: -H / 2 + 0.12, z: 0.5 })], { rx: -84 }),
    view: { az: 24, el: 40, dist: 6, w: 0.9 },
  };
};
const webcam = ({ c1, c2 }) => {
  const m = plastic(c1, { rough: 0.35 });
  return {
    parts: [at(slab(12.4, 5, 4.2, 2.3, m), { y: 8 }), at(plate(11, 3.9, 1.9, 0.2, matte('#0e1017', { rough: 0.12 })), { y: 8, z: 2.1 }), at(cyl(1.75, 0.5, steel('#8d94a3'), { bevel: 0.12 }), { rx: 90, y: 8, z: 2.35 }), at(cyl(1.5, 0.3, matte('#141722', { rough: 0.1 })), { rx: 90, y: 8, z: 2.55 }), at(sphere(1.15, plastic('#1d2a4a', { rough: 0.04, gloss: 2.5 })), { y: 8, z: 2.35, s: [1, 1, 0.55] }), at(cyl(0.5, 0.05, plastic(mix(c2, '#1d2a4a', 0.4), { rough: 0.05 })), { rx: 90, y: 8, z: 3 }),
      at(cyl(0.2, 0.1, glow(c2, 0.9)), { rx: 90, x: 3.4, y: 8, z: 2.25 }), repeat(5, (k) => at(cyl(0.12, 0.06, matte('#3b4152')), { rx: 90, x: -4.4 + k * 0.42, y: 8, z: 2.24 })), at(cyl(0.9, 2, m), { y: 4.8 }), at(box(8, 1.1, 5.4, 0.45, m), { y: 3.6, z: -0.2 }), at(box(8, 3.4, 0.9, 0.4, rubber(darken(c1, 0.2))), { y: 1.9, z: 2 }), at(box(8, 4.4, 0.9, 0.4, m), { y: 2, z: -4.2, rx: -26 }), cable([[2, 7.6, -2], [5, 5, -4], [8.4, 1, -2], [10.4, 0.3, 2], [7, 0.3, 5], [3, 0.3, 6.4]], 0.26, darken(c1, 0.2)),
      at([box(1.6, 0.8, 2.6, 0.2, plastic(darken(c1, 0.2))), at(box(1.2, 0.45, 1.3, 0.04, steel()), { z: 1.8 })], { x: 1.6, y: 0.4, z: 6.8, ry: -72 })],
    view: { az: 22, el: 12, dist: 6, w: 0.82, h: 0.8 },
  };
};
const powerBank = ({ c1, c2, label }) => {
  const [w, h] = [8.6, 17], face = printed(700, 1380, (a, b) => rect(0, 0, a, b, lin([lighten(c1, 0.14), c1, darken(c1, 0.1)], 25)) + path(`M390 ${b * 0.3}L270 ${b * 0.47}H348L310 ${b * 0.6}L432 ${b * 0.42}H352Z`, c2) + fitLabel(label || 'Power Bank', a / 2, b * 0.77, a * 0.76, b * 0.13, onColor(c1)), c1, { rough: 0.32 });
  return {
    parts: [at([slab(w, h, 2.2, 1.6, plastic(c1), { front: face }), repeat(4, (k) => at(cyl(0.2, 0.08, glow(k < 3 ? c2 : '#5b6070', k < 3 ? 0.8 : 0)), { rx: 90, x: -1.2 + k * 0.8, y: h / 2 - 1.3, z: 1.1 })), at(box(1.6, 0.1, 0.72, 0.04, matte('#0b0d14')), { x: -1.9, y: h / 2 }), at(box(1.6, 0.1, 0.72, 0.04, matte('#0b0d14')), { x: 1.9, y: h / 2 }), at(box(0.9, 0.12, 0.45, 0.2, matte('#0b0d14')), { y: h / 2 }), at(box(0.25, 1.8, 0.8, 0.1, plastic(c2)), { x: w / 2, y: 5 })], { rx: -8 }),
      cable([[-1.9, h / 2 + 2.6, -1.2], [-1.6, h / 2 + 4.8, -1.8], [4, h / 2 + 3.4, -2.6], [7.6, 4, -2], [7, -4, 0], [8.6, -8.2, 3]], 0.27, '#f1f3f8'), at([box(1.5, 2.2, 0.75, 0.2, plastic('#f1f3f8')), at(box(1.15, 0.9, 0.45, 0.05, steel()), { y: -1.4 })], { x: -1.9, y: h / 2 + 1.7, z: -1.2, rx: -8 }), at([box(1, 0.8, 1.8, 0.2, plastic('#f1f3f8')), at(box(0.6, 0.3, 0.8, 0.12, steel()), { z: 1.2 })], { x: 9, y: -8.1, z: 4, ry: 20 })],
    view: { az: 24, el: 14, dist: 6, h: 0.86 },
  };
};
const learningLaptop = ({ c1, c2 }) => {
  const [w, h] = [25, 16], ui = printed(1500, 920, (a, b) => rect(0, 0, a, b, lin(['#7fd3ff', '#d9f4ff'])) + circle(1280, 150, 84, '#ffe36b') + path(`M0 700Q380 520 760 690T1500 640V920H0Z`, '#7ccf6a') + ['A', 'B', 'C'].map((s, k) => rect(130 + k * 290, 220 - (k % 2) * 40, 240, 240, RAINBOW[k * 2], { rx: 44 }) + text(s, 250 + k * 290, 400 - (k % 2) * 40, 190, { face: 'black', fill: '#fff', anchor: 'middle' })).join('') + motif('rocket', { a: '#e5383b', b: '#ffb020', l: '#fff', d: '#333333' }, 1210, 470, 400) + text('1 + 2 = 3', 520, 700, 150, { face: 'black', fill: '#1b3a6b', anchor: 'middle' }), '#9ddcff', { rough: 0.14, glow: 0.12 });
  const keys = [...'QWERTYUIOPASDFGHJKL?ZXCVBNM123'], deck = plastic(c1);
  return {
    parts: [at([slab(w, 16.5, 1.9, 2, deck), at(keypad(keys, 10, { w: 1.78, h: 1.6, dx: 2.08, dy: 1.95, z: 0, r: 0.5, depth: 0.6, colour: (s, k) => ['#ffffff', '#ffe27a', '#bfe6ff'][Math.floor(k / 10)], ink: () => '#1f2a4d' }), { y: 2.6, z: 1 }), at(plate(7, 4, 0.8, 0.2, plastic(lighten(c1, 0.6))), { y: -4.6, z: 0.95 }), [-1, 1].map((s) => at(cyl(1.3, 0.6, plastic(s < 0 ? c2 : '#3fae5a'), { bevel: 0.2 }), { rx: 90, x: s * 7.4, y: -4.6, z: 1 }))], { rx: -90, y: 0.95, z: 8.6 }),
      at([slab(w, h + 1.6, 1.4, 2.2, deck), at(plate(w - 3, h - 1.6, 0.8, 0.12, ui, matte('#12141d')), { z: 0.68, y: 0.2 }), at(tube(spline([[-5, 0, 0], [-4.6, 2.2, 0], [0, 2.8, 0], [4.6, 2.2, 0], [5, 0, 0]], 8), 0.75, plastic(c2), { ry: 0.6 }), { y: h / 2 + 0.6 })], { y: h / 2 + 2, z: -1.6, rx: -14 }), at(cyl(0.8, w - 5, plastic(darken(c1, 0.2))), { rz: 90, y: 1.6, z: 0.3 })],
    view: { az: 22, el: 22, dist: 6, w: 0.84, h: 0.86 },
  };
};

/** Coarse continent outlines as [longitude, latitude]; the map carries no borders. */
const LAND = [
  [[-168, 66], [-156, 71], [-128, 70], [-110, 68], [-95, 72], [-82, 68], [-82, 63], [-94, 59], [-82, 53], [-78, 60], [-66, 59], [-56, 52], [-66, 45], [-74, 40], [-81, 31], [-80, 25], [-84, 30], [-97, 27], [-97, 20], [-91, 18], [-88, 21], [-83, 10], [-79, 8], [-86, 11], [-105, 20], [-110, 24], [-117, 32], [-124, 41], [-125, 49], [-137, 58], [-152, 59], [-165, 54], [-158, 59], [-166, 62]],
  [[-73, 78], [-60, 82], [-32, 83], [-20, 75], [-24, 69], [-42, 60], [-52, 65], [-56, 74]],
  [[-79, 8], [-72, 12], [-61, 10], [-50, 1], [-35, -6], [-39, -17], [-48, -26], [-57, -36], [-65, -42], [-68, -54], [-74, -51], [-73, -37], [-70, -19], [-81, -5]],
  [[-17, 21], [-10, 31], [-5, 36], [10, 37], [20, 32], [32, 31], [38, 19], [43, 11], [51, 12], [40, -4], [39, -17], [33, -26], [27, -34], [18, -34], [12, -17], [13, -4], [9, 4], [-8, 4], [-16, 12]],
  [[-9, 38], [-9, 43], [-2, 44], [-4, 48], [8, 54], [9, 58], [5, 62], [18, 70], [30, 71], [44, 67], [68, 69], [80, 73], [104, 78], [140, 73], [178, 69], [176, 62], [162, 58], [156, 51], [160, 61], [140, 55], [135, 44], [127, 35], [122, 39], [121, 30], [109, 20], [108, 11], [104, 2], [99, 9], [94, 17], [88, 22], [80, 14], [78, 8], [73, 18], [67, 25], [57, 26], [51, 24], [59, 22], [52, 16], [43, 13], [35, 28], [36, 36], [27, 37], [23, 36], [19, 41], [12, 45], [18, 40], [12, 38], [8, 44], [0, 39], [-5, 36]],
  [[114, -22], [122, -18], [130, -12], [136, -12], [141, -17], [143, -11], [153, -27], [150, -37], [140, -38], [131, -31], [115, -34]],
  [[-5, 50], [1, 51], [-2, 57], [-6, 57]], [[130, 32], [140, 36], [142, 44], [138, 38]], [[96, 5], [106, -6], [103, -1]], [[109, 1], [117, 6], [116, -4], [110, -3]], [[131, -1], [141, -3], [150, -10], [138, -8]], [[44, -16], [50, -16], [47, -25], [44, -24]], [[173, -35], [178, -38], [168, -46]],
];
const globe = ({ c1, c2 }) => {
  const sea = mix(c1, '#4db5f2', 0.62), map = printed(2048, 1024, (w, h) => rect(0, 0, w, h, sea) + rect(0, h - 90, w, 90, '#f4f7fb')
    + LAND.map((q, k) => path(`M${q.map(([a, b]) => `${(((a + 180) / 360) * w).toFixed(0)} ${(((90 - b) / 180) * h).toFixed(0)}`).join('L')}Z`, ['#8fcf72', '#f3f7fb', '#f2c45a', '#f09a4d', '#f6d873', '#e98d7a'][k] ?? '#8fcf72', { stroke: '#ffffff', strokeWidth: 5, strokeLinejoin: 'round' })).join('')
    + times(11, (k) => line(`M0 ${((k + 1) * h) / 12}H${w}`, '#ffffff', 1.6, { strokeOpacity: 0.5 })) + times(24, (k) => line(`M${(k * w) / 24} 0V${h}`, '#ffffff', 1.6, { strokeOpacity: 0.5 })), sea, { rough: 0.22 });
  const R = 8.6, frame = steel(mix(c2, '#e8c06a', 0.5)), base = plastic(c2, { rough: 0.35 });
  const ball = at(lathe(Array.from({ length: 41 }, (_, k) => [R * Math.sin((k * Math.PI) / 40), R * Math.cos((k * Math.PI) / 40)]), map, { crease: 60, seg: 96 }), { ry: -62 });
  return {
    parts: [at([ball, at(cyl(0.5, 1.6, frame), { y: R + 0.5 }), at(cyl(0.5, 1.6, frame), { y: -R - 0.5 }), tube(Array.from({ length: 44 }, (_, k) => { const [x, y] = polar(R + 1.3, 90 - (k * 180) / 43); return [x, y, 0]; }), 0.55, frame, { ry: 0.28, up: [0, 0, 1] })], { rz: -23.4, y: 14.2 }), at(lathe(fillet([[0, 4.2], [0.8, 4.2, 0.2], [0.9, 2.2, 1], [5.6, 1.2, 0.5], [6, 0, 0.3], [0, 0]], false, 6), base), { x: 2.2 }), at(cyl(0.9, 2, frame), { x: 3.6, y: 4.7, rz: -18 })],
    view: { az: 8, el: 10, dist: 6, h: 0.86 },
  };
};

export default { calculator, 'writing-pad': writingPad, tablet, headphones, earphones, 'usb-drive': usbDrive, mouse, keyboard, webcam, 'power-bank': powerBank, 'learning-laptop': learningLaptop, globe };
