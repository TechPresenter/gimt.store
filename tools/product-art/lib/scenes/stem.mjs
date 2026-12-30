import { at, box, cyl, extrude, fillet, lathe, ngon, polar, repeat, rod, rrect, sphere, spline, tube } from '../geom.mjs';
import { circle, lin, line, path, rect, star, times } from '../svg.mjs';
import { darken, lighten, mix, onColor } from '../color.mjs';
import { motif } from '../motifs.mjs';
import { text } from '../text.mjs';
import { RAINBOW, aim, badgeOn, cable, colours, fitLabel, glass, glow, matte, pack, plastic, plate, print, printed, rubber, says, steel, wood } from '../props.mjs';

const wheel = (r, w, hub) => [at(cyl(r, w, rubber('#23252e'), { bevel: r * 0.14 }), { rx: 90 }), repeat(20, (k) => { const [x, y] = polar(r * 0.985, k * 18); return at(box(r * 0.13, r * 0.16, w * 0.96, 0.05, rubber('#1a1c24')), { x, y, rz: k * 18 }); }),
  [1, -1].map((s) => [at(cyl(r * 0.6, 0.3, plastic(hub), { bevel: 0.1 }), { rx: 90, z: (s * w) / 2 }), at(cyl(r * 0.2, 0.4, steel('#8d94a3'), { bevel: 0.08 }), { rx: 90, z: (s * w) / 2 + s * 0.1 }), repeat(5, (k) => { const [x, y] = polar(r * 0.4, k * 72 + 18); return at(cyl(r * 0.11, 0.34, matte(darken(hub, 0.45))), { rx: 90, x, y, z: (s * w) / 2 + s * 0.02 }); })])];
/** Robot face: dark visor with two glowing eyes. */
const visor = (w, h, eye) => [at(extrude(rrect(w, h, h * 0.42, 10), 0.5, matte('#141826', { rough: 0.12 }), { bevel: 0.2 }), {}), [-1, 1].map((s) => [at(cyl(h * 0.24, 0.12, glow(eye, 0.75)), { rx: 90, x: s * w * 0.24, z: 0.26 }), at(cyl(h * 0.08, 0.1, glow('#ffffff', 0.9)), { rx: 90, x: s * w * 0.24 - h * 0.07, y: h * 0.08, z: 0.32 })])];

const robotCar = ({ c1, c2 }) => {
  const white = plastic('#eceff5'), body = plastic(c1);
  return {
    parts: [at(box(17, 3.2, 9.4, 0.7, body), { y: 4.6 }), at(box(17.4, 0.6, 9.8, 0.25, matte('#2b2f3c')), { y: 3 }), at(plate(6.6, 1.7, 0.4, 0.25, matte('#2b2f3c')), { x: -2, y: 4.6, z: 4.7 }), repeat(3, (k) => at(cyl(0.34, 0.2, glow([RAINBOW[0], RAINBOW[2], RAINBOW[3]][k], 0.5)), { rx: 90, x: -3.8 + k * 1.5, y: 4.6, z: 4.9 })),
      [-1, 1].map((s) => [-5.6, 5.6].map((x) => at(wheel(3.3, 2.6, c1), { x, y: 3.3, z: s * 6.2 }))), at(box(12, 0.5, 7.6, 0.2, plastic('#0f766e')), { y: 6.6 }), repeat(5, (k) => at(box(0.7, 0.6, 1.6, 0.08, matte('#1b1d26')), { x: -4.6 + k * 1.1, y: 7.1, z: 2.5 })), cable([[4.6, 6.8, 2.6], [5.8, 9, 2.6], [4, 11.4, 1.4]], 0.18, '#e5383b'), cable([[5.2, 6.8, 1.8], [6.6, 9.4, 1.6], [4, 12, 0.6]], 0.18, '#1f9bd8'),
      at(cyl(1.6, 2.4, steel('#8d94a3')), { y: 7.9 }), at([at(extrude(rrect(11.4, 7.6, 3, 10), 7.6, white, { bevel: 1.7, seg: 7 }), {}), at(visor(8.4, 4.4, mix(c1 === '#38bdf8' ? c2 : '#38bdf8', '#ffffff', 0.15)), { z: 3.8 }), [-1, 1].map((s) => at(cyl(1.7, 1.2, body, { bevel: 0.3 }), { rz: 90, x: s * 6.1 })), rod([0, 3.6, 0], [0, 6, 0], 0.22, steel()), at(sphere(0.75, plastic(c1)), { y: 6.4 })], { y: 12.6, ry: 10 }),
      at([box(2.2, 2.6, 1, 0.25, matte('#2b2f3c')), [-0.55, 0.55].map((z) => at(cyl(0.45, 0.5, steel()), { rx: 90, x: z, z: 0.6 }))], { x: 9, y: 5.2, z: 0, ry: 90 })],
    view: { az: 32, el: 17, dist: 5.5, w: 0.84, h: 0.84 },
  };
};
const robotArm = ({ c1, c2 }) => {
  const m = plastic(c1), dark = plastic(c2, { rough: 0.4 }), link = (a, b, r) => { const d = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...d); return at(extrude(rrect(l + r * 1.7, r * 1.7, r * 0.84, 10), 2.2, m, { bevel: 0.4, holes: l > 6 ? [rrect(l * 0.5, r * 0.55, r * 0.27, 6)] : [] }), { rz: (Math.atan2(d[1], d[0]) * 180) / Math.PI, x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 }); };
  const a = [0, 8.4], b = [-5, 19], c = [6.4, 23.4], d = [10.4, 18.4], joint = ([x, y], r) => [at(cyl(r, 3.6, dark, { bevel: 0.3 }), { rx: 90, x, y }), at(cyl(r * 0.55, 3.9, steel(), { bevel: 0.15 }), { rx: 90, x, y })];
  const claw = (s) => at(extrude(fillet([[0, 0], [s * 1.5, -0.5, 0.4], [s * 2.3, -2.6, 0.5], [s * 1.2, -5, 0.2], [s * 0.5, -4.8, 0.1], [s * 1.2, -2.7, 0.4], [s * 0.4, -1.2, 0.3], [0, -1.2]], true), 1.1, steel('#c3c9d4'), { bevel: 0.2 }), {});
  return {
    parts: [at(extrude(rrect(15, 13, 2), 1.2, dark, { bevel: 0.35 }), { rx: -90, y: 0.6 }), repeat(4, (k) => at(cyl(0.45, 0.3, steel()), { x: (k % 2 ? 1 : -1) * 6, z: (k < 2 ? 1 : -1) * 5, y: 1.3 })), at(cyl(4.6, 2.2, m, { bevel: 0.5 }), { y: 2.3 }), at(cyl(3.8, 0.8, steel('#8d94a3')), { y: 3.7 }), at(box(4.4, 6, 5, 0.8, m), { y: 6.4 }), link(a, b, 1.6), link(b, c, 1.35), link(c, d, 1.1), joint(a, 1.9), joint(b, 1.6), joint(c, 1.35),
      at([at(box(3.4, 1.6, 2.4, 0.35, dark), { y: -0.4 }), claw(1), claw(-1)], { x: d[0] + 0.5, y: d[1] - 0.8, rz: 14 }), cable([[1.8, 6, 2], [-3, 11, 2.4], [-6.6, 18, 2], [-2, 22, 2]], 0.24, '#22252f'), at(box(2.7, 2.7, 2.7, 0.3, plastic(RAINBOW[4])), { x: 11.6, y: 1.4, z: 1 })],
    view: { az: 24, el: 15, dist: 6, w: 0.82, h: 0.86 },
  };
};
const robotToy = ({ c1, c2 }) => {
  const m = plastic(c1), t = plastic(c2), grey = steel('#b9c0cc'), white = plastic('#eceff5');
  return {
    parts: [at(extrude(rrect(11, 10.4, 2.4, 8), 7, m, { bevel: 1.2, seg: 6 }), { y: 12.4 }), at(plate(7, 5.4, 1, 0.5, printed(700, 540, (a, b) => rect(0, 0, a, b, '#f5f7fc') + circle(150, 150, 62, RAINBOW[0]) + circle(320, 150, 62, RAINBOW[2]) + circle(490, 150, 62, RAINBOW[3]) + rect(90, 300, 520, 60, '#dfe4ef', { rx: 30 }) + rect(90, 300, 330, 60, c2, { rx: 30 }) + rect(90, 410, 520, 40, '#cfd6e4', { rx: 20 }), '#f5f7fc'), white), { y: 12.6, z: 3.5 }), at(cyl(1.6, 1.4, grey), { y: 18.1 }),
      at([at(extrude(rrect(13, 9, 3, 10), 8, white, { bevel: 1.8, seg: 7 }), {}), at(visor(9.8, 5, mix('#38e0ff', '#ffffff', 0.1)), { z: 4 }), at(extrude(rrect(2.6, 0.8, 0.4), 0.2, glow('#38e0ff', 0.6)), { y: -1.6, z: 4.35 }), [-1, 1].map((s) => at(cyl(1.9, 1.2, t, { bevel: 0.35 }), { rz: 90, x: s * 6.9 })), rod([0, 4.2, 0], [0, 6.8, 0], 0.25, grey), at(sphere(0.95, t), { y: 7.3 })], { y: 23 }),
      [-1, 1].map((s) => [at(sphere(1.7, grey), { x: s * 6.5, y: 15.4 }), rod([s * 7, 15.2, 0], [s * 9, 11, 1.2], 1.05, m), at(sphere(1.2, grey), { x: s * 9, y: 10.8, z: 1.2 }), rod([s * 9, 10.6, 1.2], s > 0 ? [10.6, 15.4, 3.4] : [-9.4, 7, 3.6], 1, white), at(lathe(fillet([[0, 1.1], [1.5, 1.1, 0.4], [1.5, -0.9, 0.3], [0, -0.9]], false, 4), t), s > 0 ? { x: 11, y: 16.4, z: 3.8, rx: 12 } : { x: -9.4, y: 6.4, z: 4, rx: 60 }),
        rod([s * 2.9, 7.6, 0], [s * 2.9, 3, 0], 1.5, grey), at(extrude(rrect(4.8, 3.2, 1.1), 6.6, t, { bevel: 0.7 }), { x: s * 3, y: 1.6, z: 0.8 })])],
    view: { az: 22, el: 11, dist: 6, h: 0.87 },
  };
};

const flask = (r, h, liquid, neck = r * 0.32) => {
  const wall = fillet([[neck * 1.25, h], [neck, h - 0.2, 0.1], [neck, h * 0.62, 0.8], [r, 0.4, 0.5], [r * 0.9, 0, 0.3], [0, 0]], false, 6), top = h * 0.36, rt = neck + ((r - neck) * (h * 0.62 - top)) / (h * 0.62 - 0.4);
  return [lathe(fillet([[0, top], [rt * 0.97, top], [r * 0.95, 0.55, 0.4], [0, 0.2]], false, 4), { ...plastic(liquid), glow: 0.12 }), lathe(wall, glass('#cfe6f5', 0.2)), at(lathe([[neck * 1.25, 0.15], [neck * 1.25, -0.15]], glass('#e8f5ff', 0.5)), { y: h })];
};
const testTube = (liquid, h = 9, r = 0.85, fill = 0.55) => [lathe(fillet([[0, h * fill], [r * 0.88, h * fill], [r * 0.88, 0.9, 0], [r * 0.6, 0.3], [0, 0.1]], false), { ...plastic(liquid), glow: 0.12 }), lathe([[r * 1.15, h], [r, h - 0.1], [r, r], [r * 0.87, r * 0.5], [r * 0.5, r * 0.13], [0, 0]], glass('#d4eaf7', 0.2), { crease: 60 })];
const scienceKit = ({ c1, c2, label }) => {
  const oak = wood('#dba766');
  return {
    parts: [at(box(21, 17, 8, 0.3, matte(c1), { front: print(pack(1260, 1020, c1, c2, label || 'Science Kit', { icon: `<g transform="translate(630 480) scale(.82)">${motif('flask', { a: c2, b: '#ffd24a', l: '#ffffff', d: '#222222' }, -190, 0, 380)}${motif('atom', { a: '#ffd24a', b: '#ff8aa0', l: '#ffffff', d: '#222222' }, 220, -10, 330)}</g>` }), c1) }), { y: 8.5, z: -4 }), at(flask(3.6, 9, c2), { x: -8.6, z: 5 }), at(flask(2.7, 6.6, RAINBOW[7]), { x: -2.4, z: 6.6 }),
      at([at(box(9.4, 0.7, 3.2, 0.2, oak), { y: 0.35 }), at(box(9.4, 0.6, 3.2, 0.2, oak), { y: 4.6 }), [-4.4, 4.4].map((x) => at(box(0.6, 4.6, 3, 0.2, oak), { x, y: 2.5 })), [RAINBOW[4], RAINBOW[2], RAINBOW[0]].map((c, k) => at(testTube(c), { x: -2.6 + k * 2.6, y: 0.6 }))], { x: 6.6, z: 5.2 })],
    view: { az: 20, el: 16, dist: 6, w: 0.87 },
  };
};
const microscope = ({ c1, c2 }) => {
  const m = plastic(c1, { rough: 0.3 }), w = plastic(c2), blk = plastic('#22252f'), s = steel();
  return {
    parts: at([at(extrude(rrect(12, 17, 3), 2.2, w, { bevel: 0.6 }), { rx: -90, y: 1.1 }), at(extrude(rrect(8, 6, 1.6), 1.6, m, { bevel: 0.5 }), { rx: -90, y: 2.6, z: -5 }), tube(spline([[0, 2.6, -6], [0, 8, -7.4], [0, 15, -7], [0, 20.4, -3.2]], 10), 1.7, m, { ry: 1.35, up: [1, 0, 0] }), at(box(10, 0.9, 9, 0.35, blk), { y: 9.6, z: 0.4 }), at(cyl(1.4, 1, s), { y: 9.8, z: 1 }), at(box(5, 0.16, 1.8, 0.05, glass('#bfe3ff', 0.6)), { y: 10.2, z: 1 }), [-1, 1].map((q) => at(box(0.7, 0.25, 4, 0.1, s), { x: q * 3, y: 10.2, z: 0, ry: q * 12 })), at(cyl(1.8, 3, blk), { y: 7.6, z: 1 }), at(cyl(1.7, 1.4, s), { y: 3, z: 1 }), at(cyl(1.3, 0.3, glow('#ffeeb0', 0.8)), { y: 3.8, z: 1 }),
      at([cyl(1.9, 9, w, { bevel: 0.3 }), at(cyl(2.15, 1.2, m), { y: 4.4 }), at(cyl(1.55, 4.4, blk, { bevel: 0.2 }), { y: 6.6 }), at(cyl(1.75, 0.8, blk), { y: 9 }), at(cyl(2.5, 1.5, m, { bevel: 0.35 }), { y: -4.8 }), [[0, 0, 3.4], [-1.5, 28, 2.8], [1.5, -28, 2.6]].map(([x, r, l]) => at([at(cyl(0.72, l, s, { bevel: 0.1 }), { y: -l / 2 }), at(cyl(0.76, 0.35, plastic(RAINBOW[2])), { y: -l * 0.6 })], { x, y: -5.4, rz: r, z: Math.abs(x) * -0.4 }))], { y: 18.8, z: 1, rx: 0 }), at(box(3, 3.6, 5, 0.8, m), { y: 19.6, z: -1.9 }),
      [-1, 1].map((q) => [at(cyl(1.75, 1.4, blk, { bevel: 0.25 }), { rz: 90, x: q * 2.5, y: 9.4, z: -7.3 }), at(cyl(1, 2.2, s, { bevel: 0.2 }), { rz: 90, x: q * 2.9, y: 9.4, z: -7.3 })])], { ry: -58 }),
    view: { az: 6, el: 13, dist: 6, h: 0.86 },
  };
};
const telescope = ({ c1, c2 }) => {
  const m = plastic(c1, { rough: 0.25 }), t = plastic(c2), blk = plastic('#20232c'), s = steel(), top = [0, 19, 0];
  const scope = at([at(cyl(2.5, 20, m, { bevel: 0.15 }), {}), at(cyl(3, 4.6, m, { bevel: 0.25 }), { y: 11 }), at(lathe([[2.75, 0], [2.75, 0.5]], t), { y: 8.4 }), at(cyl(2.6, 0.1, plastic('#29406e', { rough: 0.03, gloss: 2.5 })), { y: 13.36 }), at(cyl(2.62, 1, t), { y: -8.4 }), at(cyl(1.5, 3.2, blk), { y: -11.4 }), at(cyl(1.15, 2.4, s), { y: -13.8 }), at(cyl(1.4, 1.6, blk), { y: -15.4 }), at(cyl(0.75, 6, blk), { x: 0, z: -3.6, y: -4 }), [-1.6, 1.6].map((y) => at(box(0.5, 0.5, 1.6, 0.15, s), { z: -2.9, y: y - 4 }))], { rx: 0 });
  return {
    parts: [aim(scope, top, [0.86, 19.52, 0.18]), at(cyl(1.4, 2.6, s), { y: 15.4 }), at(box(2.6, 2.2, 2.6, 0.5, blk), { y: 14 }), [90, 215, 325].map((g) => { const [x, z] = polar(8.6, g); return [rod([x * 0.12, 13.6, z * 0.12], [x * 0.62, 6, z * 0.62], 0.62, blk, { square: true }), rod([x * 0.6, 6.4, z * 0.6], [x, -5, z], 0.44, s), at(sphere(0.62, rubber('#20232c')), { x, y: -5, z })]; }), at(cyl(2.7, 0.35, blk), { y: 5.4 }), rod([-1.2, 16, 1.6], [-4.6, 13.6, 4.4], 0.2, s), at(cyl(0.45, 1.4, blk), { x: -4.6, y: 13.6, z: 4.4 })],
    view: { az: 12, el: 9, dist: 6, w: 0.86, h: 0.84 },
  };
};

const codingBoard = ({ c1, c2, label }) => {
  const [w, d] = [18, 12.6], gold = '#e9c15a', chip = matte('#1c1f29', { rough: 0.4 });
  const pcb = printed(1440, 1008, (a, b) => rect(0, 0, a, b, lin([lighten(c1, 0.08), darken(c1, 0.12)], 30)) + times(16, (k) => line(`M${120 + k * 70} 130V${250 + (k % 5) * 40}L${200 + k * 62} ${360 + (k % 5) * 40}V${880 - (k % 4) * 46}`, lighten(c1, 0.22), 7))
    + [[50, 50], [a - 50, 50], [50, b - 50], [a - 50, b - 50]].map(([x, y]) => circle(x, y, 32, gold) + circle(x, y, 18, '#ffffff')).join('') + times(18, (k) => circle(340 + k * 54, 66, 15, gold) + circle(340 + k * 54, b - 66, 15, gold)) + fitLabel(label || 'CODE BOARD', 1060, 800, 560, 90, '#ffffff') + rect(150, 590, 220, 60, 'none', { stroke: '#ffffff', strokeWidth: 5 }), c1, { rough: 0.35 });
  const pins = (z) => [at(box(12.6, 1, 0.8, 0.08, chip), { x: 1.8, y: 0.75, z }), repeat(18, (k) => at(box(0.34, 0.06, 0.34, 0.01, matte('#050609')), { x: -4.1 + k * 0.69, y: 1.27, z }))];
  return {
    parts: [at(extrude(rrect(w, d, 0.8), 0.32, matte(c1), { front: pcb }), { rx: -90, y: 0.16 }), pins(-5.35), pins(5.35), at([box(6.6, 0.6, 2.6, 0.08, chip, { top: badgeOn(6.6, 2.6, 'MCU 32', '#1c1f29', '#aeb6c8') }), repeat(12, (k) => [-1, 1].map((s) => at(box(0.2, 0.35, 0.6, 0.04, steel()), { x: -2.9 + k * 0.53, y: -0.15, z: s * 1.55 })))], { x: 2.6, y: 0.68, z: 1 }), at(box(3.4, 1.6, 2.9, 0.15, steel()), { x: -8, y: 1.1, z: -2.6 }), at(box(0.1, 1.1, 2.3, 0.02, matte('#11131b')), { x: -9.7, y: 1.1, z: -2.6 }), at(box(3.6, 1.8, 2.2, 0.2, chip), { x: -7.6, y: 1.2, z: 3 }), at(cyl(0.55, 0.2, matte('#0c0d13')), { rz: 90, x: -9.4, y: 1.2, z: 3 }),
      [[-3.4, -2.6], [-1.9, -2.6]].map(([x, z]) => [at(cyl(0.6, 1.3, steel('#c9ced8')), { x, y: 0.95, z }), at(cyl(0.62, 0.3, matte('#23418a')), { x, y: 0.5, z })]), at([box(1.5, 0.5, 1.5, 0.1, steel()), at(cyl(0.45, 0.5, plastic(c2)), { y: 0.35 })], { x: 0.8, y: 0.55, z: -2.8 }), [RAINBOW[0], RAINBOW[3], c2].map((c, k) => at(box(0.7, 0.35, 0.45, 0.1, glow(c, 0.7)), { x: 3.6 + k * 1.2, y: 0.5, z: -2.8 })), repeat(5, (k) => at(box(0.8, 0.22, 0.4, 0.05, matte(k % 2 ? '#2b2f3c' : '#c9b48a')), { x: -4.8 + k * 1.1, y: 0.42, z: 3.4 })),
      cable([[8, 1.2, -5.35], [9.4, 3.6, -5], [11.6, 1.6, -1], [12, 0.4, 2.6]], 0.2, RAINBOW[0]), cable([[7.2, 1.2, -5.35], [9.4, 4.6, -4.4], [13, 2, 0], [13.4, 0.4, 3.4]], 0.2, c2), cable([[6.4, 1.2, -5.35], [9, 5.4, -4], [14, 2.4, 1], [14.8, 0.4, 4]], 0.2, RAINBOW[4])],
    view: { az: 24, el: 40, dist: 6, w: 0.88 },
  };
};
/** Printed carton standing behind the contents of a kit. */
const kitBox = (label, c1, c2, w, h, z) => at(box(w, h, 5, 0.3, matte(c1), { front: print(pack(1200, Math.round((1200 * h) / w), c1, c2, label), c1) }), { y: h / 2, z });
const circuitKit = ({ c1, c2, label }) => {
  const [w, d] = [17, 10.5], bread = printed(1360, 840, (a, b) => rect(0, 0, a, b, '#f6f6f2') + [[50, RAINBOW[0]], [150, '#2563eb'], [b - 150, RAINBOW[0]], [b - 50, '#2563eb']].map(([y, c]) => line(`M50 ${y}H${a - 50}`, c, 5)).join('') + times(25, (k) => [84, 116, b - 116, b - 84, 230, 272, 314, 356, 484, 526, 568, 610].map((y) => rect(74 + k * 50, y - 8, 15, 15, '#4a4d5a')).join('')) + rect(50, 404, a - 100, 32, '#dcdcd4'), '#f6f6f2', { rough: 0.6 });
  const led = (c) => [at(lathe([[0.62, 0], [0.62, 0.9], [0.5, 1.3], [0.28, 1.52], [0, 1.6]], { ...plastic(c, { rough: 0.1, gloss: 2 }), glow: 0.35 }, { crease: 60 }), { y: 1.3 }), at(cyl(0.72, 0.18, plastic(c)), { y: 1.3 }), [-0.25, 0.25].map((x) => rod([x, 0, 0], [x, 1.3, 0], 0.06, steel(), { seg: 6 }))];
  const cell = [at(cyl(1.35, 7, printed(800, 915, (a, b) => rect(0, 0, a, b, c2) + rect(0, 0, a, 270, '#e0b04a') + `<g transform="translate(${a / 2} 530) rotate(-90)">${text('1.5 V  +', 0, 42, 118, { face: 'black', fill: onColor(c2), anchor: 'middle', max: 440 })}</g>`, c2, { rough: 0.25 }), { bevel: 0.15 }), {}), at(cyl(0.5, 0.5, steel()), { y: 3.7 })];
  return {
    parts: [at(box(w, 1.5, d, 0.15, matte('#f6f6f2'), { top: bread }), { y: 0.75 }), [[RAINBOW[0], -5.4], [RAINBOW[3], -2.6], [RAINBOW[2], 0.2]].map(([c, x]) => at(led(c), { x, y: 1.4, z: -1.8 })), at([box(3, 0.9, 1.3, 0.1, matte('#1c1f29')), repeat(4, (k) => [-1, 1].map((s) => at(box(0.2, 0.6, 0.2, 0.03, steel()), { x: -1.1 + k * 0.72, y: -0.3, z: s * 0.75 })))], { x: 4.8, y: 2.1, z: 0 }), repeat(3, (k) => at([at(cyl(0.3, 1.5, matte('#e2c48f'), { bevel: 0.12 }), { rz: 90 }), [RAINBOW[0], RAINBOW[6], RAINBOW[1]].map((c, j) => at(cyl(0.315, 0.16, matte(c), { bevel: 0.02 }), { rz: 90, x: -0.4 + j * 0.36 })), rod([-1.7, 0, 0], [1.7, 0, 0], 0.05, steel(), { seg: 6 })], { x: -5 + k * 2.9, y: 1.9, z: 1.9 })),
      [[[-6.8, 1.5, -3.8], [-7.8, 4.6, -1], [-6, 1.5, 3.4], RAINBOW[0]], [[2, 1.5, -3.6], [3.4, 4.8, 0], [2.4, 1.5, 3.4], RAINBOW[4]], [[6.8, 1.5, -3.6], [7.8, 4.2, 0], [6.6, 1.5, 3.6], RAINBOW[2]]].map(([a, b, c, k]) => cable([a, b, c], 0.18, k)),
      at([box(9, 1.6, 7, 0.4, plastic('#22252f')), [-1.6, 1.6].map((z) => at(cell, { rz: -90, rx: -48, y: 0.9, z }))], { x: 4.6, y: 0.8, z: 10.6, ry: -5 }), cable([[0.4, 1.2, 9.6], [-1.6, 0.4, 8.6], [-1, 0.6, 6.6], [0.6, 1.6, 4.4]], 0.2, RAINBOW[0]), cable([[0.4, 1.2, 11.6], [-3, 0.3, 11.4], [-7, 0.3, 8], [-6.6, 1.6, 4.4]], 0.2, '#22252f'),
      at([at(cyl(1.7, 1.1, plastic(c1), { bevel: 0.2 }), { y: 0.55 }), at(cyl(0.8, 0.8, steel('#d9b765')), { y: 1.4 }), at(sphere(1.35, { ...glass('#fff2b8', 0.5), glow: 0.5 }), { y: 3 }), at(sphere(0.42, glow('#ffd84a', 1)), { y: 2.9 })], { x: 11.6, z: 3.4 }), at([box(4, 0.7, 2.4, 0.2, plastic(c1)), at(box(1, 0.8, 1.4, 0.2, plastic('#ffffff')), { y: 0.55, rz: 14 })], { x: -4.4, y: 0.35, z: 9.4, ry: 12 }), label ? kitBox(label, c1, c2, 21, 15, -9.5) : []],
    view: { az: 16, el: label ? 28 : 38, dist: 6, w: 0.88, h: 0.84 },
  };
};
const abacus = ({ c1, c2 }) => {
  const oak = wood('#d99f58'), [w, h] = [22, 20], beads = [c1, c2, RAINBOW[3], RAINBOW[4], RAINBOW[6]];
  return {
    parts: [[-1, 1].map((s) => [at(box(1.6, h + 1.6, 2.2, 0.5, oak), { x: (s * w) / 2, y: h / 2 }), at(box(2.4, 1.4, 9, 0.5, oak), { x: (s * w) / 2, y: -0.6 })]), at(box(w, 1.6, 2.2, 0.5, oak), { y: h }), at(box(w, 1.6, 2.2, 0.5, oak), { y: 1 }),
      beads.map((c, r) => { const y = 4.2 + r * 3.4, left = [7, 4, 6, 3, 8][r]; return [rod([-w / 2, y, 0], [w / 2, y, 0], 0.2, steel()), repeat(10, (k) => at(lathe(fillet([[0, 0.78], [0.9, 0.78, 0.3], [1.5, 0, 0.7], [0.9, -0.78, 0.3], [0, -0.78]], false, 6), plastic(c), { seg: 40 }), { rz: 90, x: k < left ? -w / 2 + 1.7 + k * 1.58 : w / 2 - 1.7 - (9 - k) * 1.58, y }))]; })],
    view: { az: 24, el: 12, dist: 6, w: 0.84 },
  };
};
const fractionTiles = ({ c1, c2 }) => {
  const W = 24, D = 4.6, inks = [c1, c2, RAINBOW[2], RAINBOW[3], RAINBOW[6]];
  const tile = (n, c) => { const w = W / n - 0.24, name = n === 1 ? '1' : `1/${n}`; return box(w, 1.2, D - 0.3, 0.25, plastic(c), { top: printed(Math.round(w * 60), 258, (a, b) => rect(0, 0, a, b, lighten(c, 0.06)) + text(name, a / 2, 182, 156, { face: 'black', fill: onColor(c), anchor: 'middle', max: a * 0.74 }), c) }); };
  return { parts: [at(box(W + 1.8, 1, D * 5 + 1.8, 0.4, wood()), { y: 0.5 }), inks.map((c, r) => repeat(r + 1, (k) => at(tile(r + 1, c), { x: ((k + 0.5) / (r + 1) - 0.5) * W, y: 1.5, z: (r - 2) * D })))], view: { az: 20, el: 48, dist: 6, w: 0.86, h: 0.82 } };
};
const countingCubes = ({ c1, c2 }) => {
  const S = 3.4, inks = colours(5, c1, c2);
  const cube = (c) => [box(S, S, S, 0.35, plastic(c)), at(cyl(0.95, 0.7, plastic(lighten(c, 0.1)), { bevel: 0.15 }), { y: S / 2 + 0.3 }), at(cyl(0.95, 0.1, matte(darken(c, 0.35))), { rx: 90, z: S / 2 + 0.01 }), at(cyl(0.95, 0.1, matte(darken(c, 0.35))), { rz: 90, x: S / 2 + 0.01 })];
  return { parts: [inks.map((c, k) => repeat(k + 1, (j) => at(cube(c), { x: (k - 2) * (S + 0.5), y: S / 2 + j * S }))), at(cube(c2), { x: -7.4, y: S / 2, z: 6, ry: 24 }), at(cube(c1), { x: -1.2, y: S / 2, z: 6.8, ry: -16 })], view: { az: 24, el: 18, dist: 6, w: 0.84, h: 0.82 } };
};
const solids = ({ c1, c2 }) => {
  const [a, b, c, d, e, f] = colours(6, c1, c2).map((v) => plastic(v)), prism = (n, r, h, m) => at(extrude(ngon(r, n, n % 2 ? 90 : 180 / n), h, m, { bevel: 0.14, crease: 20 }), { rx: -90, y: h / 2 });
  return { parts: [at(prism(6, 3.6, 9, c), { x: -7.6, z: -5 }), at(cyl(3.5, 10.5, a), { x: 1, y: 5.25, z: -5.4 }), at(lathe([[0, 8.6], [4, 0], [0, 0]], d), { x: 9.6, z: -3.6 }), at(box(6, 6, 6, 0.25, b), { x: -6.6, y: 3, z: 4.6, ry: 20 }), at(sphere(3.5, e), { x: 1.6, y: 3.5, z: 4.4 }), at(lathe([[0, 6.4], [4.2, 0], [0, 0]], f, { seg: 4, crease: 10 }), { x: 9.6, z: 6, ry: 30 })], view: { az: 18, el: 24, dist: 6, w: 0.86, h: 0.8 } };
};
const mathBlocks = (spec) => {
  if (says(spec, /fraction/i)) return fractionTiles(spec);
  if (says(spec, /counting|linking|interlock/i)) return countingCubes(spec);
  if (says(spec, /solid|3d shape/i)) return solids(spec);
  const { c1, c2 } = spec;
  const S = 5.4, face = (s, c) => printed(300, 300, () => rect(0, 0, 300, 300, lighten(c, 0.05)) + rect(26, 26, 248, 248, 'none', { stroke: '#ffffff', strokeWidth: 9, rx: 40, strokeOpacity: 0.7 }) + text(s, 150, 224, 210, { face: 'black', fill: onColor(c), anchor: 'middle', max: 180 }), c);
  const cube = (a, b, t, c) => box(S, S, S, 0.6, plastic(c), { front: face(a, c), right: face(b, c), top: face(t, c) });
  const list = [['1', '6', '+', c1, -5.8, 0, 0, 6], ['2', '7', '×', c2, 0, 0, 0.6, -4], ['3', '8', '÷', RAINBOW[3], 5.9, 0, 0, 5], ['+', '4', '5', RAINBOW[7], -2.9, 1, 0.2, -7], ['=', '9', '−', RAINBOW[2], 3, 1, 0.3, 8], ['5', '0', '%', RAINBOW[6], 0.1, 2, 0.2, -3]];
  return { parts: list.map(([a, b, t, c, x, row, z, r]) => at(cube(a, b, t, c), { x, y: S / 2 + row * S, z, ry: r })), view: { az: 24, el: 18, dist: 5.5, w: 0.8, h: 0.84 } };
};
const cubePuzzle = () => {
  const S = 3, inks = ['#e5383b', '#22a06b', '#f8fafc', '#ff8c1a', '#ffd43b', '#1f6fe0'], shell = plastic('#1d202b', { rough: 0.35 });
  const mixUp = (f, i, j) => inks[(f * 7 + i * 2 + j * 5 + i * j) % 6], sticker = (c) => extrude(rrect(2.45, 2.45, 0.5), 0.16, plastic(c, { rough: 0.25 }), { bevel: 0.06, seg: 2 });
  const layer = (y) => repeat(9, (k) => { const [i, j] = [(k % 3) - 1, Math.floor(k / 3) - 1]; return [at(box(S - 0.06, S - 0.06, S - 0.06, 0.32, shell), { x: i * S, y: y * S, z: j * S }), j === 1 ? at(sticker(mixUp(0, i + 1, y + 1)), { x: i * S, y: y * S, z: S * 1.5 }) : [], i === 1 ? at(sticker(mixUp(1, j + 1, y + 1)), { ry: 90, x: S * 1.5, y: y * S, z: j * S }) : [], i === -1 ? at(sticker(mixUp(3, j + 1, y + 1)), { ry: -90, x: -S * 1.5, y: y * S, z: j * S }) : [], j === -1 ? at(sticker(mixUp(4, i + 1, y + 1)), { ry: 180, x: i * S, y: y * S, z: -S * 1.5 }) : [], y === 1 ? at(sticker(mixUp(2, i + 1, j + 1)), { rx: -90, x: i * S, y: S * 1.5, z: j * S }) : []]; });
  return { parts: [layer(-1), layer(0), at(layer(1), { ry: 28 })], view: { az: 34, el: 26, dist: 5.5, w: 0.76, h: 0.8 } };
};
const jigsaw = ({ c1, c2, label }) => {
  const S = 7.4, knob = (a, b, out) => { const d = [b[0] - a[0], b[1] - a[1]], n = [d[1] / S, -d[0] / S], p = (t, o) => [a[0] + d[0] * t + n[0] * o * out, a[1] + d[1] * t + n[1] * o * out], c = p(0.5, 1.35), r = 1.12, base = Math.atan2(-n[1] * out, -n[0] * out); return [a, p(0.42, 0), p(0.43, 0.36), ...Array.from({ length: 15 }, (_, k) => { const g = base + (out > 0 ? 1 : -1) * (0.5 + (k / 14) * (2 * Math.PI - 1)); return [c[0] + r * Math.cos(g), c[1] + r * Math.sin(g)]; }), p(0.57, 0.36), p(0.58, 0)]; };
  const piece = (sides) => { const h = S / 2, q = [[-h, -h], [h, -h], [h, h], [-h, h]]; return q.flatMap((a, k) => (sides[k] ? knob(a, q[(k + 1) % 4], sides[k]) : [a])); };
  const list = [[c1, [0, 1, -1, 0], 0, 0], [c2, [0, 0, 1, -1], 1, 0], [RAINBOW[2], [1, -1, 0, 0], 0, 1], [RAINBOW[3], [-1, 0, 0, 1], 1, 1]];
  return { parts: list.map(([c, sides, i, j], k) => at(extrude(piece(sides), 1.3, plastic(c, { rough: 0.35 }), { bevel: 0.24, crease: 50 }), { rx: -90, x: (i - 0.5) * S + (k === 3 ? 2.2 : 0), z: (0.5 - j) * S - (k === 3 ? 2 : 0), y: k === 3 ? 1.9 : 0, ...(k === 3 ? { ry: -14, rx: -82 } : {}) })).concat(label ? [kitBox(label, c1, c2, 21, 16, -13)] : []), view: { az: 26, el: label ? 30 : 46, dist: 6, w: 0.84, h: 0.82 } };
};
const chess = ({ c1, c2 }) => {
  const sq = 3.2, B = sq * 8, dark = wood(c1), light = wood(c2), board = printed(1024, 1024, () => rect(0, 0, 1024, 1024, c2) + times(64, (k) => ((k % 8) + Math.floor(k / 8)) % 2 ? rect((k % 8) * 128, Math.floor(k / 8) * 128, 128, 128, c1) : ''), c2, { rough: 0.35 });
  const turned = (pts, m) => lathe(fillet(pts.map(([r, y, f]) => [r, y, f ?? 0.12]), false, 4), m, { seg: 40 });
  const foot = [[0, 0], [1.25, 0, 0.15], [1.25, 0.5, 0.2], [0.95, 0.8, 0.1], [0.62, 1.6, 0.5]];
  const pawn = (m) => [turned([...foot, [0.45, 2.7, 0.3], [0.8, 2.9], [0.8, 3.1], [0, 3.1]], m), at(sphere(0.78, m), { y: 3.75 })];
  const king = (m) => [turned([...foot, [0.5, 5, 0.6], [1, 5.3], [1, 5.6], [0.62, 5.8, 0.2], [0.95, 7.3, 0.15], [0.5, 7.7], [0, 7.8]], m), at(box(0.32, 1.3, 0.3, 0.08, m), { y: 8.4 }), at(box(0.95, 0.32, 0.3, 0.08, m), { y: 8.5 })];
  const queen = (m) => [turned([...foot, [0.48, 4.6, 0.6], [0.95, 4.9], [0.95, 5.2], [0.55, 5.4, 0.2], [1.02, 6.9, 0.1], [0.6, 6.7], [0, 7]], m), at(sphere(0.38, m), { y: 7.2 }), repeat(8, (k) => { const [x, z] = polar(0.92, k * 45); return at(sphere(0.18, m), { x, z, y: 6.95 }); })];
  const rook = (m) => [turned([...foot, [0.66, 3.4, 0.4], [1.02, 3.8], [1.02, 4.7], [0.62, 4.7], [0.62, 4.3], [0, 4.3]], m), repeat(6, (k) => { const [x, z] = polar(0.82, k * 60); return at(box(0.5, 0.5, 0.42, 0.06, m), { x, z, y: 4.85, ry: -k * 60 + 90 }); })];
  const bishop = (m) => [turned([...foot, [0.45, 3.8, 0.4], [0.85, 4], [0.85, 4.25], [0.45, 4.4, 0.2], [0.82, 5.2, 0.5], [0.12, 6.3, 0.3], [0, 6.35]], m), at(sphere(0.2, m), { y: 6.5 })];
  const spot = (i, j) => ({ x: (i - 3.5) * sq, z: (j - 3.5) * sq, y: 1.4, s: 1.12 }), W = plastic(lighten(c2, 0.35), { rough: 0.3 }), K = plastic(darken(c1, 0.35), { rough: 0.3 });
  return {
    parts: [at(box(B + 2.6, 1.3, B + 2.6, 0.3, dark), { y: 0.65 }), at(box(B, 0.12, B, 0.02, light, { top: board }), { y: 1.34 }), [[king, W, 4, 5], [queen, W, 2, 6], [rook, W, 0, 7], [bishop, W, 6, 6], [pawn, W, 3, 4], [pawn, W, 5, 4], [pawn, W, 1, 5], [king, K, 4, 0], [queen, K, 3, 1], [rook, K, 7, 1], [bishop, K, 1, 1], [pawn, K, 4, 3], [pawn, K, 6, 3], [pawn, K, 2, 2]].map(([f, m, i, j]) => at(f(m), spot(i, j)))],
    view: { az: 26, el: 32, dist: 6, w: 0.88 },
  };
};
const brainGame = ({ c1, c2, label }) => {
  const pips = (n) => printed(200, 200, () => rect(0, 0, 200, 200, '#ffffff') + { 1: [[100, 100]], 2: [[56, 56], [144, 144]], 3: [[50, 50], [100, 100], [150, 150]], 5: [[52, 52], [148, 52], [100, 100], [52, 148], [148, 148]], 6: [[56, 46], [144, 46], [56, 100], [144, 100], [56, 154], [144, 154]] }[n].map(([x, y]) => circle(x, y, 19, '#22252f')).join(''), '#ffffff');
  const die = (a, b, t) => box(3, 3, 3, 0.5, plastic('#f3f4f8'), { front: pips(a), right: pips(b), top: pips(t) });
  const brain = `<g transform="translate(550 560)">${circle(0, 0, 250, '#ffffff', { fillOpacity: 0.16 })}<g fill="#ff9db8" stroke="${darken('#ff9db8', 0.35)}" stroke-width="12"><path d="M-8 -160C-70 -200 -130 -160 -128 -112C-184 -100 -196 -30 -156 2C-190 50 -150 110 -98 104C-84 152 -30 160 -8 126Z"/><path d="M8 -160C70 -200 130 -160 128 -112C184 -100 196 -30 156 2C190 50 150 110 98 104C84 152 30 160 8 126Z"/></g>${line('M-128 -112q30 6 44 34M-156 2q40-14 70 8M-98 104q4-34 34-44M128 -112q-30 6-44 34M156 2q-40-14-70 8M98 104q-4-34-34-44M-60 -60q24 30 8 66M60 -60q-24 30-8 66', darken('#ff9db8', 0.35), 11)}${path(star(4, 46, 14, 220, -170), '#fff')}${path(star(4, 34, 11, -230, 130), '#fff')}</g>`;
  const pawnOf = (c) => [lathe(fillet([[0, 0], [1.3, 0, 0.2], [1.3, 0.6, 0.2], [0.5, 2.2, 0.6], [0.5, 2.6], [0, 2.6]], false, 5), plastic(c)), at(sphere(0.92, plastic(c)), { y: 3.2 })];
  return { parts: [at(box(19, 19, 6, 0.3, matte(c1), { front: print(pack(1100, 1100, c1, c2, label || 'Brain Game', { icon: brain }), c1) }), { y: 9.5, z: -4 }), at(die(5, 3, 6), { x: -6.6, y: 1.5, z: 5, ry: 18 }), at(die(2, 6, 1), { x: -2, y: 1.5, z: 6.6, ry: -22 }), [RAINBOW[0], c2, RAINBOW[3], RAINBOW[4]].map((c, k) => at(pawnOf(c), { x: 3 + k * 2.9, z: 4.8 + (k % 2) * 2.2 }))], view: { az: 20, el: 16, dist: 6, w: 0.84, h: 0.84 } };
};
const montessoriBoard = ({ c1, c2 }) => {
  const oak = wood('#e2b271'), C = 6.6, tri = (r) => ngon(r, 3, 90), shapes = [[ngon(2.4, 48), c1], [rrect(4.3, 4.3, 0.3), c2], [fillet(tri(2.9).map((q) => [...q, 0.3]), true), RAINBOW[2]], [ngon(2.7, 48, 0, 1.8), RAINBOW[3]], [fillet(ngon(2.5, 6).map((q) => [...q, 0.25]), true), RAINBOW[6]], [fillet(Array.from({ length: 10 }, (_, k) => [...polar(k % 2 ? 1.25 : 2.75, 90 + k * 36), 0.15]), true), RAINBOW[1]]];
  const knob = (c) => [at(cyl(0.3, 0.9, wood('#c98f4d')), { y: 0.45 }), at(sphere(0.75, plastic(lighten(c, 0.2))), { y: 1.2 })];
  const cell = (k) => ({ x: ((k % 3) - 1) * C, z: (Math.floor(k / 3) - 0.5) * C });
  return {
    parts: [at(box(C * 3 + 1.6, 1.2, C * 2 + 1.6, 0.35, oak), { y: 0.6 }), shapes.map(([q, c], k) => { const { x, z } = cell(k), up = k === 4; return [at(extrude(q.map(([a, b]) => [a * 1.09, b * 1.09]), 0.05, matte(darken('#b07a3c', up ? 0.35 : 0.2)), {}), { rx: -90, x, y: 1.2, z }), at([at(extrude(q, 0.9, plastic(c, { rough: 0.4 }), { bevel: 0.15, crease: 45 }), { rx: -90 }), at(knob(c), { y: 0.45 })], up ? { x: x + 4, y: 3.7, z: z + 5.6, rz: -14, ry: 20 } : { x, y: 1.4, z })]; })],
    view: { az: 20, el: 44, dist: 6, w: 0.86 },
  };
};
const stackingTower = ({ c1, c2 }) => {
  const inks = [c1, RAINBOW[1], c2, RAINBOW[3], RAINBOW[4], RAINBOW[6]], ring = (r, c) => tube(Array.from({ length: 56 }, (_, k) => { const [x, z] = polar(r, (k * 360) / 56); return [x, 0, z]; }), 1.45, plastic(c, { rough: 0.3 }), { closed: true, seg: 24 });
  let y = 2.9;
  return { parts: [at(lathe(fillet([[0, 1.5], [6.6, 1.5, 0.7], [7, 0, 0.3], [0, 0]], false, 6), wood('#e2b271')), {}), at(lathe([[1.6, 0], [0.8, 19]], wood('#e2b271')), { y: 1 }), inks.map((c, k) => { const part = at(ring(5.2 - k * 0.62, c), { y }); y += 2.7; return part; }), at(sphere(2, plastic(c1)), { y: y + 0.7 })], view: { az: 18, el: 16, dist: 6, h: 0.86 } };
};
const shapeSorter = ({ c1, c2 }) => {
  const S = 13, dark = matte('#1a1d28', { rough: 0.9 }), cut = { bevel: 0.25, crease: 45 };
  const star5 = Array.from({ length: 10 }, (_, k) => [...polar(k % 2 ? 1.05 : 2.35, 90 + k * 36), 0.12]), holes = { tri: fillet(ngon(2.3, 3, 90).map((q) => [...q, 0.25]), true), sq: rrect(3.4, 3.4, 0.35), ci: ngon(1.85, 36), st: fillet(star5, true), hex: fillet(ngon(2, 6).map((q) => [...q, 0.2]), true) };
  const move = (q, x, y) => q.map(([a, b]) => [a + x, b + y]), panel = (list, c) => extrude(rrect(S - 0.8, S - 0.8, 0.8), 0.8, plastic(c, { rough: 0.35 }), { ...cut, holes: list });
  const block = (q, c) => extrude(q.map(([a, b]) => [a * 0.9, b * 0.9]), 3, plastic(c, { rough: 0.35 }), { bevel: 0.3, crease: 45 }), h = S / 2;
  return {
    parts: [at([at(box(S - 1.4, S - 1.4, S - 1.4, 0.4, dark), {}), at(panel([move(holes.ci, -2.9, 2.9), move(holes.sq, 2.9, 2.9), move(holes.tri, -2.9, -3.2), move(holes.hex, 2.9, -2.9)], c1), { z: h - 0.4 }), at(panel([move(holes.st, 0, 0)], c2), { ry: 90, x: h - 0.4 }), at(panel([move(holes.sq, -2.8, 2.6), move(holes.ci, 2.8, -2.6)], RAINBOW[3]), { rx: -90, y: h - 0.4 }), at(panel([], RAINBOW[0]), { rx: 90, y: -h + 0.4 }), [[1, 1], [1, -1], [-1, 1], [-1, -1]].flatMap(([a, b]) => [at(box(1.2, S, 1.2, 0.5, wood('#e2b271')), { x: a * (h - 0.4), z: b * (h - 0.4) }), at(box(S, 1.2, 1.2, 0.5, wood('#e2b271')), { y: a * (h - 0.4), z: b * (h - 0.4) }), at(box(1.2, 1.2, S, 0.5, wood('#e2b271')), { x: a * (h - 0.4), y: b * (h - 0.4) })])], { y: h }),
      at(block(holes.ci, RAINBOW[0]), { rx: -90, x: -10.4, y: 1.5, z: 4 }), at(block(holes.st, RAINBOW[1]), { x: -7.4, y: 2, z: 9.6, ry: 14 }), at(block(holes.tri, RAINBOW[6]), { x: 0.4, y: 1.25, z: 11.4, ry: -12 }), at(block(holes.sq, c2), { x: 7, y: 1.55, z: 10.6, ry: 24 })],
    view: { az: 32, el: 24, dist: 6, w: 0.84, h: 0.82 },
  };
};

export default {
  'robot-car': robotCar, 'robot-arm': robotArm, 'robot-toy': robotToy, 'science-kit': scienceKit, microscope, telescope, 'coding-board': codingBoard, 'circuit-kit': circuitKit, abacus, 'math-blocks': mathBlocks, 'cube-puzzle': cubePuzzle, jigsaw, chess, 'brain-game': brainGame, 'montessori-board': montessoriBoard, 'stacking-tower': stackingTower, 'shape-sorter': shapeSorter,
};
