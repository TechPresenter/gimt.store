import { at, box, cyl, extrude, rrect, sheet } from '../geom.mjs';
import { art, circle, lin, line, path, rad, rect, times } from '../svg.mjs';
import { darken, hue, lighten, onColor, readable } from '../color.mjs';
import { CH, CW, cover, jacket } from '../covers.mjs';
import { motif } from '../motifs.mjs';
import { fitTitle, text } from '../text.mjs';
import { fitLabel, matte, pageBlock, plastic, plate, print, printed, steel, volume } from '../props.mjs';

/** Printed crease beside the spine plus a faint diagonal gloss. */
const bound = ({ svg, w, h }) => ({
  w, h,
  svg: `${svg}<defs><linearGradient id="crease">${[['#000', 0.3, 0], ['#fff', 0.24, 0.012], ['#000', 0.02, 0.026], ['#000', 0.24, 0.042], ['#fff', 0.16, 0.052], ['#fff', 0, 0.085]].map(([c, o, at0]) => `<stop offset="${at0}" stop-color="${c}" stop-opacity="${o}"/>`).join('')}</linearGradient>
    <linearGradient id="gloss" x1="0" y1="0" x2="1" y2="0.8"><stop offset="0" stop-color="#fff" stop-opacity=".12"/><stop offset=".42" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".1"/></linearGradient></defs>
    <rect width="${w}" height="${h}" fill="url(#gloss)"/><rect width="${w}" height="${h}" fill="url(#crease)"/>`,
});

const book = (a) => {
  const hard = a.style === 7 || a.style === 6, thick = a.thick ?? (a.style === 7 ? 2.6 : 2.1);
  return {
    parts: volume(18, 24.8, thick, { front: print(bound(cover(a)), a.c1, { rough: 0.36 }), jacket: jacket(a), hard, r: hard ? 0.2 : 0.35 }),
    view: { az: 27, el: 9, dist: 5, h: 0.84, cy: 0.49 },
  };
};

const ebook = (a) => {
  const c = cover(a), shell = plastic('#23262f', { rough: 0.3 });
  const screen = art(CW, CH + 90, () => rect(0, 0, CW, CH + 90, '#ffffff') + c.svg + rect(0, CH, CW, 90, '#f5f4fb')
    + rect(150, CH + 40, 600, 12, '#d9d6ea', { rx: 6 }) + rect(150, CH + 40, 236, 12, a.c1, { rx: 6 }) + circle(386, CH + 46, 17, a.c1)
    + text('38%', 850, CH + 60, 36, { face: 'bold', fill: '#4a4b68', anchor: 'end' }) + path(`M52 ${CH + 28}h44v38l-22-14l-22 14z`, a.c1));
  const W = 17.4, H = (W * (CH + 90)) / CW, tilt = -13;
  const tablet = [
    extrude(rrect(W + 1.7, H + 3, 1.5, 10), 0.85, shell, { bevel: 0.28 }),
    at(sheet(W, H, print(screen, '#ffffff', { rough: 0.12, glow: 0.12 })), { z: 0.445, y: 0.15 }),
    at(cyl(0.16, 0.05, plastic('#3b4252')), { rx: 90, z: 0.44, y: H / 2 + 0.85 }),
    at(cyl(0.45, 0.05, plastic('#2f3441')), { rx: 90, z: 0.43, y: -H / 2 - 0.62 }),
    at(box(0.14, 2.2, 0.3, 0.06, steel('#8b92a0')), { x: W / 2 + 0.87, y: H / 2 - 3 }),
  ];
  const leg = at(box(W * 0.72, 15, 0.35, 0.15, matte('#2d3140')), { rx: 24, y: -5.4, z: -4.6 });
  return { parts: [at(tablet, { rx: tilt }), leg], view: { az: 24, el: 9, dist: 5, h: 0.84 } };
};

const course = (a) => {
  const { c1, c2 } = a, lines = [].concat(a.title ?? 'Course').filter(Boolean), on = onColor(c1);
  const video = art(1600, 1000, () => {
    const t = fitTitle(lines, { w: 1240, h: 270, maxSize: 158, swell: 1.2 });
    return rect(0, 0, 1600, 1000, lin([lighten(c1, 0.16), c1, darken(c1, 0.45)], 50)) + times(5, (k) => circle(800, 600, 220 + k * 120, 'none', { stroke: '#fff', strokeWidth: 3, strokeOpacity: 0.12 }))
      + circle(1290, 585, 250, rad([['#fff', 0.34], ['#fff', 0]], 0.5, 0.5, 0.5)) + motif(a.motif ?? 'none', { a: c2, b: lighten(c1, 0.55), l: '#ffffff', d: darken(c1, 0.5) }, 1290, 600, 400)
      + t.lines.map((l, k) => text(l.s, 100, 96 + l.y, l.size, { face: 'black', fill: k && k === t.lines.length - 1 ? readable(c2, c1) : on, max: 1240 })).join('')
      + (a.sub ? fitLabel(a.sub, 330, 560, 460, 200, '#ffffff', 'semi', 62) : '') + (a.author ? text(a.author, 100, 780, 46, { face: 'bold', fill: '#ffffff', max: 480 }) : '')
      + (a.badge ? circle(1470, 130, 84, c2) + text(a.badge, 1470, 146, 46, { face: 'black', fill: onColor(c2), anchor: 'middle', max: 136 }) : '')
      + rect(0, 850, 1600, 150, '#0b0c1ecc') + rect(110, 876, 1380, 14, '#ffffff55', { rx: 7 }) + rect(110, 876, 470, 14, c2, { rx: 7 }) + circle(580, 883, 19, '#fff')
      + path('M116 920L162 948L116 976Z', '#fff') + line('M206 936v24l18 14v-52zM246 934q14 14 0 28M264 924q26 24 0 48', '#fff', 6) + line('M1400 928h36M1400 928v36M1486 928h-36M1486 928v36M1400 970h36M1486 970h-36', '#fff', 7);
  });
  const W = 26, H = 16.25, frame = plastic('#262a36', { rough: 0.3 });
  const key = printed(400, 400, () => circle(200, 200, 200, lin([lighten(c2, 0.2), c2])) + path('M150 112L296 200L150 288Z', onColor(c2), { stroke: onColor(c2), strokeWidth: 22, strokeLinejoin: 'round' }), c2, { rough: 0.25 });
  return {
    parts: [
      at([extrude(rrect(W + 1.6, H + 1.6, 1.3, 10), 1, frame, { bevel: 0.3 }), at(sheet(W, H, print(video, c1, { rough: 0.14, glow: 0.1 })), { z: 0.52 }),
        at(extrude(Array.from({ length: 64 }, (_, k) => [2.5 * Math.cos((k * Math.PI) / 32), 2.5 * Math.sin((k * Math.PI) / 32)]), 0.7, plastic(c2), { bevel: 0.22, front: key }), { z: 0.95, y: -1.55, x: -0.4 })], { rx: -7 }),
      at(box(3.2, 5, 0.8, 0.3, steel('#aeb5c2')), { y: -H / 2 - 1.6, z: 0.2 }), at(plate(13, 7, 1.6, 0.6, steel('#c3c9d4')), { rx: -90, y: -H / 2 - 4 }),
    ],
    view: { az: 20, el: 9, dist: 5, w: 0.88 },
  };
};

const comboBooks = ({ titles = ['Reasoning', 'Quant', 'English'], c1, c2, label }) => {
  const apart = (a, b) => { const g = Math.abs(hue(a) - hue(b)) % 360; return Math.min(g, 360 - g) > 40; };
  const list = titles.slice(0, 5), inks = [c1, c2, ...['#1f5fc4', '#1d8a4a', '#d12f34', '#7a3fc0', '#e07a1b', '#0f8f97'].filter((c) => apart(c, c1) && apart(c, c2)), '#33415c'].map((c) => darken(c, 0.12));
  const T = list.length > 3 ? 4 : 4.8, L = 23, W = 16.5;
  const spine = (s, c) => printed(1400, Math.round((1400 * T) / L), (w, h) => {
    const on = onColor(c), gold = on === '#ffffff' ? '#f4cd6a' : darken(c, 0.55);
    return rect(0, 0, w, h, lin([lighten(c, 0.2), c, c, darken(c, 0.3)])) + [58, 82, w - 88, w - 64].map((x, k) => rect(x, 0, k % 3 ? 14 : 8, h, gold)).join('')
      + path(`M158 ${h / 2 - 20}q-26-22-46-10v44q22-10 46 6q22-16 46-6v-44q-20-12-46 10z`, gold) + fitLabel(s, w / 2 + 40, h / 2, w * 0.68, h * 0.62, on);
  }, c, { rough: 0.35 });
  let y = 0;
  const stack = list.map((s, k) => [s, inks[k]]).reverse().flatMap(([s, c], k) => {
    const shell = matte(c, { rough: 0.4 }), t = 0.32, turn = [0, -2.5, 1.6, -1.4, 2][k];
    const one = [
      at(box(L, t, W, 0.13, shell), { y: t / 2 }), at(box(L, t, W, 0.13, shell), { y: T - t / 2 }),
      at(box(L, T, 0.45, 0.2, shell, { front: spine(s, c) }), { y: T / 2, z: W / 2 }),
      at(pageBlock(W - 0.6, L - 0.7, T - t * 2), { rx: -90, rz: 90, y: T / 2, z: -0.1 }),
    ];
    const placed = at(one, { y, ry: turn, x: [0, 0.5, -0.4, 0.3, 0][k] });
    y += T;
    return placed;
  });
  const card = printed(1000, 640, (w, h) => rect(0, 0, w, h, lin(['#ffe48a', '#ffd24f'])) + text(label || 'Combo Pack', w / 2, 250, 150, { face: 'black', fill: '#1b1a3a', anchor: 'middle', max: 860 }) + text(`(${list.length} Books)`, w / 2, 420, 106, { face: 'bold', fill: '#1b1a3a', anchor: 'middle' }), '#ffd95f', { rough: 0.7 });
  return { parts: [stack, at(plate(17, 11, 0.6, 0.35, card, matte('#e9b93c')), { y: y + 3.6, z: -5.6, rx: -4 })], view: { az: 27, el: 13, dist: 5, w: 0.86, h: 0.84 } };
};

export default { book, ebook, course, 'combo-books': comboBooks };
