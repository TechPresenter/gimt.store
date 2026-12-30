import { at, box, cyl, extrude, fillet, lathe, patch, polar, repeat, rod, rrect, sheet, sphere, spline, tube } from '../geom.mjs';
import { circle, lin, line, path, rect, star, times } from '../svg.mjs';
import { darken, lighten, mix, onColor, readable } from '../color.mjs';
import { text } from '../text.mjs';
import { RAINBOW, badgeOn, ballpen, bin, brush, cloth, cup, fitLabel, glass, marker, matte, pack, pageBlock, paper, pencil, plastic, plate, print, printed, ruler, says, steel, volume, wood } from '../props.mjs';

const barcode = (x, y, w, h, digits) => { let at0 = x; const out = []; for (let k = 0; at0 < x + w - 10; k++) { const b = 3 + ((k * 7 + 3) % 5) * 2; out.push(rect(at0, y, b, h, '#14151f')); at0 += b + 4 + ((k * 5) % 3) * 3; } return out.join('') + (digits ? text(digits, x + w / 2, y + h * 1.34, h * 0.28, { face: 'semi', fill: '#14151f', anchor: 'middle', max: w }) : ''); };

const stapler = ({ c1, c2, label }) => {
  const m = plastic(c1), base = plastic(c2, { rough: 0.45 });
  const arm = fillet([[-9, 3.4, 0.6], [-8.6, 6.2, 1.4], [-4, 7.4, 3], [8.2, 5.6, 1.6], [9.2, 4.2, 0.6], [9, 3.4, 0.4]], true, 10);
  return {
    parts: at([at(extrude(rrect(20, 4.4, 2), 1.1, base, { bevel: 0.35 }), { rx: -90, y: 0.55 }), at(box(18, 1, 2.8, 0.3, steel()), { y: 2.9, x: 0.2, rz: 3 }), at(extrude(arm, 3.7, m, { bevel: 0.7, seg: 5 }), { rz: 3 }), at(box(3.6, 3.6, 3, 0.6, base), { x: -7.4, y: 2 }), at(cyl(0.7, 4.1, steel(), { bevel: 0.15 }), { rx: 90, x: -7.6, y: 4.1 }), at(box(2.4, 0.2, 2, 0.08, steel()), { x: 7.8, y: 1.2 }), at(plate(6.6, 1.1, 0.5, 0.12, label ? badgeOn(6.6, 1.1, label, darken(c1, 0.25), '#ffffff') : plastic(darken(c1, 0.22))), { y: 5.6, x: 0.4, z: 1.86, rz: 3 }),
      at(repeat(16, (k) => box(0.17, 1, 2.1, 0.03, steel()).map((q) => ({ ...q, p: q.p.map((v, j) => (j % 3 ? v : v + k * 0.21)) }))), { x: 3, y: 0.5, z: 6.4, ry: 18 })], { ry: 8 }),
    view: { az: 26, el: 20, dist: 6, w: 0.86 },
  };
};
const punch = ({ c1, c2 }) => {
  const m = plastic(c1), base = plastic(c2, { rough: 0.45 }), handle = fillet([[-5.6, 0, 0.4], [5, 2.8, 0.8], [6.2, 4.4, 1], [5.4, 5.6, 0.8], [-4.4, 3.4, 1.4], [-6, 1.6, 0.8]], true, 8);
  return {
    parts: at([at(extrude(rrect(12, 12.6, 1.2), 1.7, base, { bevel: 0.4 }), { rx: -90, y: 0.85 }), at(box(5, 2.8, 10.6, 0.5, steel('#c3c9d4')), { x: -2.4, y: 2.6 }), at(extrude(handle, 11, m, { bevel: 0.8, seg: 5 }), { x: 0, y: 4.2 }), [-3, 3].map((z) => [at(cyl(0.5, 3, steel()), { x: 1.4, y: 3.2, z }), at(cyl(1, 0.9, steel('#9aa1af')), { x: 1.4, y: 2.1, z }), at(cyl(0.95, 0.16, matte('#0f1118')), { x: 4.2, y: 1.72, z })]), at(cyl(0.6, 11.8, steel()), { rx: 90, x: -4.6, y: 4.9 }), at(box(0.8, 0.5, 9, 0.15, steel()), { x: 5.4, y: 1.8, z: 0 })], { ry: -28 }),
    view: { az: 8, el: 28, dist: 6, w: 0.82, h: 0.8 },
  };
};
const deskSet = ({ c1, c2 }) => {
  const m = plastic(c1, { rough: 0.4 }), a = plastic(c2);
  return {
    parts: [at(extrude(rrect(24, 12, 1.4), 0.9, m, { bevel: 0.25 }), { rx: -90, y: 0.45 }), at([cup(3.1, 9, m), at(lathe([[3.32, 0], [3.36, 0.7]], a), { y: 6.6 }), [[ballpen('#1d4ed8'), -1.2, 0.4, 8], [pencil('#e5383b', 15), 0.2, -1, -3], [marker('#3fae5a'), 1.2, 0.6, -9], [ballpen(c2), -0.2, 1.2, 2]].map(([q, x, z, r]) => at(q, { x, y: 0.5, z, rz: r }))], { x: -7.6, y: 0.9, z: -0.6 }),
      at([bin(8, 2.6, 8, m), at(box(7.2, 3, 7.2, 0.05, paper('#fff4b8')), { y: 1.9 }), at(sheet(7.2, 7.2, printed(500, 500, () => rect(0, 0, 500, 500, '#fff4b8') + text('Meeting', 250, 190, 88, { face: 'hand', fill: '#3a3656', anchor: 'middle' }) + text('at 4 pm', 250, 310, 88, { face: 'hand', fill: '#3a3656', anchor: 'middle' }), '#fff4b8', { rough: 0.9 })), { rx: -90, y: 3.42 })], { x: 1, y: 0.9, z: 0.9 }),
      at([box(5.6, 3.2, 3.2, 0.5, m), at(box(5.7, 0.4, 3.3, 0.15, a), { y: -0.8 }), repeat(7, (k) => at(box(4.8, 3, 0.09, 0.02, paper(k ? '#ffffff' : '#e8ebf5')), { y: 1.6, z: 0.8 - k * 0.22, rx: -8 }))], { x: 8.4, y: 2.5, z: -2.6 }), at([lathe([[2, 1], [2, -1]], plastic('#f4e9c8', { rough: 0.15 })), lathe([[1.25, 1], [1.25, -1]], matte('#c99b62')), [1, -1].map((s) => at(lathe([[2, 0], [1.25, 0]], plastic('#ead9ac')), { y: s }))], { rx: 90, x: 8.4, y: 2.9, z: 2.6, ry: 12 })],
    view: { az: 20, el: 24, dist: 6, w: 0.86 },
  };
};
const tape = ({ c1, c2, count = 1 }) => {
  const roll = (c, R, w, clear) => [lathe([[R, w / 2], [R, -w / 2]], plastic(c, { rough: 0.16 })), [1, -1].map((s) => at(lathe([[R, 0], [R * 0.62, 0]], printed(8, 256, () => rect(0, 0, 8, 256, c) + times(32, (k) => rect(0, k * 8, 8, 2, darken(c, 0.12))), c, { rough: 0.35 })), { y: (s * w) / 2 })), lathe([[R * 0.62, w / 2], [R * 0.62, -w / 2]], matte(clear ? '#3b74d8' : '#c99b62')), lathe([[R * 0.57, w / 2], [R * 0.57, -w / 2]], matte(clear ? '#2f62bd' : '#b98a52')), [1, -1].map((s) => at(lathe([[R * 0.62, 0], [R * 0.57, 0]], matte('#d8b27e')), { y: (s * w) / 2 }))];
  const n = Math.min(5, Math.max(1, count)), clear = mix(c2, '#f4f8ff', 0.7), spots = [[c1, 5.4, 4.8, false, { rx: 90, x: -3.4, y: 5.4, ry: 22 }], [clear, 4.6, 4.8, true, { x: 6, y: 2.4, z: 3.6 }], [c1, 4.6, 4.8, false, { x: 6.9, y: 7.2, z: 2.9 }], [c2, 3, 2.4, true, { rx: 90, x: -5.4, y: 3, z: 7.4, ry: 34 }], [RAINBOW[2], 3, 2.4, false, { rx: 90, x: 0.6, y: 3, z: 8.6, ry: 12 }]].slice(0, n);
  return { parts: spots.map(([c, R, w, t, p]) => at(roll(c, R, w, t), p)), view: { az: 14, el: 20, dist: 6, w: 0.8, h: 0.78 } };
};
const toner = ({ c1, c2, label }) => {
  const blk = plastic(mix(c1, '#1b1d26', 0.5), { rough: 0.4 }), cart = [at(extrude(fillet([[-3.4, -2.2, 0.6], [2.6, -2.2, 0.8], [3.6, -0.6, 0.8], [3.2, 2.2, 1], [-2.4, 2.8, 1], [-3.6, 1, 0.8]], true), 19, blk, { bevel: 0.3 }), { ry: 90 }), at(cyl(1.55, 17.6, plastic(c2, { rough: 0.12 }), { bevel: 0.1 }), { rz: 90, y: -1.5, z: 2.6 }), [-1, 1].map((s) => [at(cyl(1.9, 0.9, plastic('#e9ecf2')), { rz: 90, x: s * 9.6, y: -1.2, z: 2.2 }), at(cyl(1.1, 1.3, plastic(c2)), { rz: 90, x: s * 9.7, y: 0.9, z: -1.6 })]), at(box(8, 0.5, 2.4, 0.2, plastic(c2)), { y: 2.6, z: -1 })];
  return { parts: [at(box(24, 13, 9, 0.25, matte(c1), { front: print(pack(1440, 780, c1, c2, label || 'Toner'), c1) }), { y: 6.5, z: -6 }), at(cart, { x: 2.6, y: 2.4, z: 5.6, ry: -10 })], view: { az: 24, el: 20, dist: 6, w: 0.88 } };
};
const inkBottle = ({ c1, c2, label, count = 1 }) => {
  const inks = count > 3 ? [['#19a7e0', 'CYAN'], ['#e6278a', 'MAGENTA'], ['#ffd21f', 'YELLOW'], ['#22252f', 'BLACK']] : [c1, c2, '#22252f'].slice(0, count).map((c) => [c, label || 'INK']);
  const one = ([c, word]) => { const tag = printed(2200, 535, (w, h) => rect(0, 0, w, h, '#ffffff') + rect(0, 0, w, 74, c) + rect(0, h - 60, w, 60, c) + path(`M${w / 2} 100c44 62 70 92 70 124a70 70 0 0 1-140 0c0-32 26-62 70-124z`, c) + fitLabel(word, w / 2, 388, 500, 130, readable(c, '#ffffff', 4.5)), '#ffffff', { rough: 0.35 });
    return [lathe(fillet([[0, 9.4], [1.7, 9.4], [1.8, 8.6, 0.2], [3.5, 7.6, 1], [3.5, 0, 0.6], [0, 0]], false, 6), plastic(mix(c, '#000000', 0.12), { rough: 0.12 })), at(lathe([[3.54, 5.4], [3.54, 0]], tag), { y: 1 }), at(cyl(2, 2, plastic(count > 1 ? c : c2)), { y: 10 }), repeat(20, (k) => { const [x, z] = polar(2, k * 18); return at(box(0.16, 1.5, 0.16, 0.06, plastic(darken(count > 1 ? c : c2, 0.12))), { x, z, y: 10 }); }), at(lathe(fillet([[0.9, 0], [0.4, 2.2], [0, 2.3]], false), plastic(count > 1 ? c : c2)), { y: 11 })]; };
  const box1 = at(box(8.4, 13.4, 8, 0.2, matte(c1), { front: print(pack(840, 1340, c1, c2, label || 'Ink'), c1), right: badgeOn(8, 13.4, 'INK', darken(c1, 0.15), '#ffffff') }), { x: -5.4, y: 6.7, z: -3.4 });
  return { parts: count > 1 ? inks.map((c, k) => at(one(c), { x: (k - (inks.length - 1) / 2) * 7.8, ry: 14 })) : [box1, at(one(inks[0]), { x: 3.4, z: 3.4, ry: 18 })], view: { az: 18, el: 14, dist: 6, w: 0.84, h: 0.82 } };
};

const archFile = (c, name, W = 7.6) => {
  const [H, D] = [31, 27], spine = printed(456, 1860, (w, h) => rect(0, 0, w, h, lin([lighten(c, 0.12), c, darken(c, 0.12)], 90)) + rect(70, 190, w - 140, 760, '#ffffff', { rx: 14 }) + fitLabel(name, w / 2, 340, w - 190, 150, readable(c, '#ffffff', 4.5)) + [500, 590, 680, 770, 860].map((y) => line(`M110 ${y}H${w - 110}`, '#b9bdd2', 6)).join(''), c, { rough: 0.35 }), m = matte(c, { rough: 0.4 });
  return [at(box(W, H, 0.35, 0.12, m, { front: spine }), { z: D / 2 }), [-1, 1].map((s) => at(box(0.35, H, D, 0.12, m), { x: s * (W / 2 - 0.17) })), at(pageBlock(D - 3.4, H - 2.4, W * 0.62), { ry: 90, x: -0.3, y: -0.2, z: -0.6 }), at(box(W * 0.84, 0.4, 6, 0.1, steel()), { y: H / 2 - 1.1, z: D / 2 - 5.2 }),
    at([lathe([[1.55, 0], [1.55, 0.3], [1, 0.35], [1, 0]], steel()), at(cyl(1, 0.12, matte('#10121a')), { y: 0.1 })], { rx: 90, y: -H / 2 + 5.4, z: D / 2 + 0.15 }), at(box(W, 0.5, 0.6, 0.15, steel()), { y: -H / 2 + 0.2, z: D / 2 })];
};
const leverArch = ({ c1, c2, label, count = 1 }) => {
  const n = Math.min(4, Math.max(1, count)), inks = [c1, '#f5b81f', c2, RAINBOW[3]].slice(0, n);
  return { parts: inks.map((c, k) => at(archFile(c, label || 'A4 FILE'), { x: (k - (n - 1) / 2) * 7.9, z: k === 1 ? 0.8 : 0 })), view: { az: 32, el: 16, dist: 5.5, w: 0.84, h: 0.84 } };
};
const boxFile = ({ c1, c2, label }) => {
  const [W, H, D] = [22, 28, 7.4], front = printed(880, 1120, (w, h) => rect(0, 0, w, h, lin([lighten(c1, 0.12), c1, darken(c1, 0.15)], 25)) + rect(0, 0, 90, h, darken(c1, 0.25)) + rect(170, 150, 620, 330, '#ffffff', { rx: 18 }) + fitLabel(label || 'Box File', 480, 235, 540, 110, readable(c1, '#ffffff', 4.5)) + [330, 390, 450].map((y) => line(`M220 ${y}H740`, '#b9bdd2', 5)).join('') + rect(0, h - 120, w, 40, c2), c1, { rough: 0.5 });
  const spine = printed(300, 1120, (w, h) => rect(0, 0, w, h, darken(c1, 0.1)) + rect(50, 150, w - 100, 420, '#ffffff', { rx: 12 }) + `<g transform="translate(${w / 2} 360) rotate(-90)">${text(label || 'Box File', 0, 28, 84, { face: 'black', fill: readable(c1, '#ffffff', 4.5), anchor: 'middle', max: 360 })}</g>` + rect(0, h - 120, w, 40, c2), c1, { rough: 0.5 }), m = matte(c1, { rough: 0.5 });
  return {
    parts: [at(box(W, H, 0.4, 0.15, m, { front }), { z: D / 2 }), at(box(W, H, 0.4, 0.15, m), { z: -D / 2 }), at(box(0.4, H, D, 0.15, m, { left: spine }), { x: -W / 2 + 0.2 }), at(box(W - 1.4, H - 0.6, D - 0.6, 0.1, matte(darken(c1, 0.35))), { x: -0.3 }), [H / 2 - 0.2, -H / 2 + 0.2].map((y) => at(box(W - 0.6, 0.3, D, 0.1, m), { y })),
      at([lathe([[1.5, 0], [1.5, 0.3], [0.9, 0.35], [0.9, 0]], steel()), at(cyl(0.9, 0.14, matte('#10121a')), { y: 0.1 })], { rz: 90, ry: 0, x: -W / 2 - 0.02, y: -7.4 }), at(box(1.2, 2.2, 1.6, 0.3, steel()), { x: W / 2 + 0.1, z: D / 2 - 0.9 })],
    view: { az: -30, el: 13, dist: 5.5, h: 0.84 },
  };
};
const lamination = ({ c1, c2, label }) => {
  const cert = printed(1000, 720, (w, h) => rect(0, 0, w, h, '#f7ecd0') + rect(0, 0, w, h, 'none', { stroke: c1, strokeWidth: 70 }) + rect(54, 54, w - 108, h - 108, 'none', { stroke: '#c8922a', strokeWidth: 10 }) + text('Certificate', w / 2, 220, 130, { face: 'serif', fill: '#2b2a55', anchor: 'middle' }) + times(3, (k) => rect(210 + k * 40, 310 + k * 60, 580 - k * 80, 18, '#8f93b8', { rx: 9 })) + path(star(16, 74, 60, w / 2, 570), '#d6a63a') + circle(w / 2, 570, 42, '#f3cf73'), '#f7ecd0', { rough: 0.12, gloss: 0.8 });
  return {
    parts: [at(box(17, 23.4, 3.6, 0.2, matte(c1), { front: print(pack(1000, 1376, c1, c2, label || 'Laminating Pouches'), c1, { rough: 0.3 }) }), { y: 11.7, z: -4.6 }), repeat(5, (k) => at(box(20, 0.06, 14, 0.02, glass('#8fc4ea', 0.2, { gloss: 1 })), { x: 6 + k * 0.4, y: 0.1 + k * 0.14, z: 8 - k * 0.3, ry: -9 - k * 2 })), at(sheet(16.6, 11, cert), { rx: -90, ry: -19, x: 7.6, y: 0.82, z: 6.8 })],
    view: { az: 20, el: 26, dist: 6, w: 0.88, h: 0.82 },
  };
};
const labelSheets = ({ c1, c2, label }) => {
  const [w, h] = [17, 24], grid = printed(1020, 1440, (a, b) => rect(0, 0, a, b, '#cfd6e6') + times(24, (k) => { const x = 28 + (k % 3) * 324, y = 34 + Math.floor(k / 3) * 172; return rect(x, y, 306, 156, k === 7 ? '#cfd6e6' : '#ffffff', { rx: 18 }) + (k < 3 ? rect(x, y, 306, 156, [c1, c2, RAINBOW[3]][k], { rx: 18 }) : ''); }), '#ffffff', { rough: 0.7 });
  return {
    parts: [at(pageBlock(w, h, 1.4), { rx: -90, y: 0.7 }), at(sheet(w, h, grid), { rx: -90, y: 1.44 }), at(sheet(w, h, grid), { rx: -90, ry: -7, y: 1.5, x: 0.8, z: -0.3 }), at(patch((u, v) => [(u - 0.5) * 5.4, 0.2 + 1.9 * (u - 0.1) ** 2 * 1.6, (v - 0.5) * 2.8], 16, 2, printed(540, 280, (a, b) => rect(0, 0, a, b, '#ffffff') + rect(0, 0, 90, b, c1) + rect(130, 60, 330, 40, '#30334e', { rx: 12 }) + rect(130, 130, 250, 28, '#b6bace', { rx: 12 }) + rect(130, 184, 290, 28, '#b6bace', { rx: 12 }), '#ffffff')), { x: 3.4, y: 1.9, z: 3.4, ry: -16 }),
      at([box(w + 0.2, 1.8, 5, 0.05, matte(c1), { top: printed(1360, 400, (a, b) => rect(0, 0, a, b, lin([lighten(c1, 0.1), c1])) + rect(0, b - 34, a, 34, c2) + fitLabel(label || 'Label sheets', a / 2, b * 0.44, a * 0.8, b * 0.56, onColor(c1)), c1) })], { y: 0.92, z: 9.2 })],
    view: { az: 22, el: 46, dist: 6, w: 0.86, h: 0.82 },
  };
};

/** Low open carton with a printed front, used for kits. */
const crate = (w, h, d, c1, c2, label) => [bin(w, h, d, matte(c1, { rough: 0.6 }), { t: 0.35, r: 0.1, front: print(pack(1300, Math.round((1300 * h) / w), c1, c2, label), c1) }), [-1, 1].map((s) => at(box(w, 0.25, 4, 0.06, matte(lighten(c1, 0.15))), { y: h - 0.6, z: s * (d / 2 + 1.5), rx: s * 48 })).slice(0, 1)];
const smallBook = (c, a, word) => volume(11, 15.5, 1.4, { front: printed(550, 775, (w, h) => rect(0, 0, w, h, lin([lighten(c, 0.12), darken(c, 0.12)], 20)) + path(`M0 ${h * 0.7}Q${w * 0.4} ${h * 0.58} ${w} ${h * 0.74}V${h}H0Z`, a) + fitLabel(word, w / 2, h * 0.24, w * 0.8, h * 0.28, onColor(c)), c, { rough: 0.45 }), jacket: c, r: 0.4 });
const schoolKit = ({ c1, c2, label }) => ({
  parts: [crate(25, 11, 13, c1, c2, label || 'School Kit'), at(smallBook('#2563eb', '#ffd24a', 'English'), { x: -6, y: 10.4, z: -3.4, rz: 4 }), at(smallBook('#e5383b', '#ffe9a8', 'Maths'), { x: -3.4, y: 9.4, z: -0.8, rz: -3 }), [RAINBOW[0], RAINBOW[2], RAINBOW[3], RAINBOW[4], RAINBOW[6]].map((c, k) => at(pencil(c, 16, { r: 0.46 }), { x: 2.9 + k * 1.1, y: 1.4 + (k % 2), z: 1.6 - (k % 3), rz: 5 - k * 3 })), at(ruler('#ffd34d', 18, 2.6), { rz: 84, x: 4.6, y: 10.4, z: -4 }),
    at([lathe(fillet([[0, 15], [2.4, 15, 0.8], [2.6, 0, 0.4], [0, 0]], false, 6), plastic('#38bdf8')), at(cyl(1.9, 2.4, plastic('#1e3a8a')), { y: 16 })], { x: 9.8, y: 0.4, z: -1.6 }), at(box(5.4, 1.9, 2.6, 0.35, matte('#ffffff')), { x: -7.6, y: 0.95, z: 10.4, ry: 22 }), at(box(3.4, 2, 2.7, 0.25, matte('#2563eb')), { x: -8.5, y: 0.96, z: 10.76, ry: 22 }), at(brush(c2, 14, { r: 0.4 }), { rz: 90, x: 9, y: 0.45, z: 9.4, ry: 12 })],
  view: { az: 20, el: 19, dist: 6, w: 0.88, h: 0.85 },
});
const comboBox = ({ c1, c2, label }) => {
  const [W, H, D] = [21, 14, 12], band = matte(c2, { rough: 0.4 });
  const front = printed(1260, 840, (w, h) => rect(0, 0, w, h, lin([lighten(c1, 0.14), c1, darken(c1, 0.2)], 25)) + times(6, (k) => path(star(4, 26, 8, 120 + k * 210, k % 2 ? 90 : 760), '#ffffff', { fillOpacity: 0.35 })), c1), tag = badgeOn(13.6, 4.8, label || 'Combo Pack', '#ffffff', readable(c1, '#ffffff', 4.5));
  const loop = (s) => at(tube(spline([[0, 0, 0], [s * 2.4, 2.6, 0.2], [s * 5, 2.2, 0], [s * 4.4, 0.4, 0], [0, 0, 0]], 10), 1.1, band, { ry: 0.14, up: [0, 0, 1] }), { y: H + 1.1 });
  return {
    parts: [at(box(W, H, D, 0.25, matte(c1), { front }), { y: H / 2, z: -3 }), at(box(W + 0.6, 2.6, D + 0.6, 0.25, matte(lighten(c1, 0.08))), { y: H - 0.4, z: -3 }), at(box(3, H + 1.1, D + 0.8, 0.1, band), { y: H / 2 + 0.45, z: -3.05, x: 0, s: [1, 1, 0.995] }), at(box(W + 0.8, 0.2, 3, 0.08, band), { y: H + 0.94, z: -3 }), at(plate(15, 5.8, 0.9, 0.4, tag, matte('#ffffff')), { y: 7.6, z: 3.5 }), at([loop(1), loop(-1), at(sphere(1, band), { y: H + 1.5, s: [1, 1, 1] })], { z: -3 }),
      at(smallBook('#e5383b', '#ffe9a8', 'Maths'), { rx: -90, x: -5.6, y: 0.75, z: 9.6, ry: 14 }), at(smallBook('#0f766e', c2, 'Science'), { rx: -90, x: -5.2, y: 2.2, z: 9.4, ry: 4 }), at(ballpen('#1d4ed8'), { rz: 90, x: 12.6, y: 0.5, z: 7.4, ry: 8 }), at(pencil(c2, 13), { rz: 90, x: 12, y: 0.45, z: 9.8, ry: 14 })],
    view: { az: 24, el: 22, dist: 6, w: 0.86, h: 0.84 },
  };
};

const whiteboard = ({ c1, c2, label }) => {
  const lesson = () => text('Today: Fractions', 90, 170, 110, { face: 'hand', fill: c2 }) + line('M90 215Q400 196 830 214', '#e5383b', 9) + circle(330, 560, 210, 'none', { stroke: '#22252f', strokeWidth: 10 }) + path('M330 560V350A210 210 0 0 1 330 770Z', '#7cc6ff') + line('M330 350V770M120 560H540', '#22252f', 9) + text('1/2 + 1/4 = 3/4', 680, 520, 120, { face: 'hand', fill: '#22252f', max: 820 }) + line('M700 640H1380M700 730H1240M700 820H1320', '#3fae5a', 9);
  const note = (a) => text(label, a / 2, 480, 300, { face: 'hand', fill: '#2563eb', anchor: 'middle', max: 1240 }) + line('M330 580Q800 530 1270 575', '#e5383b', 12) + line('M330 720H1270M330 810H1060', '#3fae5a', 9);
  const [w, h] = [32, 21], frame = steel(mix(c1, '#c9cfda', 0.4), { rough: 0.35 }), face = printed(1600, 1050, (a, b) => rect(0, 0, a, b, '#fbfcfe') + (label ? note(a) : lesson()), '#fbfcfe', { rough: 0.12 });
  return {
    parts: [at(box(w, h, 0.7, 0.1, matte('#ffffff'), { front: face }), {}), [-1, 1].map((s) => [at(box(w + 1.4, 1.1, 1.4, 0.3, frame), { y: (s * h) / 2 }), at(box(1.1, h + 1.4, 1.4, 0.3, frame), { x: (s * w) / 2 })]), [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => at(box(2.2, 2.2, 1.7, 0.6, plastic(c2)), { x: (a * w) / 2, y: (b * h) / 2 })), at(box(15, 0.5, 3, 0.2, frame), { y: -h / 2 - 0.2, z: 2 }), at(box(5, 1.7, 2.2, 0.5, plastic(c2)), { x: -4, y: -h / 2 + 0.9, z: 2.1 }), at(marker('#e5383b', { len: 8, r: 0.6 }), { rz: 90, x: 6.6, y: -h / 2 + 0.7, z: 2.2 }),
      [-1, 1].map((s) => rod([s * 9, h / 2, -0.8], [s * 10.6, -h / 2 - 5, -7], 0.5, frame)), [-1, 1].map((s) => rod([s * 9, -h / 2, 0], [s * 10.6, -h / 2 - 5, 3.6], 0.5, frame))],
    view: { az: 20, el: 9, dist: 6, w: 0.88 },
  };
};
const duster = (a) => {
  const { c1, c2, count = 1 } = a, n = Math.min(4, count), oak = wood(mix(c2, '#d99f58', 0.55));
  const stick = (c, x, z, r) => at(cyl(0.62, 7, matte(c, { rough: 0.95 }), { r2: 0.52, bevel: 0.12 }), { rz: 90, ry: r, x, y: 0.62, z });
  const one = [at(extrude(rrect(17, 6.4, 0.9), 1.9, cloth(c1), { bevel: 0.35 }), { rx: -90, y: 0.95 }), repeat(5, (k) => at(box(0.12, 1.95, 6.5, 0.05, cloth(darken(c1, 0.4))), { x: -5.7 + k * 2.85, y: 0.95 })), at(extrude(rrect(16.6, 6, 0.9), 2.4, oak, { bevel: 0.6 }), { rx: -90, y: 3 }), at(sheet(8, 1.9, badgeOn(8, 1.9, 'DUSTER', mix(c2, '#d99f58', 0.55), darken(c2, 0.45))), { rx: -90, y: 4.22 })];
  const loose = says(a, /whiteboard/i) ? [] : [stick('#ffffff', -3, 6.6, 12), stick('#ffe27a', 5.4, 6.4, -20), stick('#ff9db8', 2, 8.6, 6)];
  return { parts: [repeat(n, (k) => at(one, { ry: [10, 4, 14, 0][k], x: k % 2 ? 1.6 : 0, y: Math.floor(k / 2) * 4.25, z: (k % 2) * -7.8 })), loose], view: { az: 18, el: 28, dist: 6, w: 0.84 } };
};
const chalk = (a) => {
  const { c1, c2, label } = a, inks = says(a, /white/i) ? Array(5).fill('#f7f5ee') : ['#ffffff', '#ffe27a', '#ff9db8', '#9ad6ff', '#a6e8b2'], stick = (c, l = 8.4) => at(cyl(0.68, l, matte(c, { rough: 0.95 }), { r2: 0.56, bevel: 0.12 }), { y: l / 2 });
  return {
    parts: [bin(12.4, 6.2, 5.2, matte(c1, { rough: 0.6 }), { t: 0.2, r: 0.05, front: print(pack(1240, 620, c1, c2, label || 'Chalk'), c1) }), repeat(24, (k) => at(stick(inks[(k * 3 + Math.floor(k / 8)) % 5]), { x: -5.3 + (k % 8) * 1.5, y: 0.3 + ((k * 5) % 4) * 0.22, z: -1.5 + Math.floor(k / 8) * 1.5 })), [[0, -3, 5.8, 8], [1, 3.6, 5.6, -16], [2, 0.6, 7.6, 4], [3, 8.4, 4.4, 40]].map(([k, x, z, r]) => at(at(stick(inks[k], 7.4), { y: -3.7 }), { rz: 90, ry: r, x, y: 0.68, z }))],
    view: { az: 20, el: 24, dist: 6, w: 0.84 },
  };
};
const noticeBoard = (a) => {
  const { c1, c2 } = a, felt = says(a, /felt|fabric/i), [w, h] = [31, 21], oak = felt ? steel(mix(c2, '#c9cfda', 0.4), { rough: 0.35 }) : wood(mix(c1, '#c98f56', 0.5)), cork = felt ? cloth(c1) : printed(1240, 840, (a, b) => rect(0, 0, a, b, '#d9ab74') + times(900, (k) => circle((k * 397.7) % a, (k * 211.3) % b, 2 + (k % 4), ['#b98548', '#e9c798', '#a87238', '#cf9a5c'][k % 4])), '#d9ab74', { rough: 0.95, gloss: 0.3 });
  const note = (nw, nh, c, x, y, r, pin, draw) => at([at(patch((u, v) => [(u - 0.5) * nw, (0.5 - v) * nh, 0.1 + 0.5 * v * v], 4, 10, printed(400, Math.round((400 * nh) / nw), (a, b) => rect(0, 0, a, b, c) + draw(a, b), c, { rough: 0.9, gloss: 0.3 })), {}), at(sphere(0.52, plastic(pin)), { y: nh / 2 - 0.8, z: 0.55 }), at(cyl(0.28, 0.6, plastic(darken(pin, 0.1))), { rx: 90, y: nh / 2 - 0.8, z: 0.3 })], { x, y, z: 0.4, rz: r });
  const lines = (c) => (a, b) => times(4, (k) => line(`M50 ${b * (0.36 + k * 0.15)}H${a - (k % 2 ? 130 : 50)}`, c, 13));
  return {
    parts: [at(box(w, h, 0.7, 0.05, felt ? cloth(c1) : matte('#d9ab74'), { front: cork }), {}), [-1, 1].map((s) => [at(box(w + 1.8, 1.5, 1.7, 0.35, oak), { y: (s * h) / 2 }), at(box(1.5, h + 1.8, 1.7, 0.35, oak), { x: (s * w) / 2 })]),
      note(8, 10.4, '#ffffff', -9.4, 1.6, 3, c2, (a, b) => rect(40, b * 0.2, a - 80, 58, c2, { rx: 10 }) + text('NOTICE', a / 2, b * 0.2 + 45, 44, { face: 'black', fill: onColor(c2), anchor: 'middle' }) + times(5, (k) => line(`M50 ${b * (0.44 + k * 0.1)}H${a - (k % 2 ? 120 : 50)}`, '#b9bdd2', 12))), note(6.4, 6.4, '#ffe45c', -0.6, 4, -5, RAINBOW[4], lines('#a08a1f')), note(6.4, 6.4, '#ff9ecb', 1.2, -4.6, 6, RAINBOW[3], lines('#a34b74')), note(7.4, 9, '#dff1ff', 9.6, 2.4, -3, RAINBOW[0], (a, b) => circle(a / 2, b * 0.44, 80, '#ffd24a') + path(`M40 ${b * 0.86}L${a * 0.36} ${b * 0.56}L${a * 0.6} ${b * 0.78}L${a * 0.76} ${b * 0.66}L${a - 40} ${b * 0.86}Z`, '#3d8a50')), note(5.4, 4.4, '#a6e8b2', 9, -6.8, 4, RAINBOW[6], lines('#3f8a52'))],
    view: { az: 20, el: 8, dist: 6, w: 0.88 },
  };
};
const bookRack = ({ c1 }) => {
  const oak = wood(c1), [W, D] = [24, 8], shelf = (y) => at(box(W, 0.9, D, 0.2, oak), { y }), inks = [...RAINBOW.slice(0, 10), '#0f766e', '#334155'];
  const row = (y, seed) => { let x = -W / 2 + 1.3; const out = []; for (let k = 0; x < W / 2 - 3.6; k++) { const t = 1.3 + ((k * 7 + seed * 3) % 4) * 0.35, h = 7 + ((k * 5 + seed) % 4) * 0.55, c = inks[(k * 5 + seed * 4) % inks.length], sp = printed(120, 640, (a, b) => rect(0, 0, a, b, lin([lighten(c, 0.2), c, darken(c, 0.2)], 90)) + rect(0, 70, a, 18, '#ffffff', { fillOpacity: 0.8 }) + rect(0, b - 90, a, 18, '#ffffff', { fillOpacity: 0.8 }) + rect(34, 170, 52, 250, '#ffffff', { fillOpacity: 0.85, rx: 8 }), c, { rough: 0.45 }); out.push(at([box(t - 0.08, h, 6, 0.12, matte(c), { front: sp }), at(box(t - 0.3, h - 0.2, 5.6, 0.05, paper()), { y: 0.14, z: -0.1 })], { x: x + t / 2, y: y + 0.45 + h / 2, z: 0.4 })); x += t; } out.push(at(at(box(1.4, 7.6, 6, 0.12, matte(inks[(seed * 3) % 12])), { x: -0.7, y: 3.8 }), { x: x + 2.4, y: y + 0.45, z: 0.4, rz: 14 })); return out; };
  return { parts: [[-1, 1].map((s) => at(box(1, 33, D, 0.25, oak), { x: s * (W / 2 + 0.4), y: 16 })), [1, 11.4, 21.8, 32].map(shelf), at(box(W, 32, 0.4, 0.05, wood(darken(c1, 0.2))), { y: 16, z: -D / 2 + 0.2 }), row(1, 0), row(11.4, 1), row(21.8, 2)], view: { az: 24, el: 11, dist: 6, h: 0.87 } };
};
const libraryCards = ({ c1, c2, label }) => {
  const card = printed(1100, 720, (w, h) => rect(0, 0, w, h, '#fffdf3') + rect(0, 0, w, 130, c2) + fitLabel(label || 'Library Card', w / 2, 66, w * 0.8, 92, onColor(c2)) + ['Name', 'Member no.'].map((s, k) => text(s, 50, 215 + k * 74, 44, { face: 'semi', fill: '#4a4b68' }) + line(`M330 ${222 + k * 74}H${w - 60}`, '#b9bdd2', 5)).join('') + times(5, (k) => line(`M50 ${370 + k * 62}H${w - 50}`, '#c7cbe0', 4)) + line(`M400 330V${h - 60}M740 330V${h - 60}`, '#e29aa4', 4) + text('Book', 60, 358, 36, { face: 'bold', fill: '#4a4b68' }) + text('Issued', 420, 358, 36, { face: 'bold', fill: '#4a4b68' }) + text('Returned', 760, 358, 36, { face: 'bold', fill: '#4a4b68' }), '#fffdf3', { rough: 0.85, gloss: 0.3 });
  const oak = wood(mix(c1, '#d99f58', 0.55)), tabs = [RAINBOW[0], RAINBOW[2], RAINBOW[3], RAINBOW[4]];
  return {
    parts: [at(bin(16.4, 7, 15, oak, { t: 0.7, r: 0.2 }), { z: -4 }), repeat(22, (k) => at([box(14, 9.4, 0.12, 0.03, paper(k % 5 === 0 ? tabs[(k / 5) % 4] : '#fdf6e0')), k % 5 === 0 ? at(box(3, 1.2, 0.12, 0.03, paper(tabs[(k / 5) % 4])), { x: -5 + ((k / 5) % 4) * 3.2, y: 5.1 }) : []], { y: 5.6, z: 2 - k * 0.55, rx: -9 })), at([at(cyl(0.35, 0.8, steel('#d9b765')), { rx: 90, z: 0.4 }), at(sphere(0.9, steel('#d9b765')), { z: 1.1 })], { y: 3.4, z: 3.5 }),
      repeat(3, (k) => at(box(15, 0.12, 9.8, 0.03, paper('#fffdf3'), k === 2 ? { top: card } : {}), { x: 4 - k * 0.6, y: 0.08 + k * 0.14, z: 11.6 - k * 0.2, ry: -4 - k * 5 }))],
    view: { az: 22, el: 30, dist: 6, w: 0.86, h: 0.84 },
  };
};
const barcodeLabels = () => {
  const R = 6.6, w = 7.6;
  const face = printed(1000, 2100, (a, b) => rect(0, 0, a, b, '#d9deea') + times(8, (k) => rect(24, 14 + k * 262, a - 48, 236, '#ffffff', { rx: 24 }) + barcode(130, 44 + k * 262, 740, 116, '8 901234 56789')), '#d9deea', { rough: 0.55 });
  const roll = [at(lathe([[R, w / 2], [R, -w / 2]], printed(2600, 480, (a, b) => rect(0, 0, a, b, '#d9deea') + times(8, (k) => rect(k * 325 + 12, 20, 301, b - 40, '#ffffff', { rx: 22 }) + `<g transform="translate(${k * 325 + 230} 60) rotate(90)">${barcode(0, 0, 350, 100, '')}</g>`), '#ffffff', { rough: 0.55 }), { seg: 96 }), { rz: 90 }), [1, -1].map((s) => [at(lathe([[R, 0], [R * 0.4, 0]], printed(8, 256, () => rect(0, 0, 8, 256, '#f4f5f9') + times(42, (k) => rect(0, k * 6, 8, 1.6, '#cfd4e0')), '#f4f5f9', { rough: 0.8 })), { rz: 90, x: (s * w) / 2 }), at(lathe([[R * 0.4, 0], [R * 0.33, 0]], matte('#c99b62')), { rz: 90, x: (s * w) / 2 })]), at(lathe([[R * 0.33, w / 2], [R * 0.33, -w / 2]], matte('#b98a52')), { rz: 90 })];
  const run = patch((u, v) => { const L = 17, s = v * L; return [(u - 0.5) * w, 0.1 + 0.7 * Math.max(0, v - 0.75) ** 2 * 16 * 0.5, s]; }, 2, 24, face);
  return { parts: [at(roll, { y: R }), run], view: { az: 42, el: 24, dist: 6, w: 0.84, h: 0.82 } };
};

export default {
  stapler, punch, 'desk-set': deskSet, tape, toner, 'ink-bottle': inkBottle, 'box-file': boxFile, 'lever-arch': leverArch, lamination, 'label-sheets': labelSheets, 'school-kit': schoolKit, whiteboard, duster, chalk, 'notice-board': noticeBoard, 'book-rack': bookRack, 'library-cards': libraryCards, 'barcode-labels': barcodeLabels, 'combo-box': comboBox,
};
