import { at, box, cyl, extrude, fillet, lathe, patch, polar, repeat, rod, rrect, sheet, sphere, spline, tube } from '../geom.mjs';
import { circle, lin, line, path, rect, times } from '../svg.mjs';
import { darken, lighten, onColor } from '../color.mjs';
import { text } from '../text.mjs';
import { RAINBOW, badgeOn, ballpen, bin, cloth, colours, fitLabel, glow, marker, matte, paper, pencil, plastic, plate, printed, rubber, ruler, says, steel, zip } from '../props.mjs';

const puff = (w, h, d, r, bevel, m, o) => extrude(rrect(w, h, r, 10), d, m, { bevel, seg: 8, ...o });

const backpack = ({ c1, c2, label }) => {
  const body = cloth(c1), dark = cloth(darken(c1, 0.35)), trim = cloth(darken(c1, 0.2)), pull = plastic(c2);
  // Zip track that hugs the rounded front edge of a puffed panel, from the sides over the top.
  const track = (w, h, r, d, bevel, inset, low) => {
    const z = d / 2 - bevel * (1 - Math.sqrt(1 - (1 - inset / bevel) ** 2)) + 0.05;
    const loop = rrect(w - inset * 2, h - inset * 2, r - inset, 14), from = loop.findIndex(([x, y]) => x > 0 && y > 0);
    return [[w / 2 - inset, low, z], ...loop.slice(from).map(([x, y]) => [x, y, z]), [inset - w / 2, low, z]];
  };
  const strap = (s) => tube(spline([[s * 4, 13.4, -4.4], [s * 6, 15.2, -6.6], [s * 8.6, 9, -9], [s * 9.4, -2, -8.8], [s * 8.4, -11, -5.4]], 10), 1.35, dark, { ry: 0.4, up: [1, 0, 0] });
  const puller = (x, y, z) => [at(cyl(0.24, 1.9, pull, { bevel: 0.12 }), { x, y: y - 1, z: z + 0.25 }), at(box(0.5, 0.5, 0.35, 0.12, steel()), { x, y, z: z + 0.1 })];
  return {
    parts: [
      at(puff(21, 28, 10.5, [4, 4, 8.6, 8.6], 3.6, body), { z: -0.6 }), at(puff(17.4, 12.4, 5, [2.8, 2.8, 4, 4], 2.2, body), { y: -6.4, z: 5.4 }), at(puff(14.6, 5.6, 2.6, 2.2, 1.2, trim), { y: -8.8, z: 7.4 }),
      at(zip(track(21, 28, 8.6, 10.5, 3.6, 1.5, 0), darken(c1, 0.55), 0.26), { z: -0.6 }), at(zip(track(17.4, 12.4, 4, 5, 2.2, 0.9, 1), darken(c1, 0.55), 0.24), { y: -6.4, z: 5.4 }), puller(6.6, 11, 3.9), puller(5, -1.4, 7.3),
      at(box(17, 0.5, 0.3, 0.12, dark), { y: 0.9, z: 4.7 }),
      [-1, 1].map((s) => at(puff(4.2, 12.2, 7, 1.8, 1.7, trim), { x: s * 10.4, y: -7.2, z: -0.4 })), tube(spline([[-3.2, 13.2, -2.4], [-3, 16, -2.6], [0, 17, -2.6], [3, 16, -2.6], [3.2, 13.2, -2.4]], 8), 0.62, dark, { ry: 0.4 }),
      strap(1), strap(-1), at(plate(6.4, 2.5, 0.6, 0.35, badgeOn(6.4, 2.5, label || 'STUDY', c2), plastic(darken(c2, 0.15))), { y: 4, z: 4.75, x: 0 }), at(puff(1.2, 27, 0.4, 0.4, 0.15, dark), { x: 0, z: -6 }),
    ],
    view: { az: 26, el: 11, dist: 5.5, h: 0.85 },
  };
};
const pouch = ({ c1, c2, label }) => {
  const skin = cloth(c1), w = 21;
  const body = patch((u, v) => { const g = v * 2 * Math.PI, e = 1 - Math.abs(2 * u - 1) ** 9 * 0.55, y = Math.cos(g), z = Math.sin(g); return [(u - 0.5) * w, 4.2 + 4.2 * e * Math.sign(y) * Math.abs(y) ** 0.8, 3.4 * e * Math.sign(z) * Math.abs(z) ** 0.75]; }, 40, 48, skin);
  const cap = (s) => at(sphere(1, cloth(darken(c1, 0.12))), { s: [0.7, 1.95, 1.6], x: s * (w / 2 - 0.05), y: 4.2 });
  return {
    parts: [body, cap(1), cap(-1), zip(Array.from({ length: 40 }, (_, k) => { const u = 0.05 + (k / 39) * 0.9; return [(u - 0.5) * w, 8.35 - Math.abs(2 * u - 1) ** 9 * 2.31, 0.9]; }), darken(c1, 0.45), 0.34), at(box(0.7, 2.4, 0.3, 0.14, plastic(c2)), { x: 7.4, y: 7.4, z: 2.6, rx: -28 }), at(sphere(0.55, plastic(c2)), { x: 7.4, y: 6.3, z: 3.2 }),
      at(puff(12.4, 4.6, 0.5, 1.2, 0.2, cloth(c2), { front: printed(800, 297, (a, b) => rect(0, 0, a, b, c2) + rect(18, 18, a - 36, b - 36, 'none', { stroke: onColor(c2), strokeWidth: 5, strokeDasharray: '18 12', rx: 56, strokeOpacity: 0.6 }) + fitLabel(label || 'My Pencils', a / 2, b / 2, a * 0.78, b * 0.56, onColor(c2)), c2, { rough: 0.8 }) }), { x: -2, y: 3.7, z: 3.35, rx: -3 }),
      at(tube(spline([[0, 0, 0], [1.6, 1.4, 0.3], [2.8, 0, 0], [1.6, -1.4, -0.3]], 8, true), 0.28, cloth(darken(c1, 0.3)), { closed: true }), { x: w / 2 + 0.2, y: 5 }),
      [[RAINBOW[2], -11, 9.4, 14], [RAINBOW[4], -8, 11, 28]].map(([c, x, z, r]) => at(pencil(c, 15, { tip: c }), { rz: 90, ry: r, x: x + 14, y: 0.45, z }))],
    view: { az: 18, el: 22, dist: 6, w: 0.86 },
  };
};
const lunchBag = ({ c1, c2, label, count = 3 }) => {
  const fabric = cloth(c1), trim = cloth(darken(c1, 0.3)), metal = steel('#dfe3ea', { rough: 0.28 }), top = 13.4;
  const tin = [lathe(fillet([[0, 0], [3.5, 0, 0.6], [3.6, 3.3], [3.75, 3.4], [3.75, 3.7], [0, 3.7]], false, 5), metal), at(lathe(fillet([[0, 1.1], [3.8, 1.1, 0.4], [3.85, 0]], false, 5), plastic(c2)), { y: 3.2 })];
  return {
    parts: [at(puff(17, 10, 12.6, 2.6, 0.9, fabric), { rx: -90, y: 6.3 }), at(puff(17.2, 10.2, 1.6, 2.6, 0.7, trim), { rx: -90, y: top - 0.4 }), at(puff(12, 6, 0.8, 1.2, 0.35, trim), { y: 5, z: 5 }), at(plate(6.4, 2.2, 0.5, 0.2, badgeOn(6.4, 2.2, label || 'LUNCH', c2), plastic(c2)), { y: 5, z: 5.5 }),
      at(tube(spline([[-5, 0, 0], [-4.4, 4.4, 0], [0, 5.6, 0], [4.4, 4.4, 0], [5, 0, 0]], 10), 0.8, trim, { ry: 0.26, up: [0, 0, 1] }), { y: top }), repeat(Math.min(3, count), (k) => at(tin, [{ x: 13.6, z: 3 }, { x: 13.4, y: 4.4, z: 3.1 }, { x: 8.6, z: 10 }][k]))],
    view: { az: 22, el: 18, dist: 6, w: 0.86, h: 0.82 },
  };
};
const lunchBox = (spec) => {
  if (says(spec, /\bbag\b/i)) return lunchBag(spec);
  const { c1, c2, label, count = 1 } = spec, metal = says(spec, /steel/i), [w, d] = [20, 13.5], steelC = steel('#dfe3ea', { rough: 0.3 });
  const lid = printed(1200, 810, (a, b) => rect(0, 0, a, b, lin([lighten(c1, 0.2), c1], 60)) + rect(90, 90, a - 180, b - 180, 'none', { stroke: '#ffffff', strokeWidth: 10, strokeOpacity: 0.55, rx: 110 }) + circle(a * 0.19, b * 0.74, 46, c2) + circle(a * 0.27, b * 0.79, 26, '#fff', { fillOpacity: 0.7 })
    + fitLabel(label || 'Lunch Box', a / 2, b * 0.47, a * 0.6, b * 0.36, onColor(c1)), c1);
  const clip = (s) => at([box(1, 3.2, 4.6, 0.35, plastic(c2)), at(box(0.5, 0.5, 4.6, 0.2, plastic(darken(c2, 0.15))), { x: s * 0.4, y: -1 })], { x: s * (w / 2 + 0.25), y: 6.2 });
  return {
    parts: [at(puff(w, d, 6, 2.8, 0.7, metal ? steelC : plastic(lighten(c1, 0.78))), { rx: -90, y: 3 }), at(puff(w + 0.7, d + 0.7, 1.7, 3, 0.55, plastic(c1), { front: lid }), { rx: -90, y: 6.9 }), at(puff(w - 4, d - 4, 0.5, 2, 0.2, plastic(c1), { front: lid }), { rx: -90, y: 7.8 }), clip(1), clip(-1), count < 2 ? [] : [
      at([lathe(fillet([[0, 0], [3.5, 0, 0.6], [3.6, 3.3], [3.75, 3.4], [3.75, 3.7], [0, 3.7]], false, 5), steelC), at(lathe(fillet([[0, 1.1], [3.8, 1.1, 0.4], [3.85, 0]], false, 5), plastic(c2)), { y: 3.2 })], { x: 13.6, z: 6.4 }),
      at([rod([0, 0, 0], [0, 0, 10], 0.34, steelC), at(sphere(1.1, steelC), { s: [1, 0.35, 1.5], z: 11 })], { x: -9.5, y: 0.4, z: 9, ry: 70 })]],
    view: { az: 24, el: 28, dist: 6, w: 0.88 },
  };
};
const bottle = (spec) => {
  const { c1, c2, label } = spec, bare = says(spec, /steel/i) && !says(spec, /insulated/i);
  const wrap = printed(1800, 1880, (w, h) => rect(0, 0, w, h, lin([lighten(c1, 0.12), c1, darken(c1, 0.18)])) + `<g transform="translate(${w / 2} ${h * 0.53}) rotate(-90)">${text(label || 'HYDRATE', 0, 72, 220, { face: 'black', fill: onColor(c1), anchor: 'middle', max: 900 })}</g>` + [0, 1, 2].map((k) => path(`M0 ${h - 230 + k * 62}Q${w / 4} ${h - 300 + k * 62} ${w / 2} ${h - 230 + k * 62}T${w} ${h - 230 + k * 62}V${h}H0Z`, '#fff', { fillOpacity: 0.12 })).join(''), c1, bare ? { rough: 0.24, metal: 0.85 } : { rough: 0.3 });
  return {
    parts: [at(lathe(fillet([[0, 19], [2.5, 19], [2.5, 18, 0.3], [3.75, 15.8, 1.4], [3.75, 0, 0.7], [0, 0]], false, 8), wrap), { ry: 14 }), at(lathe([[2.62, 0.35], [2.62, -0.35]], steel()), { y: 18.8 }), at(lathe(fillet([[0, 4.2], [2.4, 4.2, 0.6], [2.75, 0, 0.2], [0, 0]], false, 5), plastic(c2)), { y: 19.2 }),
      repeat(26, (k) => { const [x, z] = polar(2.66, (k * 360) / 26); return at(box(0.2, 2.5, 0.2, 0.08, plastic(darken(c2, 0.15))), { x, z, y: 20.9, ry: 0 }); }), at(tube(spline([[-2.2, 0, 0], [-2.3, 1.9, 0], [0, 3, 0], [2.3, 1.9, 0], [2.2, 0, 0]], 8), 0.55, rubber(c2), { ry: 0.36 }), { y: 22.6, ry: -20 }), at(lathe([[3.8, 0], [3.8, 1.4]], rubber(c2)), { y: 0.55 })],
    view: { az: 14, el: 11, dist: 6, h: 0.86 },
  };
};
const studyLamp = (spec) => {
  const { c1, c2 } = spec, clip = says(spec, /clip/i), lift = clip ? 2.6 : 0;
  const shell = plastic(c1, { rough: 0.3 }), joint = steel('#b8bec9'), a = [0, 1.4, 0], b = [-4.6, 14, 0], c = [3.8, 23.5, 0];
  const head = [lathe(fillet([[0, 4.6], [1.5, 4.6, 0.5], [1.7, 3.2, 0.4], [5.4, -1.2, 0.3], [5.4, -1.8], [5, -1.8], [1.4, 3]], false, 6), shell), at(sphere(2.3, glow('#fff3bf', 1.1)), { y: -0.9 }), at(cyl(4.9, 0.1, glow('#ffe9a3', 0.7)), { y: -1.3 })];
  return {
    parts: [clip ? [at(box(11, 0.9, 5, 0.4, shell), { x: 1.4, y: 0.45 }), at(box(11, 0.9, 5, 0.4, shell), { x: 1.3, y: 2.9, rz: -9 }), at(cyl(0.75, 5.2, joint), { rx: 90, x: -3.4, y: 2 }), at(box(2.4, 0.5, 4.6, 0.2, rubber(c2)), { x: 5.2, y: 1.1 })] : [lathe(fillet([[0, 1.5], [6.2, 1.5, 0.6], [6.6, 0, 0.3], [0, 0]], false, 5), shell), at(cyl(1, 0.4, plastic(c2)), { x: 3.4, y: 1.6, z: 2.4 })],
      at([at(cyl(1.3, 1, joint), { y: 1.7 }), [-0.45, 0.45].map((z) => [rod([a[0], a[1], z], [b[0], b[1], z], 0.3, joint), rod([b[0], b[1], z], [c[0], c[1], z], 0.3, joint)]),
      [a, b, c].map((p, k) => at(cyl(k ? 1 : 1.1, 2, plastic(c2), { bevel: 0.25 }), { rx: 90, x: p[0], y: p[1] + (k ? 0 : 0.6), z: 0 })), at(head, { x: 6.2, y: 20.6, rz: 34 })], { y: lift })],
    view: { az: 16, el: 13, dist: 6, h: 0.86, w: 0.8 },
  };
};
const deskOrganizer = ({ c1, c2 }) => {
  const m = plastic(c1, { rough: 0.45 }), accent = plastic(c2, { rough: 0.4 }), pens = colours(5, '#e5383b', '#1f9bd8');
  return {
    parts: [at(bin(8, 11, 7, m), { x: -6.4, z: -3.4 }), at(bin(6.4, 8, 7, m), { x: 0.6, z: -3.4 }), at(bin(6.8, 5, 7, m), { x: 7, z: -3.4 }), at(bin(20.2, 3.4, 6.4, m), { x: -0.2, z: 3.2 }), at(box(0.3, 3.2, 6, 0.1, m), { x: 3.4, y: 1.6, z: 3.2 }),
      at(box(5, 1.5, 0.3, 0.1, accent), { x: -0.2, y: 1.7, z: 6.5 }), at(cyl(0.4, 0.7, plastic('#fff')), { rx: 90, x: -0.2, y: 1.7, z: 6.8 }), pens.map((c, k) => at(k % 2 ? ballpen(c) : pencil(c, 16, { tip: c }), { x: -8.8 + k * 1.2, y: 0.6, z: -3.6 + (k % 2), rz: 5 - k * 2.6 })),
      at(ruler('#ffd34d', 17, 2.4), { rz: 87, x: -0.6, y: 9.2, z: -3.8 }), at(marker('#3fae5a'), { x: 1.8, y: 0.6, z: -2.6, rz: -4 }), at(box(4.6, 5, 4.6, 0.05, paper('#ffe45c')), { x: 7, y: 3.6, z: -3.2 }), at(box(4.6, 0.8, 4.6, 0.05, paper('#ff9ecb')), { x: 7, y: 6.6, z: -3.2, ry: 5 }),
      repeat(8, (k) => at(tube(spline([[0, 0, 0], [1.6, 0, 0], [1.9, 0.4, 0], [1.6, 0.8, 0], [0.2, 0.8, 0], [0, 0.5, 0], [0.4, 0.3, 0], [1.4, 0.3, 0]], 4), 0.09, steel(), { seg: 6 }), { rx: -80, ry: k * 47, x: 5 + (k % 4) * 1.1, y: 1.6 + k * 0.18, z: 2.4 + (k % 3) * 0.8 })),
      at(box(6, 1.6, 2.6, 0.3, matte('#ffffff')), { x: -4.6, y: 2.6, z: 3.4, ry: 14 }), at(box(3.4, 1.7, 2.7, 0.2, matte('#2563eb')), { x: -5.6, y: 2.6, z: 3.65, ry: 14 })],
    view: { az: 24, el: 24, dist: 6, w: 0.84, h: 0.84 },
  };
};
const idCard = ({ c1, c2, label, count = 1 }) => {
  const card = printed(860, 1300, (w, h) => rect(0, 0, w, h, '#ffffff') + rect(0, 0, w, 360, lin([lighten(c1, 0.15), darken(c1, 0.1)], 60)) + path(`M0 330Q${w * 0.35} 260 ${w * 0.6} 340T${w} 300V390H0Z`, c2) + path(`M0 370Q${w * 0.35} 300 ${w * 0.6} 380T${w} 340V460H0Z`, '#fff') + fitLabel(label || 'STUDENT ID', w / 2, 140, 640, 120, onColor(c1))
    + rect(w / 2 - 175, 340, 350, 400, '#dfe6f5', { rx: 28 }) + circle(w / 2, 510, 84, '#8d6b52') + path(`M${w / 2 - 92} 510q0-104 92-104t92 104q-30-50-92-50t-92 50z`, '#2c2a35') + path(`M${w / 2 - 150} 740q10-130 150-130t150 130z`, c1) + rect(w / 2 - 175, 340, 350, 400, 'none', { stroke: c1, strokeWidth: 10, rx: 28 })
    + rect(w / 2 - 210, 800, 420, 46, '#30334e', { rx: 23 }) + rect(w / 2 - 140, 872, 280, 30, '#b6bace', { rx: 15 }) + times(34, (k) => rect(200 + k * 13.6, 970, k % 3 ? 5 : 9, 130, '#22243a')) + rect(0, h - 110, w, 110, c1), '#ffffff', { rough: 0.25 });
  const strap = cloth(c1), y = 8.8;
  const side = (s) => tube(spline([[s * 0.7, y + 3.4, 0.1 * s], [s * 2.6, y + 6.4, 0.3 * s], [s * 4.4, y + 10, 0], [s * 3.4, y + 13, -0.6], [0, y + 14, -1]], 10), 0.62, strap, { ry: 0.12, up: [0, 0, 1] });
  const one = [at(puff(11, 16.6, 0.7, 1.1, 0.25, plastic('#e8edf5')), {}), at(plate(9.8, 14.8, 0.6, 0.2, card, matte('#ffffff')), { z: 0.34, y: -0.3 }), side(1), side(-1), at(box(1.9, 1.6, 0.7, 0.2, plastic(c2)), { y: y + 3.1 }), at(tube(spline([[0, 0, 0], [0.7, -0.8, 0], [0, -1.8, 0], [-0.7, -0.8, 0]], 6, true), 0.17, steel(), { closed: true }), { y: y + 2.3 }), at(box(2.8, 0.7, 1, 0.25, steel()), { y: y - 0.4 })];
  return { parts: count > 1 ? [at(one, { x: -5.2, z: 1.6 }), at(one, { x: 6.4, z: -1.6, ry: -8 })] : one, view: { az: 18, el: 8, dist: 6, w: 0.84, h: 0.86 } };
};
const umbrella = ({ c1, c2 }) => {
  const n = 8, R = 14, dome = (g, t) => { const fold = 1 - 0.1 * Math.sin((g * n) / 2 % Math.PI) ** 2 * t ** 3; return [R * Math.sin(t * 1.32) * fold * Math.sin(g), R * 0.86 * Math.cos(t * 1.32) + 0.9 * t ** 4 * Math.sin((g * n) / 2) ** 2, R * Math.sin(t * 1.32) * fold * Math.cos(g)]; };
  const panel = (k) => patch((u, v) => dome(((k + u) / n) * 2 * Math.PI, Math.max(0.002, v)), 12, 18, cloth(k % 2 ? c2 : c1, { rough: 0.55, sheen: 0.05 }));
  const metal = steel('#8e95a3'), hook = Array.from({ length: 16 }, (_, k) => { const g = Math.PI + (k / 15) * Math.PI * 0.95; return [2 + 2 * Math.cos(g), 2 * Math.sin(g), 0]; });
  const all = [repeat(n, panel), repeat(n, (k) => { const g = (k / n) * 2 * Math.PI; return [tube(Array.from({ length: 14 }, (_, j) => dome(g, (j / 13) * 0.99).map((v, q) => (q === 1 ? v - 0.12 : v * 0.995))), 0.09, metal, { seg: 6 }), at(sphere(0.22, metal), { x: dome(g, 1)[0], y: dome(g, 1)[1], z: dome(g, 1)[2] }), rod([0, 5, 0], dome(g, 0.55), 0.07, metal, { seg: 6 })]; }), rod([0, -13, 0], [0, 13.2, 0], 0.26, metal), at(lathe([[0.02, 1.6], [0.3, 0]], metal), { y: 12 }), at(cyl(0.6, 1.2, plastic('#2b2e3a')), { y: 5 }), at(tube([[0, 4, 0], ...hook], 0.62, plastic(darken(c1, 0.45))), { y: -16.5 })];
  return { parts: at(all, { rz: 24, rx: 8 }), view: { az: 0, el: 8, dist: 6, w: 0.84, h: 0.86 } };
};
const examPad = ({ c1, c2, label }) => {
  const front = printed(860, 1200, (w, h) => rect(0, 0, w, h, lin([lighten(c1, 0.12), c1, darken(c1, 0.15)], 25)) + path(`M0 ${h}V${h * 0.8}Q${w * 0.4} ${h * 0.7} ${w} ${h * 0.86}V${h}Z`, c2) + fitLabel(label || 'Exam Pad', w * 0.5, h * 0.93, w * 0.62, h * 0.075, onColor(c2)), c1);
  const paperTex = printed(760, 940, (w, h) => rect(0, 0, w, h, '#ffffff') + rect(70, 120, 400, 34, '#30334e', { rx: 10 }) + times(15, (k) => line(`M70 ${220 + k * 44}H${k % 5 === 4 ? 420 : w - 70}`, '#c4c9dc', 7)), '#ffffff', { rough: 0.9, gloss: 0.3 });
  return {
    parts: [at(extrude(rrect(20, 28, 1.4), 0.5, plastic(c1), { bevel: 0.15, front }), {}), at(sheet(16.4, 20.4, paperTex), { y: 1.4, z: 0.32 }), at(sheet(16.4, 20.4, paper('#f1f2f8')), { y: 1.2, z: 0.28, rz: -1.2 }),
      at(box(9.6, 2.2, 0.7, 0.3, steel()), { y: 12.4, z: 0.6 }), at(patch((u, v) => [(u - 0.5) * 8.4, 13.4 + Math.sin(v * Math.PI) * 1.2 - v * 1.8, 0.9 + v * 0.7], 4, 12, steel('#e2e6ee')), {}), at(cyl(0.8, 9.6, steel()), { rz: 90, y: 13.2, z: 0.8 }), at(ballpen(c2, { body: c2 }), { rz: -14, x: 7.6, y: -10.6, z: 1 })],
    view: { az: 20, el: 10, dist: 6, h: 0.86 },
  };
};

export default { backpack, pouch, 'lunch-box': lunchBox, bottle, 'study-lamp': studyLamp, 'desk-organizer': deskOrganizer, 'id-card': idCard, umbrella, 'exam-pad': examPad };
