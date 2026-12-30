/** Small vector scenes for covers. Each one is drawn around the origin in a 400 x 400 box. */
import { circle, drop, line, lin, oval, path, rad, rect, star, times } from './svg.mjs';
import { darken, lighten, mix, rgb } from './color.mjs';
import { text } from './text.mjs';

const ball = (x, y, r, c) => circle(x, y, r, rad([lighten(c, 0.55), c, darken(c, 0.35)], 0.35, 0.3, 0.8));

const columns = (n, x0, x1, top, bottom, w, c) => times(n, (k) => {
  const x = x0 + ((x1 - x0) * k) / (n - 1);
  return rect(x - w / 2, top, w, bottom - top, lin([darken(c, 0.22), lighten(c, 0.7), c, darken(c, 0.3)], 90))
    + rect(x - w * 0.72, top - 6, w * 1.44, 12, lighten(c, 0.35)) + rect(x - w * 0.72, bottom - 8, w * 1.44, 12, darken(c, 0.12));
});
const flag = (x, y) => line(`M${x} ${y}v-62`, '#6b7280', 5) + path(`M${x} ${y - 62}q18-10 34 0t30 0v36q-14 10-30 0t-34 0z`, '#fff')
  + path(`M${x} ${y - 62}q18-10 34 0t30 0v12q-14 10-30 0t-34 0z`, '#ff9933') + path(`M${x} ${y - 38}q18-10 34 0t30 0v12q-14 10-30 0t-34 0z`, '#138808');
const gearPath = (teeth, r, depth, hole) => {
  const pts = [];
  for (let k = 0; k < teeth; k++)
    for (const [o, q] of [[-0.3, r], [-0.2, r + depth], [0.2, r + depth], [0.3, r]]) {
      const g = ((k + o) / teeth) * 2 * Math.PI;
      pts.push(`${(q * Math.cos(g)).toFixed(1)} ${(q * Math.sin(g)).toFixed(1)}`);
    }
  return `M${pts.join('L')}ZM${hole} 0A${hole} ${hole} 0 1 0 ${-hole} 0A${hole} ${hole} 0 1 0 ${hole} 0Z`;
};
const gear = (x, y, teeth, r, c, turn = 0) => `<g transform="translate(${x} ${y}) rotate(${turn})">`
  + path(gearPath(teeth, r, r * 0.2, r * 0.36), lin([lighten(c, 0.45), c, darken(c, 0.25)], 30), { fillRule: 'evenodd', filter: drop(6, 5, 0.35) })
  + circle(0, 0, r * 0.7, 'none', { stroke: darken(c, 0.25), strokeWidth: r * 0.06, strokeOpacity: 0.6 }) + '</g>';

const SCENES = {
  globe: ({ a }) => circle(0, -8, 158, rad(['#d9f2ff', '#4fb3f0', '#1766b8', '#0d3f85'], 0.36, 0.3, 0.78), { filter: drop(10, 8, 0.35) })
    + `<g fill="#7ccf6a" stroke="#4fa64a" stroke-width="3">
      <path d="M-128 -92q34-46 84-54q22 6 10 26q26 2 24 26q-22 4-26 26q-22 2-28 24q12 18-6 26q-30-18-40-40q-20-6-18-34z"/>
      <path d="M-52 14q34-14 58 10q30 6 24 36q-24 18-28 46q-10 24-24 30q-16-30-14-58q-24-22-16-64z"/>
      <path d="M34 -140q56 10 92 56q18 26 20 58q-22-4-30 14q-26 4-30-20q-28 2-40-22q14-14 2-30q-26 4-30-20q4-22 16-36z"/>
      <path d="M96 46q28-10 42 6q-8 34-32 56q-20-22-10-62z"/></g>`
    + [-90, -45, 0, 45, 90].map((d) => line(`M${-Math.sqrt(158 ** 2 - d ** 2)} ${d - 8}Q0 ${d + 14} ${Math.sqrt(158 ** 2 - d ** 2)} ${d - 8}`, '#fff', 2, { strokeOpacity: 0.35 })).join('')
    + oval(0, -8, 70, 158, 'none', { stroke: '#fff', strokeWidth: 2, strokeOpacity: 0.35 })
    + oval(-58, -88, 62, 34, '#fff', { fillOpacity: 0.28, transform: 'rotate(-32 -58 -88)' })
    + line('M120 -140A182 182 0 0 1 96 154', a, 15) + line('M118 -142L96 -116M98 154L82 130', a, 12)
    + path('M-74 196q74-34 148 0z', a) + rect(-10, 160, 20, 24, darken(a, 0.2)),
  atom: ({ a, b, l }) => circle(0, 0, 120, rad([[l, 0.5], [l, 0]], 0.5, 0.5, 0.5))
    + [0, 60, 120].map((r, k) => oval(0, 0, 182, 66, 'none', { stroke: [a, l, b][k], strokeWidth: 11, transform: `rotate(${r})` })).join('')
    + ball(-14, -8, 32, a) + ball(20, -12, 30, b) + ball(-2, 20, 31, l === '#ffffff' ? '#e8f1ff' : l)
    + ball(182, 0, 20, a) + ball(-91, 157, 20, b) + ball(-91, -157, 20, l) + ball(91, 100, 13, b),
  flask: ({ a, b, l }) => `<g filter="${drop(8, 8, 0.3)}">`
    + path('M-46 -176h92v26h-14v96l106 176q16 44-32 50h-212q-48-6-32-50l106-176v-96h-14z', l, { fillOpacity: 0.55, stroke: '#fff', strokeWidth: 9 })
    + path('M-74 30h148l56 94q12 34-26 38h-208q-38-4-26-38z', lin([lighten(a, 0.35), a, darken(a, 0.2)]))
    + oval(0, 30, 74, 13, lighten(a, 0.55)) + '</g>'
    + [[-40, 86, 15], [22, 70, 10], [54, 118, 18], [-6, 128, 12], [-78, 132, 9], [4, -6, 11], [-10, -52, 8], [12, -92, 6]].map(([x, y, r]) => circle(x, y, r, '#fff', { fillOpacity: 0.55, stroke: '#fff', strokeWidth: 3 })).join('')
    + line('M-24 -140v88l-86 146', '#fff', 9, { strokeOpacity: 0.6 }) + ball(128, -92, 26, b) + ball(168, -40, 17, a) + ball(-132, -84, 22, b)
    + line('M128 -92L168 -40', l, 8),
  pillars: ({ a, d }) => {
    const c = mix('#f6e7c4', a, 0.14);
    return `<g filter="${drop(8, 6, 0.3)}">` + path('M-190 -66L0 -178L190 -66Z', lin([lighten(c, 0.5), darken(c, 0.12)])) + path('M-120 -78L0 -148L120 -78Z', darken(c, 0.22))
      + circle(0, -106, 19, lighten(c, 0.4)) + rect(-184, -66, 368, 30, lighten(c, 0.25)) + rect(-172, -36, 344, 16, darken(c, 0.2))
      + rect(-160, -20, 320, 150, darken(mix(c, d, 0.35), 0.25)) + columns(6, -146, 146, -14, 128, 30, c)
      + rect(-176, 130, 352, 18, lighten(c, 0.3)) + rect(-190, 148, 380, 18, c) + rect(-200, 166, 400, 20, darken(c, 0.15)) + '</g>';
  },
  parliament: ({ a, d }) => {
    const c = mix('#efd6a6', a, 0.12);
    return `<g filter="${drop(8, 6, 0.3)}">` + path('M-58 -88a58 56 0 0 1 116 0z', lin([lighten(c, 0.55), darken(c, 0.18)], 60)) + rect(-66, -90, 132, 16, darken(c, 0.12)) + rect(-52, -76, 104, 34, c)
      + path('M-200 -38Q0 -72 200 -38V-14Q0 -44 -200 -14Z', lighten(c, 0.35)) + path('M-194 -16Q0 -46 194 -16V104Q0 84 -194 104Z', darken(mix(c, d, 0.4), 0.2))
      + times(13, (k) => {
        const u = (k - 6) / 6, x = Math.sin(u * 1.25) * 198, w = 7 + 13 * Math.cos(u * 1.25), top = -40 + 24 * u * u;
        return rect(x - w / 2, top, w, 96 + 20 * u * u - top, lin([darken(c, 0.2), lighten(c, 0.65), darken(c, 0.25)], 90));
      })
      + path('M-200 100Q0 78 200 100V128Q0 104 -200 128Z', lighten(c, 0.15)) + path('M-200 126Q0 104 200 126V152Q0 132 -200 152Z', darken(c, 0.15)) + '</g>' + flag(0, -142);
  },
  chart: ({ a, b, l }) => [[-150, 60, b], [-78, 116, a], [-6, 90, b], [66, 168, a], [138, 226, b]].map(([x, h, c]) =>
    rect(x - 27, 160 - h, 54, h, lin([lighten(c, 0.35), c, darken(c, 0.2)]), { rx: 8 })).join('')
    + line('M-190 162H190', l, 9) + line('M-168 48L-86 -14L-10 26L68 -74L150 -148', l, 15) + path('M178 -176L120 -164L162 -122Z', l)
    + [[-168, 48], [-86, -14], [-10, 26], [68, -74]].map(([x, y]) => circle(x, y, 15, l, { stroke: a, strokeWidth: 8 })).join('')
    + circle(-120, -120, 56, b) + path('M-120 -120V-176A56 56 0 0 1 -66 -106Z', a) + path('M-120 -120L-66 -106A56 56 0 0 1 -136 -66Z', l),
  gear: ({ a, b, l }) => gear(-46, -34, 12, 108, a, 8) + gear(106, 92, 9, 66, b, 6) + gear(118, -112, 8, 44, l, 0) + circle(-46, -34, 24, darken(a, 0.45)),
  'heart-pulse': ({ b, l, d }) => {
    const [r, g] = rgb(d), a = r > g * 2 ? '#ffd9de' : '#ef3b57', pulse = a === '#ef3b57' ? l : '#c81e3a';
    return path('M0 164C-190 44 -204 -58 -152 -118C-104 -170 -30 -150 0 -88C30 -150 104 -170 152 -118C204 -58 190 44 0 164Z', rad([lighten(a, 0.45), a, darken(a, 0.3)], 0.32, 0.25, 0.85), { filter: drop(10, 8, 0.35) })
    + path('M-132 -96q24-34 62-26q-50 14-62 70q-14-22 0-44z', '#fff', { fillOpacity: 0.45 })
    + line('M-196 14H-86L-60 -36L-24 82L18 -88L50 34L68 14H196', '#0a0b2a', 20, { strokeOpacity: 0.18, transform: 'translate(0 7)' })
      + line('M-196 14H-86L-60 -36L-24 82L18 -88L50 34L68 14H196', pulse, 15) + rect(118, -186, 22, 66, b, { rx: 6 }) + rect(96, -164, 66, 22, b, { rx: 6 });
  },
  train: ({ a, b, l }) => line('M-78 128L-178 196M78 128L178 196', '#9aa3b5', 12) + times(4, (k) => line(`M${-92 - k * 24} ${142 + k * 16}H${92 + k * 24}`, '#6b4f3a', 9 + k))
    + `<g filter="${drop(8, 8, 0.35)}">` + path('M-112 -106Q-106 -178 0 -180Q106 -178 112 -106L122 92Q122 132 82 134H-82Q-122 132 -122 92Z', lin([lighten(a, 0.35), a, darken(a, 0.3)], 60)) + '</g>'
    + path('M-86 -96Q-80 -138 0 -140Q80 -138 86 -96L90 -30Q0 -14 -90 -30Z', lin(['#dff3ff', '#5d8fbf', '#1c3557'], 30)) + path('M-76 -92Q-70 -126 -14 -130L-46 -26Q-70 -26 -80 -30Z', '#fff', { fillOpacity: 0.35 }) + line('M0 -140V-22', darken(a, 0.35), 8)
    + path('M-120 24Q0 52 120 24L122 58Q0 86 -122 58Z', b) + [-76, 76].map((x) => circle(x, 86, 24, '#2b3246') + circle(x, 86, 17, rad(['#fff', '#fff3b0', '#ffc933']))).join('')
    + rect(-34, 78, 68, 20, l, { rx: 6 }) + rect(-96, 126, 192, 20, '#39415a', { rx: 8 }) + rect(-42, -172, 84, 18, l, { rx: 7 }),
  bank: ({ a, b, d }) => {
    const c = mix('#eef2fb', a, 0.12);
    return `<g filter="${drop(8, 6, 0.3)}">` + path('M-186 -58L0 -168L186 -58Z', lin([lighten(b, 0.3), b])) + rect(-176, -58, 352, 26, lighten(c, 0.4)) + rect(-156, -32, 312, 148, darken(mix(c, d, 0.35), 0.15))
      + columns(4, -132, 132, -26, 114, 36, c) + rect(-172, 116, 344, 20, c) + rect(-192, 136, 384, 22, darken(c, 0.15)) + '</g>'
      + circle(0, -96, 31, lighten(b, 0.75)) + text('₹', 0, -78, 50, { face: 'bold', fill: darken(b, 0.55), anchor: 'middle' })
      + [0, 1, 2, 3].map((k) => oval(146, 172 - k * 20, 46, 17, '#c98a10') + oval(146, 164 - k * 20, 46, 17, rad(['#fff2b8', '#ffd24a', '#f0a81c']))).join('');
  },
  shield: ({ a, b, l }) => path('M0 -188Q78 -138 158 -140V-6Q152 116 0 186Q-152 116 -158 -6V-140Q-78 -138 0 -188Z', lin([lighten(b, 0.5), b, darken(b, 0.25)], 40), { filter: drop(10, 8, 0.35) })
    + path('M0 -156Q70 -114 132 -114V-8Q126 94 0 154Q-126 94 -132 -8V-114Q-70 -114 0 -156Z', lin([lighten(a, 0.2), a, darken(a, 0.35)], 40)) + path('M0 -156Q70 -114 132 -114V-8Q126 94 0 154Z', '#000', { fillOpacity: 0.13 })
    + path(star(5, 74, 31, 0, -18), l, { filter: drop(4, 4, 0.3) }) + line('M-72 78Q0 118 72 78', l, 11) + [-46, 0, 46].map((x) => path(star(5, 13, 6, x, x ? 62 : 74), b)).join(''),
  leaf: ({ a, b }) => line('M0 186C6 90 -8 20 0 -60', '#4d8b31', 15)
    + [[1, -30, 1, a === '#ffffff' ? '#58b947' : mix('#4fae4e', a, 0.12)], [-1, 54, 0.92, mix('#7cc95a', b, 0.12)]].map(([sx, y, s, c]) => `<g transform="translate(0 ${y}) scale(${sx * s} ${s})" filter="${drop(7, 6, 0.28)}">`
      + path('M0 26C22 -84 96 -128 184 -118C186 -22 116 56 0 26Z', lin([lighten(c, 0.4), c, darken(c, 0.25)], 40)) + line('M4 22C48 -28 104 -76 166 -106', '#fff', 6, { strokeOpacity: 0.7 })
      + line('M54 -26l10 -46M92 -58l12 -40M58 -30l52 10M98 -62l48 6', '#fff', 4, { strokeOpacity: 0.45 }) + '</g>').join('')
    + path('M0 -52C-44 -92 -40 -156 0 -190C40 -156 44 -92 0 -52Z', lin(['#d6f2a4', '#6fbf4b'], 20)) + line('M0 -60V-160', '#fff', 5, { strokeOpacity: 0.6 })
    + path('M-110 186Q0 136 110 186Z', '#8a5a34') + circle(-120, -122, 15, b) + circle(-160, -58, 9, a) + circle(136, 74, 11, b),
  pen: ({ a, b, l }) => `<g filter="${drop(8, 8, 0.3)}">` + path('M-150 -178H76L142 -112V178H-150Z', '#fff') + path('M76 -178V-112H142Z', '#cfd6ea')
    + times(6, (k) => line(`M-116 ${-116 + k * 46}H${k === 5 ? 6 : k === 0 ? 40 : 104}`, k ? '#c5cde4' : a, k ? 8 : 15)) + '</g>'
    + `<g transform="translate(76 74) rotate(42)" filter="${drop(7, 8, 0.35)}">` + rect(-30, -210, 60, 168, lin([lighten(b, 0.4), b, darken(b, 0.35)], 90), { rx: 14 }) + rect(-32, -58, 64, 24, '#d7b24a', { rx: 5 })
    + path('M-26 -34H26L30 4L0 84L-30 4Z', lin(['#fff4c9', '#e8bd4a', '#9c6e14'], 90)) + line('M0 12V78', '#5c430f', 4) + circle(0, 8, 8, '#5c430f') + rect(16, -190, 8, 96, l, { rx: 4, fillOpacity: 0.6 }) + '</g>',
  abc: ({ a, b }) => [['A', -92, 78, '#ff5a5f', -8], ['B', 88, 84, b, 7], ['C', 0, -92, a, 3]].map(([s, x, y, c, r]) => `<g transform="translate(${x} ${y}) rotate(${r})" filter="${drop(8, 8, 0.32)}">`
    + rect(-82, -82, 164, 164, lin([lighten(c, 0.3), darken(c, 0.12)], 30), { rx: 26 }) + rect(-64, -64, 128, 128, '#fff', { rx: 16 }) + text(s, 0, 44, 122, { face: 'black', fill: darken(c, 0.1), anchor: 'middle' }) + '</g>').join('')
    + path(star(5, 26, 11, -140, -120), '#ffd23f') + path(star(5, 20, 9, 146, -78), '#ffd23f'),
  calculator: ({ a, b, l }) => `<g transform="rotate(-7)" filter="${drop(10, 10, 0.35)}">` + rect(-112, -172, 224, 344, lin([lighten(a, 0.2), a, darken(a, 0.35)], 30), { rx: 30 }) + rect(-88, -146, 176, 74, lin(['#eafbe6', '#b5dcae'], 20), { rx: 12 })
    + text('3.1416', 76, -92, 48, { face: 'bold', fill: '#22402a', anchor: 'end' })
    + times(16, (k) => rect(-88 + (k % 4) * 46, -46 + Math.floor(k / 4) * 50, 38, 38, k % 4 === 3 ? b : k === 12 ? '#ff6b6b' : '#fff', { rx: 9 })) + '</g>'
    + [['÷', 162, -96, b], ['+', -166, -84, l], ['×', -170, 86, b], ['%', 160, 70, l]].map(([s, x, y, c]) => text(s, x, y, 84, { face: 'black', fill: c, anchor: 'middle' })).join(''),
  code: ({ a, b, l }) => `<g filter="${drop(10, 10, 0.35)}">` + rect(-184, -142, 368, 262, '#171a35', { rx: 22 }) + path('M-184 -98V-120Q-184 -142 -162 -142H162Q184 -142 184 -120V-98Z', '#2c3160') + '</g>'
    + ['#ff5f57', '#febc2e', '#28c840'].map((c, k) => circle(-156 + k * 28, -120, 8, c)).join('')
    + [[-150, -64, 90, a], [-48, -64, 60, '#7dd3fc'], [-118, -30, 130, l], [-118, 4, 70, b], [-36, 4, 96, '#a7f3d0'], [-118, 38, 110, l], [-150, 72, 54, a]].map(([x, y, w, c]) => rect(x, y - 7, w, 14, c, { rx: 7 })).join('')
    + circle(118, 104, 72, lin([lighten(b, 0.25), darken(b, 0.15)], 30), { filter: drop(7, 6, 0.35) }) + line('M96 78L68 104L96 130M140 78L168 104L140 130M126 66L110 142', '#fff', 13),
  tree: ({ a, b }) => circle(92, -104, 60, rad(['#fffbe0', '#ffe58a', '#ffd24a'])) + path('M-200 150Q-90 78 30 130T200 118V190H-200Z', mix('#5fae5a', a, 0.15)) + path('M-200 172Q0 120 200 164V190H-200Z', mix('#3f8f4a', a, 0.15))
    + path('M-52 146C-36 90 -40 60 -46 20L-14 34L10 4C2 60 6 100 24 146Z', lin(['#9c6b43', '#5e3b22'], 90))
    + [[-96, -14, 62], [28, -22, 66], [-34, -80, 82], [-92, -84, 50], [34, -92, 54]].map(([x, y, r]) => circle(x, y, r, rad(['#b9e58a', '#5fb457', '#2f7d3f'], 0.35, 0.3, 0.8))).join('')
    + [[-90, -40], [-20, -96], [34, -36], [-46, -26], [10, -124]].map(([x, y]) => circle(x, y, 11, b)).join('') + line('M120 6q12-14 24 0q12-14 24 0M146 -30q8-10 16 0q8-10 16 0', '#47506b', 5),
  rocket: ({ a, b, l }) => `<g transform="rotate(34)">` + path('M-34 118Q0 216 34 118Q18 140 0 134Q-18 140 -34 118Z', '#ffb020') + path('M-20 118Q0 176 20 118Z', '#fff0a8')
    + path('M-54 38Q-116 78 -106 142L-42 106ZM54 38Q116 78 106 142L42 106Z', lin([lighten(b, 0.2), darken(b, 0.2)])) + path('M0 -196C68 -130 74 -20 46 112H-46C-74 -20 -68 -130 0 -196Z', lin(['#ffffff', '#eef1fb', '#aab3cf'], 90), { filter: drop(8, 8, 0.3) })
    + path('M0 -196C30 -166 48 -132 56 -96H-56C-48 -132 -30 -166 0 -196Z', a) + circle(0, -34, 33, darken(a, 0.2)) + circle(0, -34, 23, rad(['#e6fbff', '#74cdf4', '#2374ab'], 0.35, 0.3)) + rect(-46, 92, 92, 24, darken(a, 0.1), { rx: 6 }) + '</g>'
    + [[-140, -110, 15], [150, 60, 13], [-90, -170, 9], [-170, 20, 8], [150, -150, 8]].map(([x, y, r]) => path(star(4, r * 1.6, r * 0.5, x, y), l)).join(''),
  music: ({ a, b, l }) => times(5, (k) => line(`M-196 ${-76 + k * 34}Q-60 ${-120 + k * 34} 40 ${-66 + k * 34}T196 ${-84 + k * 34}`, l, 5, { strokeOpacity: 0.6 }))
    + `<g filter="${drop(7, 7, 0.35)}">` + line('M-56 92V-116L88 -148V56', a, 19) + path('M-65 -124L97 -160V-108L-65 -72Z', a) + oval(-88, 98, 44, 32, a, { transform: 'rotate(-18 -88 98)' }) + oval(56, 62, 44, 32, a, { transform: 'rotate(-18 56 62)' }) + '</g>'
    + `<g filter="${drop(5, 5, 0.3)}">` + line('M156 130V20q8 34 34 44', b, 11) + oval(138, 134, 25, 18, b, { transform: 'rotate(-18 138 134)' }) + '</g>',
  none: ({ a, b, l }) => [176, 132, 90, 50].map((r, k) => circle(0, 0, r, [a, l, b, l][k], { fillOpacity: [0.35, 0.3, 0.7, 0.95][k] })).join(''),
};

/** Draws a motif centred on (x, y), `size` wide. `pal` is { a: accent, b: second, l: light, d: dark }. */
export function motif(name, pal, x, y, size, o = '') {
  return `<g transform="translate(${x} ${y}) scale(${size / 400})" ${o}>${(SCENES[name] ?? SCENES.none)(pal)}</g>`;
}
