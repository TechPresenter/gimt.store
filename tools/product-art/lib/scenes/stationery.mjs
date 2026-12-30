import { at, box, cyl, extrude, fillet, lathe, patch, polar, repeat, rod, rrect, sheet, spline, tube } from '../geom.mjs';
import { art, circle, lin, line, path, rect, times } from '../svg.mjs';
import { darken, lighten, mix, onColor, readable } from '../color.mjs';
import { text } from '../text.mjs';
import {
  RAINBOW, badgeOn, ballpen, colours, fitLabel, marker, matte, namePlate, pack, pageBlock, paper, pencil, plastic, print, printed, rubber, ruler, says, steel, volume, wireRings,
} from '../props.mjs';

const upright = { az: 25, el: 12, dist: 5.5 };
const flat = { az: 0, el: 58, dist: 7 };

/** Notebook cover print: big soft shapes, a name plate and a coloured corner. */
const notebookCover = (c1, c2, head) => art(840, 1160, (w, h) => rect(0, 0, w, h, lin([lighten(c1, 0.14), c1, darken(c1, 0.22)], 20))
  + circle(w * 0.95, h * 0.02, 330, '#fff', { fillOpacity: 0.1 }) + circle(w * 0.95, h * 0.02, 230, '#fff', { fillOpacity: 0.1 })
  + path(`M0 ${h * 0.7}Q${w * 0.3} ${h * 0.6} ${w * 0.6} ${h * 0.72}T${w} ${h * 0.64}V${h}H0Z`, lin([lighten(c2, 0.25), c2], 90)) + path(`M0 ${h * 0.8}Q${w * 0.34} ${h * 0.7} ${w * 0.64} ${h * 0.82}T${w} ${h * 0.77}V${h}H0Z`, darken(c1, 0.35))
  + namePlate(130, 190, 580, 400, c1, head));

const notebook = ({ c1, c2, label, count = 1 }) => {
  const one = (a, b) => volume(17, 23.5, 1.3, { front: print(notebookCover(a, b, label || 'Notebook'), a, { rough: 0.45 }), jacket: a, r: 0.7 });
  const n = Math.min(4, Math.max(1, count)), tones = [[c1, c2], [c2, c1], ...colours(4, c1, c2).slice(2).map((c) => [c, '#ffffff'])];
  return { parts: repeat(n, (k) => at(one(...tones[k]), { x: k * 3.2, z: -k * 3, y: 0, ry: k * 1.5 })), view: { ...upright, w: 0.84, h: 0.84 } };
};
const spiralNotebook = ({ c1, c2, label }) => {
  const [w, h] = [17, 23.5], front = printed(840, 1160, (a, b) => rect(0, 0, a, b, lin([lighten(c1, 0.12), darken(c1, 0.18)], 30)) + path(`M0 ${b}V${b * 0.66}L${a} ${b * 0.42}V${b}Z`, lin([lighten(c2, 0.2), c2]))
    + path(`M0 ${b}V${b * 0.84}L${a} ${b * 0.6}V${b}Z`, '#fff', { fillOpacity: 0.16 }) + times(5, (k) => circle(660 + (k % 3) * 60, 90 + Math.floor(k / 3) * 60, 12, '#fff', { fillOpacity: 0.5 }))
    + fitLabel(label || 'Spiral Notebook', a * 0.52, b * 0.24, a * 0.74, b * 0.2, onColor(c1)), c1);
  const shape = rrect(w, h, [0.3, 1, 1, 0.3]);
  return {
    parts: [at(extrude(shape, 0.12, matte(c1), { front }), { z: 0.85 }), at(pageBlock(w - 0.3, h - 0.3, 1.5), {}), at(extrude(shape, 0.16, matte(darken(c1, 0.3))), { z: -0.85 }),
      at(wireRings(h - 1.6, 19, 1.15), { x: -w / 2 + 0.15 })],
    view: { ...upright, az: 20, h: 0.84 },
  };
};
const register = ({ c1, c2, label }) => {
  const front = printed(860, 1290, (w, h) => rect(0, 0, w, h, lin([lighten(c1, 0.1), c1, darken(c1, 0.2)], 25)) + times(70, (k) => rect(0, k * 19, w, 2, '#000', { fillOpacity: 0.05 }))
    + rect(0, 0, 150, h, c2) + rect(150, 0, 8, h, darken(c2, 0.3)) + path(`M${w} 0V170L${w - 170} 0ZM${w} ${h}V${h - 170}L${w - 170} ${h}Z`, c2) + namePlate(230, 250, 540, 440, c1, label || 'Register'), c1, { rough: 0.55 });
  return { parts: volume(19, 28.5, 3.2, { front, jacket: c2, hard: true, r: 0.15 }), view: { ...upright, az: 28, h: 0.85 } };
};

const layPens = (list, gap, turn = 38) => at(list.map((q, k) => at(q, { rx: -90, x: (k - (list.length - 1) / 2) * gap, z: (k % 2) * 1.1 })), { ry: -turn });
const pen = ({ c1, c2, count = 1 }) => ({
  parts: layPens(colours(Math.min(6, count), c1, c2).map((c) => ballpen(c, { body: c })), 1.9),
  view: { ...flat, w: 0.86, h: 0.8 },
});
/** Pens share the main colour, because most packs hold one ink; only an assorted pack is mixed. */
const penSet = (a) => {
  const { c1, c2, label, count } = a, n = Math.min(10, Math.max(3, count ?? 5)), w = n * 1.55 + 1.6, tray = plastic(c1, { rough: 0.4 });
  const inks = says(a, /colou?rs|assorted|multi/i) ? colours(n, c1, c2) : Array(n).fill(c1);
  const face = print(pack(1200, 420, c1, c2, label || 'Pen set'), c1);
  return {
    parts: [at(box(w, 1.4, 17.5, 0.3, tray, { front: face }), { y: 0.7 }), at(box(w - 1, 0.3, 16.6, 0.1, matte(lighten(c1, 0.75))), { y: 1.42 }),
      repeat(n, (k) => at(ballpen(inks[k], { len: 14.6 }), { rx: -90, x: (k - (n - 1) / 2) * 1.55, y: 2.05, z: 7.2 })),
      at(box(w + 0.3, 17.6, 0.7, 0.25, tray, { front: print(pack(1200, Math.round((1200 * 17.6) / w), c1, c2, label || 'Pen set'), c1) }), { y: 9.6, z: -9.9, rx: -14 })],
    view: { az: 20, el: 30, dist: 6, w: 0.84, h: 0.84 },
  };
};

/** Half-height carton with a print on the front; contents are placed standing inside it. */
const carton = (w, h, d, c1, c2, label) => [
  at(box(w, h, 0.16, 0.05, matte(c1), { front: print(pack(1000, Math.round((1000 * h) / w), c1, c2, label), c1) }), { y: h / 2, z: d / 2 }),
  at(box(w, h * 1.12, 0.16, 0.05, matte(darken(c1, 0.15))), { y: h * 0.56, z: -d / 2 }),
  ...[-1, 1].map((s) => at(box(0.16, h * 1.05, d, 0.05, matte(darken(c1, 0.1))), { y: h * 0.525, x: (s * w) / 2 })),
  at(box(w, 0.16, d, 0.05, matte(c1)), { y: 0.1 }),
];
const pencilSet = ({ c1, c2, label, count }) => {
  const n = Math.min(12, Math.max(5, count ?? 10)), w = n * 0.98 + 0.7;
  return {
    parts: [carton(w, 9.6, 2, c1, c2, label || 'Pencils'), repeat(n, (k) => at(pencil(k % 2 ? c2 : c1, 16.6, { tip: '#2b2c33', r: 0.47 }), { x: (k - (n - 1) / 2) * 0.98, y: 0.2 + (k % 3) * 0.12, z: 0.15 })),
      at(pencil(c1, 16.6, { tip: '#2b2c33', r: 0.47 }), { rz: 72, ry: 14, x: w / 2 + 3.4, y: 0.47, z: 4.6 })],
    view: { az: 20, el: 13, dist: 6, w: 0.86, h: 0.84 },
  };
};
const markerSet = ({ c1, c2, label, count = 6 }) => {
  const n = Math.min(8, Math.max(2, count)), list = colours(n, c1, c2, ['#22252f', '#3fae5a', '#ff8c1a', '#8b44c9', '#e5383b', '#1f9bd8', '#e85aa0', '#7a4a2b']);
  return { parts: list.map((c, k) => at(marker(c, { word: label || 'MARKER' }), { x: (k - (n - 1) / 2) * 2.05, z: -Math.abs(k - (n - 1) / 2) * 0.35, ry: 14 })), view: { az: 14, el: 14, dist: 6, w: 0.84, h: 0.74 } };
};
const highlighterSet = ({ c1, c2, label, count = 5 }) => {
  const n = Math.min(6, Math.max(2, count)), list = [c1, c2, '#ff8ac2', '#6fe39a', '#ffa64d', '#7cc6ff'].slice(0, n);
  const one = (c, word, open) => {
    const body = printed(600, 1050, (w, h) => rect(0, 0, w, h, c) + `<g transform="translate(300 500) rotate(-90)">${rect(-360, -86, 720, 172, '#fff', { fillOpacity: 0.85 })}${text(word, 0, 26, 78, { face: 'black', fill: readable(c, '#ffffff', 3.2), anchor: 'middle', max: 620 })}</g>`, c, { rough: 0.25 });
    const outline = (t) => lathe(fillet(t, false, 4), plastic(c), { flat: 0.62, seg: 48 });
    return [at(lathe(fillet([[0, 4], [1.15, 4, 0.2], [1.15, -4, 0.35], [0, -4]], false, 4), body, { flat: 0.62, seg: 48 }), { y: 4 }),
      at(outline([[1.02, 0], [1.02, 0.9, 0.2], [0.7, 1.3], [0, 1.3]]), { y: 8 }),
      open ? [at(lathe([[0.62, 0], [0.5, 1]], matte('#3a3d4a'), { flat: 0.62 }), { y: 9.3 }), at(box(0.8, 1, 0.42, 0.1, matte(mix(c, '#ffffff', 0.15))), { y: 10.5, rz: 24 })]
        : [at(outline([[1.2, 0], [1.2, 3.6, 0.4], [0, 3.6]]), { y: 8.4 }), at(box(0.42, 3.2, 0.2, 0.08, plastic(darken(c, 0.12))), { y: 10.2, z: 0.86 })]];
  };
  return { parts: list.map((c, k) => at(one(c, label || 'Highlighter', k === n - 1), { x: (k - (n - 1) / 2) * 2.8, ry: 14 })), view: { az: 16, el: 14, dist: 6, w: 0.84, h: 0.72 } };
};

const eraser = ({ c1, c2, label, count = 1 }) => {
  const rubberC = matte('#fbfbfb', { rough: 0.7, soft: 0.3 });
  const sleeve = (w, h, s) => printed(900, Math.round((900 * h) / w), (a, b) => rect(0, 0, a, b, c1) + rect(0, 0, a * 0.16, b, c2) + rect(a * 0.18, 0, a * 0.03, b, '#fff') + (s ? fitLabel(s, a * 0.6, b / 2, a * 0.66, b * 0.6, onColor(c1)) : ''), c1, { rough: 0.45 });
  const one = [box(9.6, 2.3, 4.2, 0.45, rubberC), at(box(6.6, 2.42, 4.32, 0.35, matte(c1), { front: sleeve(6.6, 2.42, label || 'ERASER'), top: sleeve(6.6, 4.32, label || 'ERASER') }), { x: -1.2 })];
  const extra = Math.min(4, count) - 1;
  return { parts: [one, repeat(extra, (k) => at(one, k === 0 ? { y: 2.4, ry: 24, x: 0.4, z: -0.6 } : { x: k === 1 ? 6 : -7, z: k === 1 ? -5.6 : -5, ry: k === 1 ? 30 : -24 }))], view: { az: 24, el: 26, dist: 6, w: 0.8, h: 0.7 } };
};
/** Table-top sharpener: pencil in one side, crank on the other, shavings drawer in front. */
const rotarySharpener = ({ c1, c2 }) => {
  const shell = plastic(c1), dark = matte('#22252f'), arm = steel('#b8bec9');
  return {
    parts: [at(box(9.6, 1.2, 8.6, 0.5, dark), { y: 0.6 }), at(box(8.4, 10.4, 7.4, 1.5, shell), { y: 6.2 }), at(box(6.4, 4, 0.6, 0.35, plastic(lighten(c1, 0.6))), { y: 3.9, z: 3.65 }), at(cyl(0.55, 0.9, plastic(c2)), { rx: 90, y: 3.9, z: 4.2 }),
      at(cyl(1.9, 0.8, plastic(c2), { bevel: 0.25 }), { rz: 90, x: -4.4, y: 8.4 }), at(cyl(0.8, 0.1, dark), { rz: 90, x: -4.86, y: 8.4 }), at(pencil(c2, 11, { r: 0.52, tip: '#2b2c33' }), { rz: -90, x: -15.4, y: 8.4 }),
      at(cyl(1.3, 0.9, plastic(c2), { bevel: 0.25 }), { rz: 90, x: 4.5, y: 8.4 }), rod([4.4, 8.4, 0], [6.4, 8.4, 0], 0.42, arm), rod([6.2, 8.4, 0], [6.2, 3.8, 2.4], 0.42, arm), at(cyl(0.95, 2.8, dark, { bevel: 0.35 }), { rz: 90, x: 7.8, y: 3.8, z: 2.4 })],
    view: { az: 28, el: 16, dist: 6, w: 0.86, h: 0.78 },
  };
};
const sharpener = (a) => {
  if (says(a, /rotary|table.?top/i)) return rotarySharpener(a);
  const { c1, c2 } = a;
  const shape = fillet([[-1.9, 0, 0.25], [1.9, 0, 0.25], [1.45, 2.6, 0.3], [-1.45, 2.6, 0.3]], true), body = plastic(c1, { rough: 0.35 });
  const blade = at([box(3.5, 0.13, 2.1, 0.04, steel()), at(cyl(0.42, 0.16, steel('#b9964f'), { bevel: 0.05 }), { y: 0.13 }), at(box(0.62, 0.05, 0.1, 0.02, matte('#6b5526')), { y: 0.23, ry: 30 })], { rz: 8, y: 2.78, x: 0.1, z: -0.1 });
  const main = [at(extrude(shape, 4.4, body, { bevel: 0.16 }), { ry: 90 }), blade, repeat(4, (k) => [-1, 1].map((s) => at(box(0.22, 1.5, 0.3, 0.1, matte(darken(c1, 0.2))), { x: -1 + k * 0.62, y: 1.25, z: s * 1.72, rx: s * -10 }))),
    at(cyl(0.72, 0.1, matte('#1c1e28')), { rz: 90, x: 2.2, y: 1.25 }), at(cyl(0.86, 0.06, plastic(darken(c1, 0.15))), { rz: 90, x: 2.19, y: 1.25 })];
  const shaving = (x, z, r) => at(patch((u, v) => { const g = u * 8.5, q = 0.35 + u * 0.5 + v * 0.55; return [q * Math.cos(g), v * 0.5 + u * 0.25, q * Math.sin(g)]; }, 50, 2, matte('#efcf9f')), { x, z, ry: r });
  return { parts: [main, at(pencil(c2, 9, { r: 0.52, tip: '#2b2c33' }), { rz: 90, x: 10.4, y: 1.25 }), shaving(-0.6, 3.6, 0), shaving(3.4, 3.9, 120)], view: { az: 30, el: 24, dist: 6, w: 0.84, h: 0.7 } };
};

const geometryBox = ({ c1, c2, label }) => {
  const [w, d] = [21, 10.5], tin = plastic(c1, { rough: 0.25 }), inner = steel('#cdd3dd', { rough: 0.35 });
  const tray = [at(box(w, 0.3, d, 0.1, inner), { y: 0.2 }), ...[[w, 0.4, 0, d / 2], [w, 0.4, 0, -d / 2], [0.4, d, w / 2, 0], [0.4, d, -w / 2, 0]].map(([a, b, x, z]) => at(box(a, 1.9, b, 0.18, tin), { x, z, y: 0.95 }))];
  const lid = at([box(w, d, 0.5, 0.2, tin, { front: print(pack(1400, 700, c1, c2, label || 'Geometry Box'), c1, { rough: 0.25 }) }), at(box(w - 1, d - 1, 0.1, 0.03, tin), { z: -0.2 })], { rx: -16, y: d / 2 + 1.8, z: -d / 2 - 1.5 });
  const clear = plastic('#bfe6ff', { rough: 0.1 }), ink = '#1f6fb0';
  const protractor = at(extrude([...Array.from({ length: 33 }, (_, k) => polar(3.4, (k * 180) / 32)), [-3.4, -0.5], [3.4, -0.5]], 0.16, clear, {
    holes: [Array.from({ length: 21 }, (_, k) => { const [a, b] = polar(1.7, (k * 180) / 20); return [a, b + 0.35]; })],
    front: printed(800, 460, () => rect(0, 0, 800, 460, '#cdeaff') + times(37, (k) => { const [a, b] = polar(1, k * 5); return line(`M${400 + a * 390} ${400 - b * 390}L${400 + a * (k % 2 ? 360 : 335)} ${400 - b * (k % 2 ? 360 : 335)}`, ink, 4); }), '#cdeaff', { rough: 0.15 }) }), { rx: -90, x: -5.8, y: 1.3, z: 0.6 });
  const square = at(extrude([[0, 0], [6, 0], [0, 6]], 0.16, plastic('#ffd98a', { rough: 0.12 }), { holes: [[[1.1, 1.1], [1.1, 3.3], [3.3, 1.1]]] }), { rx: -90, x: -1.6, y: 1.35, z: 3.2, ry: 8 });
  const compass = at([rod([0, 0, 0], [-1.5, 0, 7], 0.22, steel()), rod([0, 0, 0], [1.5, 0, 6.8], 0.22, steel()), at(cyl(0.55, 0.6, steel('#e3c063')), { rx: 0 }), rod([0, 0, -1.4], [0, 0, 0], 0.2, steel()), at(pencil(c2, 4.4, { r: 0.28, tip: '#333', band: false }), { rx: 90, x: 1.75, z: 3.4 })], { x: 6.6, y: 1.7, z: -3.4, ry: -14 });
  return { parts: [tray, lid, protractor, square, compass, at(ruler('#eef6ff', 14, 1.7), { rx: -90, x: -1.6, y: 1.2, z: 4.1 }), at(pencil(c2, 13), { rz: 90, x: 5.5, y: 1.5, z: -4.1 })], view: { az: 16, el: 34, dist: 6, w: 0.88, h: 0.84 } };
};

const practicalFile = ({ c1, c2, label }) => {
  const front = printed(860, 1130, (w, h) => rect(0, 0, w, h, lin([lighten(c1, 0.12), c1, darken(c1, 0.2)], 25)) + rect(0, 0, 120, h, darken(c1, 0.28)) + rect(120, 0, 10, h, c2)
    + rect(190, 110, 580, 130, c2, { rx: 18 }) + fitLabel(label || 'Practical File', 480, 175, 530, 84, onColor(c2)) + rect(190, 300, 580, 560, '#fff', { rx: 18 })
    + ['Name', 'Class', 'Roll no.', 'Subject', 'School', 'Session'].map((s, k) => text(s, 226, 380 + k * 84, 36, { face: 'semi', fill: '#4a4b68' }) + line(`M400 ${384 + k * 84}H734`, '#b9bdd2', 4)).join('')
    + circle(480, 975, 62, 'none', { stroke: '#ffffffb0', strokeWidth: 6 }) + path('M458 930h44M468 932v34l-34 58q-6 16 10 16h72q16 0 10-16l-34-58v-34', 'none', { stroke: '#ffffffd0', strokeWidth: 7 }), c1, { rough: 0.5 });
  const lace = rubber('#f4f4f4');
  return {
    parts: [volume(19, 25, 1.8, { front, jacket: c1, hard: true, r: 0.2 }), [5, -5].map((y) => at(lathe([[0.62, 0], [0.62, 0.14], [0.3, 0.2], [0.3, 0]], steel('#d9b765')), { rx: 90, x: -8.2, y, z: 1.02 })),
      tube(spline([[-8.2, 5, 1.1], [-8.1, 2, 1.35], [-8.3, -2, 1.3], [-8.2, -5, 1.1]], 8), 0.17, lace), tube(spline([[-8.2, 0.2, 1.4], [-6.6, 1.4, 1.5], [-6.4, -0.6, 1.5], [-8.1, 0, 1.45], [-9.6, 1.3, 1.3], [-9.9, -0.6, 1.2], [-8.2, 0, 1.45]], 8), 0.15, lace),
      tube(spline([[-8.2, 0, 1.4], [-7.3, -2.8, 1.35], [-7.1, -4, 1.3]], 8), 0.15, lace)],
    view: { ...upright, h: 0.84 },
  };
};
const folder = ({ c1, c2, label, count = 1 }) => {
  const n = Math.min(4, Math.max(1, count)), list = [c1, c2, ...RAINBOW.slice(3)].slice(0, n), [w, h] = [23, 17];
  const one = (c, k) => {
    const tab = fillet([[-w / 2, -h / 2, 0.4], [w / 2, -h / 2, 0.4], [w / 2, h / 2, 0.5], [-1 + k * 2.6, h / 2, 0.5], [-2 + k * 2.6, h / 2 + 1.7, 0.5], [-w / 2 + 1 + k * 2.6, h / 2 + 1.7, 0.5], [-w / 2 + k * 2.6, h / 2, 0.4], [-w / 2, h / 2, 0.4]], true);
    return [at(extrude(tab, 0.14, matte(darken(c, 0.16))), { z: -0.7 }), at(sheet(w - 2, h - 0.4, paper()), { y: 0.7, z: -0.35, rz: 1 }), at(sheet(w - 2.4, h - 0.4, paper('#f3f4fb')), { y: 0.35, z: -0.1, rz: -0.6 }),
      at(extrude(rrect(w, h - 1.4, [0.4, 0.4, 0.8, 0.8]), 0.14, matte(c), { front: k ? matte(c) : printed(1150, 780, (a, b) => rect(0, 0, a, b, lin([lighten(c, 0.12), c])) + rect(a * 0.6, b * 0.62, a * 0.32, b * 0.24, '#fff', { rx: 14 }) + fitLabel(label || 'Documents', a * 0.76, b * 0.74, a * 0.27, b * 0.16, darken(c, 0.35)), c, { rough: 0.6 }) }), { y: -0.7, z: 0.45, rx: 3 })];
  };
  return { parts: list.map((c, k) => at(one(c, k), { z: -k * 2.6, x: k * 1.2, y: k * 1.5, rx: -5 })), view: { az: 22, el: 16, dist: 6, w: 0.86 } };
};
const paperReam = ({ c1, c2, label, count = 1 }) => {
  if (count > 1) {
    const [w, h, d] = [22, 4.4, 15.8], face = (a, b) => print(pack(1100, Math.round((1100 * b) / a), c1, c2, label || 'A4 75 GSM'), c1, { rough: 0.35 });
    const ream = box(w, h, d, 0.35, matte(c1, { rough: 0.35 }), { front: badgeOn(w, h, label || 'A4 75 GSM', c1), right: badgeOn(d, h, label || 'A4 75 GSM', darken(c1, 0.12)), top: face(w, d) });
    return { parts: repeat(Math.min(5, count), (k) => at(ream, { y: h / 2 + k * (h + 0.06), ry: [0, 2, -1.5, 1, -2.5][k] })), view: { az: 28, el: 20, dist: 6, w: 0.84, h: 0.84 } };
  }
  const [w, h, d] = [15.8, 22.2, 5], front = print(pack(1000, 1400, c1, c2, label || 'A4 75 GSM'), c1, { rough: 0.35 });
  const side = printed(300, 1400, (a, b) => rect(0, 0, a, b, c1) + rect(0, b * 0.68, a, b, c2) + `<g transform="translate(${a / 2} ${b * 0.36}) rotate(90)">${text(label || 'A4 75 GSM', 0, 34, 110, { face: 'black', fill: onColor(c1), anchor: 'middle', max: b * 0.55 })}</g>`, c1, { rough: 0.35 });
  return {
    parts: [at(box(w, h, d, 0.35, matte(c1, { rough: 0.35 }), { front, right: side }), { y: h / 2 }), at(pageBlock(w, 21, 2.2), { rx: -90, ry: -14, x: 9.6, y: 1.1, z: 7.6 }), at(sheet(w, 21, paper('#ffffff')), { rx: -90, ry: -19, x: 9.8, y: 2.26, z: 7.8 })],
    view: { az: 24, el: 17, dist: 6, w: 0.88, h: 0.84 },
  };
};
const ruled = (tint = '#ffffff') => art(900, 1260, (w, h) => rect(0, 0, w, h, tint) + times(27, (k) => line(`M0 ${150 + k * 40}H${w}`, '#a9c4ea', 3)) + line(`M150 0V${h}`, '#f09aa5', 4) + [160, 630, 1100].map((y) => circle(66, y, 24, '#d5d8e4')).join(''));
const graphPaper = () => art(900, 1260, (w, h) => rect(0, 0, w, h, '#ffffff') + [[18, 1.4], [90, 3.4]].map(([step, t]) => times(Math.floor(w / step), (k) => line(`M${k * step} 0V${h}`, '#7cc7ad', t)) + times(Math.floor(h / step), (k) => line(`M0 ${k * step}H${w}`, '#7cc7ad', t))).join(''));
const looseSheets = (a) => {
  const { c1, c2, label } = a, [w, h] = [17, 23.8], top = print(says(a, /graph/i) ? graphPaper() : ruled(), '#ffffff', { rough: 0.95, gloss: 0.3 });
  return {
    parts: [at(pageBlock(w, h, 2.4), { rx: -90, y: 1.2 }), repeat(4, (k) => at(sheet(w, h, k === 3 ? top : paper()), { rx: -90, ry: 9 - k * 4.5, y: 2.45 + k * 0.05, x: (3 - k) * 0.35 })),
      at([box(w + 0.16, 2.75, 5.2, 0.05, matte(c1), { top: printed(1300, 400, (a, b) => rect(0, 0, a, b, lin([lighten(c1, 0.1), c1])) + rect(0, b - 34, a, 34, c2) + fitLabel(label || 'Loose Sheets', a / 2, b * 0.44, a * 0.8, b * 0.56, onColor(c1)), c1), front: badgeOn(w, 2.75, label || 'Loose Sheets', c1) })], { y: 1.4, z: 7.2 })],
    view: { az: 22, el: 44, dist: 6, w: 0.88, h: 0.8 },
  };
};
const stickyNotes = ({ c1, c2, label }) => {
  const pad = (c, s) => {
    const top = s && printed(600, 600, (a, b) => rect(0, 0, a, b, c) + fitLabel(s, a / 2, b * 0.36, a * 0.78, b * 0.3, darken(c, 0.68), 'hand') + line(`M110 ${b * 0.62}Q200 ${b * 0.58} 300 ${b * 0.62}T490 ${b * 0.61}`, darken(c, 0.5), 9), c, { rough: 0.9, gloss: 0.3 });
    const leaf = patch((u, v) => { const lift = Math.max(0, u + v - 1.25) ** 2 * 5.5; return [(u - 0.5) * 7.6 - lift * 0.25, 1.32 + lift, (v - 0.5) * 7.6 - lift * 0.2]; }, 20, 20, top || paper(lighten(c, 0.08)));
    return [at(pageStripes(7.6, 1.2, 7.6, c), { y: 0.62 }), leaf];
  };
  const list = [c1, c2, '#ff9ecb', '#8fe0a8'];
  return { parts: [at(pad(list[2]), { x: 4.4, z: -4.2, ry: -6 }), at(pad(list[1]), { x: -4.6, z: -3.6, ry: 9 }), at(pad(list[3]), { x: -3.4, y: 0, z: 5, ry: -12 }), at(pad(list[0], label || 'To do'), { x: 4.6, z: 4.8, ry: 7 }), at(pad(list[0]), { x: -4.2, y: 1.35, z: -3.4, ry: 20, s: 1 })], view: { az: 18, el: 42, dist: 6, w: 0.86, h: 0.8 } };
};
const pageStripes = (w, h, d, c) => {
  const e = printed(64, 256, () => rect(0, 0, 64, 256, c) + times(32, (k) => rect(0, k * 8, 64, 2.4, darken(c, 0.14))), c, { rough: 0.95, gloss: 0.3 });
  return box(w, h, d, 0.04, paper(c), { front: e, back: e, left: e, right: e }, 1);
};

export default {
  notebook, 'spiral-notebook': spiralNotebook, register, pen, 'pen-set': penSet, 'pencil-set': pencilSet, 'marker-set': markerSet, 'highlighter-set': highlighterSet, eraser, sharpener,
  'geometry-box': geometryBox, 'practical-file': practicalFile, folder, 'paper-ream': paperReam, 'loose-sheets': looseSheets, 'sticky-notes': stickyNotes,
};
