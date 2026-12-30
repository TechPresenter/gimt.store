import { at, box, cyl, extrude, fillet, lathe, patch, polar, repeat, rod, rrect, sheet, tube } from '../geom.mjs';
import { circle, lin, oval, path, rect, times } from '../svg.mjs';
import { darken, lighten, mix, onColor, readable } from '../color.mjs';
import { text } from '../text.mjs';
import { RAINBOW, aim, badgeOn, brush, colours, cup, fitLabel, matte, pack, pageBlock, paper, pencil, plastic, plate, print, printed, rubber, steel, wireRings, wood } from '../props.mjs';

const landscape = (w, h, c1, c2) => rect(0, 0, w, h, lin([mix(c1, '#ffffff', 0.25), mix(c1, '#ffffff', 0.7), mix(c2, '#ffffff', 0.55)])) + circle(w * 0.7, h * 0.36, h * 0.11, '#fff6cf')
  + path(`M0 ${h * 0.62}L${w * 0.24} ${h * 0.34}L${w * 0.42} ${h * 0.56}L${w * 0.62} ${h * 0.3}L${w} ${h * 0.64}V${h}H0Z`, mix(c1, '#2b3a67', 0.45)) + path(`M${w * 0.62} ${h * 0.3}L${w * 0.7} ${h * 0.38}L${w * 0.63} ${h * 0.42}L${w * 0.56} ${h * 0.38}ZM${w * 0.24} ${h * 0.34}L${w * 0.31} ${h * 0.43}L${w * 0.24} ${h * 0.45}L${w * 0.18} ${h * 0.41}Z`, '#ffffff')
  + path(`M0 ${h * 0.68}Q${w * 0.3} ${h * 0.54} ${w * 0.58} ${h * 0.68}T${w} ${h * 0.62}V${h}H0Z`, '#5fae62') + path(`M0 ${h * 0.82}Q${w * 0.36} ${h * 0.66} ${w * 0.66} ${h * 0.82}T${w} ${h * 0.78}V${h}H0Z`, '#3d8a50')
  + path(`M${w * 0.42} ${h}Q${w * 0.6} ${h * 0.86} ${w * 0.5} ${h * 0.75}Q${w * 0.76} ${h * 0.86} ${w * 0.7} ${h}Z`, mix(c1, '#ffffff', 0.45)) + times(7, (k) => circle(w * (0.08 + k * 0.05), h * (0.9 + (k % 2) * 0.04), h * 0.014, k % 2 ? c2 : '#ffffff'));

const sketchbook = ({ c1, c2, label }) => {
  const [w, h] = [18, 24.5], front = printed(900, 1225, (a, b) => rect(0, 0, a, b, lin([lighten(c1, 0.12), c1, darken(c1, 0.15)], 25)) + rect(120, 350, a - 200, 600, '#fffdf6', { rx: 10 })
    + `<g transform="translate(150 380) scale(${(a - 260) / 700} ${540 / 500})">${landscape(700, 500, '#4aa3df', c2)}</g>` + rect(120, 350, a - 200, 600, 'none', { stroke: '#ffffff', strokeWidth: 26 })
    + fitLabel(label || 'Sketchbook', a * 0.53, 205, a * 0.76, 170, onColor(c1)) + rect(a * 0.4, 1060, a * 0.26, 16, c2, { rx: 8 }), c1, { rough: 0.55 });
  const shape = rrect(w, h, [0.3, 0.8, 0.8, 0.3]);
  return {
    parts: [at(extrude(shape, 0.2, matte(c1), { front }), { z: 0.9 }), pageBlock(w - 0.3, h - 0.3, 1.5), at(extrude(shape, 0.24, matte('#c9a572')), { z: -0.9 }), at(wireRings(h - 1.8, 17, 1.2, steel('#3f444f')), { x: -w / 2 + 0.15 }),
      at(aim(pencil(c2, 17, { tip: '#2b2c33' }), [0, 0, 0], [0.42, 1, -0.36]), { x: 5.2, y: -h / 2 + 0.3, z: 6 })],
    view: { az: 20, el: 11, dist: 5.5, h: 0.84, w: 0.86 },
  };
};

const sketchPens = ({ c1, c2, label, count }) => {
  const n = Math.min(12, Math.max(6, count ?? 12)), w = n * 1.52 + 0.6;
  const one = (c) => [at(cyl(0.68, 9.4, plastic('#fafafa'), { bevel: 0.15 }), { y: 4.7 }), at(cyl(0.7, 1, plastic(c), { bevel: 0.15 }), { y: 0.55 }),
    at(lathe(fillet([[0.74, 0], [0.74, 3.3, 0.3], [0.4, 4.2, 0.25], [0, 4.2]], false, 4), plastic(c)), { y: 9.4 }), at(box(0.24, 2.4, 0.18, 0.07, plastic(darken(c, 0.15))), { y: 11.1, z: 0.8 })];
  const card = print(pack(1400, Math.round((1400 * 6.4) / w), c1, c2, label || 'Sketch Pens'), c1);
  return {
    parts: [repeat(n, (k) => at(one(RAINBOW[k]), { x: (k - (n - 1) / 2) * 1.52, y: 0.2 })), at(box(w, 6.4, 0.18, 0.06, matte(c1), { front: card }), { y: 3.2, z: 1.05 }),
      at(box(w, 0.2, 2.2, 0.06, matte(c1)), { y: 0.1 }), at(box(w, 14.4, 0.12, 0.05, matte(lighten(c1, 0.75))), { y: 7.2, z: -1.05 }), ...[-1, 1].map((s) => at(box(0.12, 6.4, 2.2, 0.05, matte(darken(c1, 0.12))), { y: 3.2, x: (s * w) / 2 }))],
    view: { az: 16, el: 12, dist: 6, w: 0.86 },
  };
};
const colourPencils = ({ c1, c2, label, count }) => {
  const n = Math.min(24, Math.max(6, count ?? 12)), rows = n > 12 ? 2 : 1, cols = Math.ceil(n / rows), w = cols * 0.98 + 0.7, d = rows * 1.05 + 0.6;
  const inks = ['#fff3b0', '#ffd400', '#ffa200', '#ff6a13', '#e5281f', '#b3123c', '#f06aa5', '#a33bb8', '#5a33b5', '#1f3fb0', '#1f84d6', '#33b8e6', '#0f9d9a', '#1d8a47', '#6cbf3c', '#b9d432', '#d9a45b', '#a5622b', '#6b3d1e', '#c9ccd4', '#7a7f8c', '#22242c', '#ff9db0', '#8fd3f4'];
  const card = print(pack(1200, Math.round((1200 * 9.8) / w), c1, c2, label || 'Colour Pencils'), c1);
  return {
    parts: [repeat(n, (k) => { const r = Math.floor(k / cols), c = inks[Math.round((k * (inks.length - 1)) / Math.max(1, n - 1))]; return at(pencil(c, 17, { r: 0.47, band: false }), { x: ((k % cols) - (cols - 1) / 2) * 0.98, y: 0.2 + (rows - 1 - r) * 1.5, z: (r ? 1 : -1) * (rows - 1) * -0.5 }); }),
      at(box(w, 9.8, 0.16, 0.05, matte(c1), { front: card }), { y: 4.9, z: d / 2 }), at(box(w, 11.6, 0.16, 0.05, matte(darken(c1, 0.15))), { y: 5.8, z: -d / 2 }),
      ...[-1, 1].map((s) => at(box(0.16, 10.4, d, 0.05, matte(darken(c1, 0.1))), { y: 5.2, x: (s * w) / 2 })), at(box(w, 0.16, d, 0.05, matte(c1)), { y: 0.1 })],
    view: { az: 20, el: 14, dist: 6, w: 0.84, h: 0.84 },
  };
};

const watercolour = ({ c1, c2, label, count = 12 }) => {
  const n = Math.min(18, Math.max(8, count)), cols = Math.ceil(n / 2), w = cols * 3 + 1.4, d = 9.6, shell = plastic(c1), inks = colours(n + 2, '#e5281f', '#ffd400').filter((c, k) => k !== 2 && k !== 4);
  return {
    parts: [at(extrude(rrect(w, d, 1), 1.3, shell, { bevel: 0.25 }), { rx: -90, y: 0.65 }), at(plate(w - 0.7, d - 0.7, 0.7, 0.12, plastic('#ffffff')), { rx: -90, y: 1.33 }),
      repeat(n, (k) => { const x = ((k % cols) - (cols - 1) / 2) * 3, z = k < cols ? -3 : 0.05; return [at(cyl(1.28, 0.3, plastic('#eef0f6'), { bevel: 0.1 }), { x, z, y: 1.45 }), at(lathe(fillet([[0, 0.06], [0.55, 0.08, 0.6], [1.08, 0.24, 0.08], [1.08, 0]], false, 5), matte(inks[k % inks.length], { rough: 0.5 })), { x, z, y: 1.6 })]; }),
      at(box(w - 2, 0.3, 1.9, 0.14, plastic(darken('#ffffff', 0.12))), { y: 1.4, z: 3.1 }), at(brush(c2, 13, { r: 0.4 }), { rz: 90, x: w / 2 - 1.8, y: 1.95, z: 3.1 }),
      at(extrude(rrect(w, d, 1), 0.7, shell, { bevel: 0.25, front: print(pack(1400, Math.round((1400 * d) / w), c1, c2, label || 'Water Colours'), c1, { rough: 0.25 }) }), { y: d / 2 + 0.9, z: -d / 2 - 1.5, rx: -17 })],
    view: { az: 18, el: 36, dist: 6, w: 0.86, h: 0.84 },
  };
};
const posterPaint = ({ c1, c2, label, count = 6 }) => {
  const n = Math.min(8, Math.max(1, count)), front = Math.ceil(n / 2);
  const jar = (c) => {
    const wrap = printed(1600, 1100, (w, h) => rect(0, 0, w, h, c) + rect(w / 2 - 260, 300, 520, 460, '#fff', { rx: 34 }) + fitLabel(label || 'Poster Colour', w / 2, 480, 420, 230, darken(c, 0.35)) + rect(w / 2 - 180, 660, 360, 50, c, { rx: 25 }), c, { rough: 0.22 });
    return [lathe(fillet([[0, 6.2], [2.4, 6.2, 0.7], [2.5, 0, 0.5], [0, 0]], false, 5), wrap), at(cyl(2.15, 1.9, plastic('#ffffff'), { bevel: 0.25 }), { y: 7 }), repeat(28, (k) => { const [x, z] = polar(2.14, (k * 360) / 28); return at(box(0.14, 1.4, 0.14, 0.05, plastic('#eceef4')), { x, z, y: 6.95 }); }), at(cyl(1.7, 0.1, plastic(c)), { y: 8 })];
  };
  return { parts: repeat(n, (k) => { const back = k >= front, m = back ? n - front : front, j = back ? k - front : k; return at(jar(colours(n, c1, c2)[k]), { x: (j - (m - 1) / 2) * 5.6, z: back ? -5.4 : 0, y: back ? 1.8 : 0, ry: 14 }); }).concat(n > 1 ? at(box((n - front) * 5.6 + 0.6, 1.8, 5.4, 0.3, plastic(lighten(c1, 0.85))), { y: 0.9, z: -5.4 }) : []), view: { az: 14, el: 20, dist: 6, w: 0.86 } };
};
const acrylicTubes = ({ c1, c2, label, count = 5 }) => {
  const n = Math.min(7, Math.max(2, count)), H = 11;
  const tubeOf = (c) => {
    const skin = printed(1400, 1300, (w, h) => rect(0, 0, w, h, '#fbfbfd') + rect(0, 0, w, 460, c) + rect(0, 460, w, 22, darken(c, 0.3)) + [w * 0.25, w * 0.75].map((x) => `<g transform="translate(${x} 800)">${text(label || 'ACRYLIC', 0, 0, 104, { face: 'black', fill: readable(darken(c, 0.12), '#ffffff', 3.5), anchor: 'middle', max: 400 })}${text('Artist colour', 0, 76, 52, { face: 'semi', fill: '#5b5d78', anchor: 'middle', max: 330 })}</g>`).join('') + rect(0, h - 90, w, 90, c), '#ffffff', { rough: 0.25 });
    const body = patch((u, v) => { const g = (u - 0.25) * 2 * Math.PI, e = v ** 0.55, rx = 1.95 + (1 - v) * 0.25, rz = 0.09 + 1.8 * e * (1 - (1 - v) * 0.1); return [rx * Math.sin(g), 1.9 + (1 - v) * H, rz * Math.cos(g)]; }, 48, 14, skin);
    return [body, at(box(4.5, 0.9, 0.24, 0.06, steel('#dfe3ea')), { y: 2.1 + H }), at(lathe([[1.95, 0], [0.9, -0.6], [0.9, -0.9]], plastic('#f1f2f6')), { y: 1.92 }), at(cyl(1.25, 1.5, plastic(c), { r2: 1.35, bevel: 0.2 }), { y: 0.75 })];
  };
  return { parts: repeat(n, (k) => at(tubeOf(colours(n + 4, c1, c2).filter((c) => c !== '#22252f')[k]), { x: (k - (n - 1) / 2) * 4.3, z: (k % 2) * -2, ry: 8 })), view: { az: 13, el: 12, dist: 6, w: 0.86 } };
};
const brushSet = ({ c1, c2, count = 6 }) => {
  const n = Math.min(9, Math.max(2, count));
  const holder = [cup(2.6, 7.4, plastic(c2, { rough: 0.35 }), { r2: 3.1 }), at(lathe([[2.98, 0], [3.03, 0.8]], plastic(c1)), { y: 5.4 })];
  return { parts: [holder, repeat(n, (k, t) => { const a = (t - 0.5) * 2, d = [a * 0.42, 1, k % 2 ? -0.13 : 0.1]; return aim(brush(k % 3 === 2 ? c2 : c1, 17 + (k % 3) * 1.2, { r: 0.34 + (k % 3) * 0.12, flat: k % 2 === 0, hair: k % 2 ? '#5d3416' : '#c98d4f' }), [-a * 0.7, 0.6, k % 2 ? -0.6 : 0.6], [-a * 0.7 + d[0], 0.6 + d[1], (k % 2 ? -0.6 : 0.6) + d[2]]); })], view: { az: 15, el: 14, dist: 6, w: 0.8, h: 0.84 } };
};
const canvas = ({ c1, c2, label }) => {
  const oak = wood('#c98f56'), frame = (w, h, m) => box(w, h, 1.4, 0.12, paper('#f6f3ec'), m ? { front: m } : {});
  const paint = printed(1100, 1300, (w, h) => landscape(w, h, c1, c2), '#fff', { rough: 0.75 }), leg = (a, b) => rod(a, b, 0.55, oak, { square: true, seg: 16 });
  return {
    parts: [leg([-8.6, 0, 5], [-0.9, 31, -3.4]), leg([8.6, 0, 5], [0.9, 31, -3.4]), leg([0, 0, -13], [0, 29, -4]), at(box(17, 1.1, 2.6, 0.2, oak), { y: 7, z: 3.9 }), at(box(13, 1, 0.9, 0.2, oak), { y: 14.8, z: 0.4 }), at(box(3, 1.4, 1.8, 0.2, oak), { y: 27.9, z: -0.8 }),
      at(frame(17.5, 20.4, paint), { y: 17.4, z: 2.4, rx: -14 }), at(frame(12, 14, label ? badgeOn(12, 14, label, '#fbfaf6', readable(c1, '#ffffff', 4)) : null), { x: 14.6, y: 7, z: 3.4, rx: -10, ry: -10 })],
    view: { az: 20, el: 10, dist: 6, w: 0.86, h: 0.85 },
  };
};
const craftPaper = ({ c1, c2, label }) => {
  const inks = [c1, c2, '#3fae5a', '#1f9bd8', '#8b44c9', '#ff8c1a', '#e85aa0', '#17a2a2', '#fff1a8'];
  return {
    parts: [inks.map((c, k) => at(at(box(15, 21, 0.14, 0.03, paper(c)), { x: 5.4, y: 8.5 }), { rz: 44 - k * 10.4, z: -k * 0.24 })), at(cyl(0.5, 0.5, steel('#e3c063')), { rx: 90, x: -0.4, y: -0.5, z: 0.3 }),
      at(at(sheet(9.6, 3.4, badgeOn(9.6, 3.4, label || 'Craft Paper', '#ffffff', darken(c1, 0.25))), { x: 5.4, y: 11.4 }), { rz: 44, z: 0.1 })],
    view: { az: 6, el: 8, dist: 7, w: 0.86, h: 0.84 },
  };
};
const artKit = ({ c1, c2, label }) => {
  const [w, d] = [27, 18], shell = plastic(c1, { rough: 0.35 }), bed = matte('#2c2f3d', { rough: 0.8 }), inks = colours(12, '#e5281f', '#ffd400');
  return {
    parts: [at(extrude(rrect(w, d, 1.2), 2.4, shell, { bevel: 0.3 }), { rx: -90, y: 1.2 }), at(plate(w - 1, d - 1, 0.8, 0.12, bed), { rx: -90, y: 2.42 }),
      repeat(11, (k) => at(pencil(inks[k], 11.4, { r: 0.42, band: false }), { rx: -90, x: -12 + k * 1.02, y: 2.9, z: 8 })),
      repeat(10, (k) => at(cyl(1, 0.4, matte(inks[k % 12], { rough: 0.5 }), { bevel: 0.1 }), { x: 1 + (k % 5) * 2.6, y: 2.66, z: k < 5 ? 0.2 : 2.9 })),
      at(brush(c2, 9.5, { r: 0.4 }), { rz: 90, x: 12.4, y: 2.95, z: 5.4 }), at(brush(c1, 9.5, { r: 0.4, flat: true }), { rz: 90, x: 12.4, y: 2.95, z: 7.2 }), repeat(8, (k) => at(cyl(0.42, 4.6, matte(inks[(k + 3) % 12]), { bevel: 0.12 }), { rx: 90, x: 1 + k * 1.45, y: 2.9, z: -5.4 })),
      at(box(11, 1, 4.4, 0.2, matte('#ffffff'), { top: printed(700, 280, (a, b) => rect(0, 0, a, b, '#fff') + times(6, (k) => circle(70 + k * 112, b / 2, 44, inks[k + 4])), '#fff') }), { x: -6.8, y: 2.7, z: -5.6 }),
      at(extrude(rrect(w, d, 1.2), 1.2, shell, { bevel: 0.3, front: print(pack(1400, 933, c1, c2, label || 'Art Kit', { icon: `<g transform="translate(700 590)">${oval(0, 0, 190, 140, '#f3d9a8')}${times(6, (k) => circle(Math.cos(k * 0.85 + 2.6) * 130, Math.sin(k * 0.85 + 2.6) * 86, 30, RAINBOW[k]))}${circle(60, 60, 28, darken(c1, 0.2))}</g>` }), c1) }), { y: d / 2 + 1.9, z: -d / 2 - 2.6, rx: -15 }),
      at(box(3.6, 0.6, 0.7, 0.2, plastic(darken(c1, 0.3))), { y: 1.4, z: d / 2 + 0.2 })],
    view: { az: 20, el: 32, dist: 6, w: 0.86, h: 0.84 },
  };
};
const chartPaper = ({ c1, c2 }) => {
  const inks = [c1, c2, '#ff7a9a', '#7bd88f', '#ffffff', '#b79cf0'], roll = (c) => {
    const spiral = (z) => tube(Array.from({ length: 70 }, (_, k) => { const g = k * 0.27, r = 0.55 + (k / 69) * 0.95; return [r * Math.cos(g), r * Math.sin(g), z]; }), 0.045, paper(darken(c, 0.18)), { seg: 6 });
    return [lathe([[1.62, 15], [1.62, -15]], paper(c), { seg: 48 }), lathe([[1.45, 15], [1.45, -15]], paper(darken(c, 0.12)), { seg: 48 }), at(lathe([[1.62, 0], [1.4, 0]], paper(lighten(c, 0.3)), { seg: 48 }), { y: 15 }), at(spiral(0), { rx: -90, y: 14.6 }), at(lathe([[1.66, 0.5], [1.66, -0.5]], plastic('#ffffff')), { y: 0 }), at(lathe([[0.62, 15], [0.62, 10]], paper(darken(c, 0.25)), { seg: 32 }), {})];
  };
  return { parts: inks.map((c, k) => { const row = k < 3 ? 0 : k < 5 ? 1 : 2, x = [[-3.3, 0, 3.3], [-1.65, 1.65], [0]][row][k - [0, 3, 5][row]]; return at(roll(c), { rx: 90, x, y: 1.65 + row * 2.86, z: k % 2 ? 0.8 : 0 }); }), view: { az: 38, el: 22, dist: 5, w: 0.84 } };
};
const glue = ({ c1, c2, label }) => {
  const wrap = printed(1500, 1560, (w, h) => rect(0, 0, w, h, '#fcfcfd') + rect(0, 480, w, 740, c1) + rect(0, 480, w, 40, c2) + rect(0, 1180, w, 40, c2) + fitLabel(label || 'GLUE', w / 2, 850, 460, 360, onColor(c1)), '#fcfcfd', { rough: 0.35 });
  const bottle = [lathe(fillet([[0, 12.4], [1.4, 12.4], [1.5, 11.6], [3.1, 10.2, 1.2], [3.1, 0, 0.6], [0, 0]], false, 6), wrap, { flat: 0.72 }), at(cyl(1.45, 1.6, plastic(c2)), { y: 12.7 }), at(lathe(fillet([[1.2, 0], [0.42, 3], [0.3, 3.3, 0.2], [0, 3.3]], false, 4), plastic(c2)), { y: 13.4 }), repeat(18, (k) => { const [x, z] = polar(1.45, k * 20); return at(box(0.14, 1.2, 0.14, 0.05, plastic(darken(c2, 0.12))), { x, z, y: 12.7 }); })];
  const stick = [at(cyl(1.5, 6.6, printed(1200, 1220, (w, h) => rect(0, 0, w, h, c1) + rect(0, 880, w, 70, c2) + fitLabel('STICK', w / 2, 580, 380, 260, onColor(c1)), c1, { rough: 0.3 }), { bevel: 0.15 }), { y: 4.2 }), at(cyl(1.62, 1, plastic(c2)), { y: 0.5 }), at(cyl(1.25, 0.8, plastic('#ffffff')), { y: 7.8 }), at(cyl(1.1, 1.5, matte('#f3f1ea', { rough: 0.5 }), { bevel: 0.25 }), { y: 8.6 }), at(cyl(1.6, 3.4, plastic(c2), { bevel: 0.3 }), { rz: 90, x: 3.6, y: 1.6, z: 3.4, ry: 30 })];
  return { parts: [at(bottle, { x: -2.6, ry: 14 }), at(stick, { x: 3.4, z: 1.8, ry: 14 })], view: { az: 12, el: 14, dist: 6, w: 0.8, h: 0.84 } };
};
const scissors = ({ c1, c2 }) => {
  const blade = fillet([[-0.75, -1.2], [0.75, -1.2], [0.85, 1], [0.16, 11.6, 0.15], [-0.1, 11.8, 0.1], [-0.8, 1.4]], true), grip = plastic(c1, { rough: 0.35 });
  const loop = (rx, ry) => tube(Array.from({ length: 40 }, (_, k) => [rx * Math.cos((k * Math.PI) / 20) * (1 + 0.12 * Math.sin((k * Math.PI) / 20)), ry * Math.sin((k * Math.PI) / 20), 0]), 0.62, grip, { closed: true, seg: 16 });
  const half = (s, big) => at([at(extrude(blade, 0.22, steel('#e4e8ef', { rough: 0.16 }), { bevel: 0.08, seg: 2 }), { s: [s, 1, 1] }), tube([[0, -0.6, 0], [s * 0.7, -2.4, 0], [s * 1.7, -4, 0]], (t) => 0.95 - t * 0.2, grip, { ry: 0.62 }), at(loop(big ? 2 : 1.75, big ? 3.1 : 2.35), { x: s * (big ? 2.6 : 2.3), y: big ? -6.4 : -5.7, rz: s * 16 }), at(loop(big ? 1.6 : 1.4, big ? 2.7 : 2), { x: s * (big ? 2.6 : 2.3), y: big ? -6.4 : -5.7, rz: s * 16, s: [0.98, 0.98, 0.7] }).map((q) => ({ ...q, m: rubber(c2) }))], { rz: s * 9, z: s * 0.14 });
  return { parts: at([half(1, true), half(-1, false), at(cyl(0.5, 0.75, steel('#aab1bd')), { rx: 90 })], { rx: -90, ry: 32 }), view: { az: 0, el: 62, dist: 7, w: 0.82, h: 0.84 } };
};

export default {
  sketchbook, 'sketch-pens': sketchPens, 'colour-pencils': colourPencils, watercolour, 'poster-paint': posterPaint, 'acrylic-tubes': acrylicTubes, 'brush-set': brushSet, canvas, 'craft-paper': craftPaper, 'art-kit': artKit, 'chart-paper': chartPaper, glue, scissors,
};
