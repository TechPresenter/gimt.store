/** Eight cover layouts, all drawn on a 900 x 1240 canvas. */
import { art, circle, clip, drop, line, lin, oval, path, rad, rect, star, times } from './svg.mjs';
import { INK, contrast, darken, lighten, luminance, mix, onColor, readable } from './color.mjs';
import { motif } from './motifs.mjs';
import { fitTitle, measure, text } from './text.mjs';

export const CW = 900, CH = 1240;
const M = 76;

/** Fitted title. The line with a number, or else the last one, takes the accent colour. */
function title(lines, x, y, w, h, { fill, accent, anchor = 'start', maxSize, ...fit }) {
  const brief = lines.join(' ').length <= 9 ? 1.6 : 1, t = fitTitle(lines, { w, h, maxSize: maxSize * brief, ...fit }), dy = fit.valign === 'middle' ? (h - t.height) / 2 : 0;
  const numeric = t.lines.findIndex((l) => /\d/.test(l.s)), hot = t.lines.length < 2 ? -1 : numeric >= 0 ? numeric : t.lines.length - 1;
  return {
    svg: t.lines.map((l, k) => text(l.s, x, y + dy + l.y, l.size, { face: fit.face ?? 'black', fill: k === hot ? accent : fill, anchor, max: w })).join(''),
    bottom: y + dy + t.height,
  };
}

const mark = (x, y, c, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})">` + path('M0 -16C-14 -28 -34 -28 -46 -22V20C-34 14 -14 14 0 26C14 14 34 14 46 20V-22C34 -28 14 -28 0 -16Z', c) + line('M0 -14V24', c === '#ffffff' ? '#00000055' : '#ffffffaa', 4) + '</g>';

const pill = (s, x, y, size, bg, fg, anchor = 'start', max = 700) => {
  const w = Math.min(max, measure(s, 'bold') * size + size * 1.3), left = anchor === 'middle' ? x - w / 2 : anchor === 'end' ? x - w : x;
  return rect(left, y, w, size * 1.7, bg, { rx: size * 0.42 }) + text(s, left + w / 2, y + size * 1.2, size, { fill: fg, anchor: 'middle', max: w - size });
};
const burst = (s, x, y, r, bg, fg) => path(star(18, r, r * 0.86, x, y), bg, { filter: drop(6, 5, 0.3) }) + circle(x, y, r * 0.74, 'none', { stroke: fg, strokeWidth: 3, strokeOpacity: 0.5 })
  + text(s, x, y + r * 0.17, r * 0.52, { face: 'black', fill: fg, anchor: 'middle', max: r * 1.3 });

const palette = (c1, c2) => ({ a: c2, b: shiftedPartner(c1, c2), l: '#ffffff', d: darken(c1, 0.5) });
/** Third colour for motifs: a bright tint of the main colour, so scenes stay inside the cover's palette. */
const shiftedPartner = (c1, c2) => {
  const t = lighten(c1, 0.45);
  return contrast(t, c2) > 1.25 ? t : lighten(c1, 0.7);
};
/** Second title colour. Darkening the accent for a mid-tone cover would turn it olive, so white takes over there. */
const accentOn = (accent, bg) => {
  if (onColor(bg) === '#ffffff') return readable(accent, bg);
  return contrast(bg, '#ffffff') >= 1.8 ? '#ffffff' : darken(bg, 0.72);
};
/** Bright mid-tones are deepened a little until white type reads on them. */
const deepen = (c) => {
  if (contrast(c, '#ffffff') < 2.4) return c;
  let out = c;
  for (let t = 0.04; contrast(out, '#ffffff') < 3.1; t += 0.04) out = darken(c, t);
  return out;
};
const muted = (bg) => (onColor(bg) === '#ffffff' ? '#ffffffd9' : '#14163acc');

function bands({ title: t, sub, author, badge, m, c1, c2 }) {
  const top = lighten(c1, 0.08), deep = darken(c1, 0.55), on = onColor(c1), hot = accentOn(c2, c1);
  const h = title(t, M, sub ? 150 : 110, 750, 420, { fill: on, accent: hot, maxSize: 176 });
  return rect(0, 0, CW, CH, lin([top, c1, darken(c1, 0.35)], 12))
    + times(9, (k) => path(`M${CW} ${-200 + k * 120}L-100 ${520 + k * 120}V${560 + k * 120}L${CW} ${-150 + k * 120}Z`, '#fff', { fillOpacity: 0.035 }))
    + (sub ? text(sub, M, 118, 46, { face: 'semi', fill: muted(c1), max: 740 }) : '') + h.svg
    + path('M0 900Q240 700 520 806T900 690V1240H0Z', lin([lighten(c2, 0.25), c2, darken(c2, 0.2)], 90))
    + path('M0 948Q240 752 520 856T900 744V1240H0Z', lin([darken(c1, 0.3), deep], 30))
    + path('M0 1106Q300 1010 560 1066T900 1000V1016Q740 1100 560 1086T0 1128Z', c2)
    + circle(262, 906, 214, '#00000030') + circle(262, 896, 212, lin([lighten(c2, 0.35), c2, darken(c2, 0.3)], 40)) + circle(262, 896, 194, rad([lighten(c1, 0.35), c1, darken(c1, 0.45)], 0.4, 0.35, 0.75))
    + motif(m, palette(c1, c2), 262, 896, 288)
    + (badge ? burst(badge, 764, 822, 104, c2, onColor(c2)) : '')
    + (author ? text(author, 834, 1166, 40, { face: 'bold', fill: '#fff', anchor: 'end', max: 620 }) : '') + mark(112, 1160, '#ffffff', 0.95);
}

function waves({ title: t, sub, author, badge, m, c1, c2 }) {
  const on = onColor(c1), hot = accentOn(c2, c1), cx = CW / 2;
  const h = title(t, cx, 128, 756, sub ? 344 : 410, { fill: on, accent: hot, anchor: 'middle', maxSize: 168 });
  const wave = (y, a, ph) => `M0 ${y}${times(3, (k) => `Q${150 + k * 300} ${y + (k % 2 ? a : -a) * ph} ${300 + k * 300} ${y}`)}V${CH}H0Z`;
  return rect(0, 0, CW, CH, lin([darken(c1, 0.28), c1, lighten(c1, 0.32)]))
    + times(48, (k) => circle(60 + (k % 12) * 71, 590 + Math.floor(k / 12) * 42, 4, '#fff', { fillOpacity: 0.16 })) + h.svg
    + (sub ? text(sub, cx, h.bottom + 66, 46, { face: 'semi', fill: muted(c1), anchor: 'middle', max: 740 }) : '')
    + circle(cx, 780, 236, '#ffffff', { fillOpacity: 0.16 }) + circle(cx, 780, 196, '#ffffff', { fillOpacity: 0.16 }) + path(wave(880, 74, 1), lighten(c2, 0.35))
    + motif(m, palette(c1, c2), cx, 778, 350) + path(wave(964, 70, -1), c2) + path(wave(1024, 60, 1), darken(c1, 0.18)) + path(wave(1092, 44, -1), darken(c1, 0.5))
    + (badge ? pill(badge, 836, 992, 52, '#fff', darken(c1, 0.2), 'end') : '')
    + (author ? text(author, M, 1184, 40, { face: 'bold', fill: '#fff', max: 590 }) : '') + mark(790, 1168, '#ffffff');
}

function panel({ title: t, sub, author, badge, m, c1, c2 }) {
  const on = onColor(c1), hot = accentOn(c2, c1), warm = mix(c2, '#ffe9c4', 0.55), cx = CW / 2;
  const h = title(t, cx, 104, 764, sub ? 372 : 440, { fill: on, accent: hot, anchor: 'middle', maxSize: 184 });
  const arc = (y) => `M0 ${y + 64}Q${cx} ${y - 64} ${CW} ${y + 64}`;
  return rect(0, 0, CW, CH, lin([c1, darken(c1, 0.3)])) + h.svg
    + (sub ? text(sub, cx, h.bottom + 64, 46, { face: 'semi', fill: muted(c1), anchor: 'middle', max: 750 }) : '')
    + path(`${arc(640)}V${CH}H0Z`, lin([mix(c1, warm, 0.55), warm, '#fff6e2']))
    + circle(cx, 812, 300, rad([['#ffffff', 0.95], ['#fff7dc', 0.5], ['#fff7dc', 0]], 0.5, 0.5, 0.5)) + times(5, (k) => oval(120 + k * 178, 748 + (k % 2) * 40, 74, 15, '#fff', { fillOpacity: 0.5 }))
    + path('M0 1010L120 930L230 990L360 900L500 984L640 912L770 990L900 930V1240H0Z', mix(c1, warm, 0.62), { fillOpacity: 0.75 })
    + path('M0 1052Q200 980 460 1034T900 1016V1240H0Z', mix('#6fae62', c1, 0.25))
    + motif(m, palette(c1, c2), cx, 868, 420)
    + path('M0 1112Q240 1060 480 1096T900 1080V1240H0Z', darken(c1, 0.28)) + line(arc(640), c2, 17) + line(arc(660), '#ffffff', 5)
    + (badge ? burst(badge, 762, 676, 98, c2, onColor(c2)) : '')
    + (author ? text(author, cx, 1184, 42, { face: 'bold', fill: '#fff', anchor: 'middle', max: 600 }) : '') + mark(820, 1178, '#ffffff', 0.85);
}

function geometric({ title: t, sub, author, badge, m, c1, c2 }) {
  const ink = readable(darken(c1, 0.15), '#ffffff', 5), hot = readable(c2, '#ffffff', 3.4), T = 225;
  const h = title(t, M, 196, 750, sub ? 330 : 400, { fill: ink, accent: hot, maxSize: 160 });
  const tones = [c1, c2, lighten(c1, 0.72), darken(c1, 0.35), lighten(c2, 0.55)];
  const tile = (col, row, kind, a, b) => `<g transform="translate(${col * T} ${640 + row * T})">` + rect(0, 0, T + 1, T + 1, tones[a])
    + [path(`M0 0H${T}A${T} ${T} 0 0 1 0 ${T}Z`, tones[b]), path(`M0 ${T}L${T} 0V${T}Z`, tones[b]), circle(T / 2, T / 2, T * 0.34, tones[b]),
      path(`M${T} ${T}H0A${T} ${T} 0 0 1 ${T} 0Z`, tones[b]), path(`M0 0L${T / 2} ${T / 2}L0 ${T}ZM${T / 2} 0L${T} ${T / 2}L${T / 2} ${T}Z`, tones[b])][kind] + '</g>';
  return rect(0, 0, CW, CH, '#ffffff') + rect(0, 0, CW, 96, c1) + rect(0, 96, CW, 14, c2) + mark(112, 48, onColor(c1) === '#ffffff' ? '#ffffff' : INK, 0.85)
    + (badge ? pill(badge, 838, 22, 38, onColor(c1), c1, 'end') : '') + h.svg + (sub ? text(sub, M, h.bottom + 62, 45, { face: 'semi', fill: '#4a4b68', max: 740 }) : '')
    + tile(0, 0, 0, 2, 0) + tile(3, 0, 1, 1, 3) + tile(0, 1, 4, 4, 1) + tile(3, 1, 3, 2, 0) + tile(0, 2, 1, 3, 2) + tile(1, 2, 0, 1, 4) + tile(2, 2, 2, 0, 1) + tile(3, 2, 3, 4, 3)
    + rect(T, 640, T * 2, T * 2, lin([lighten(c1, 0.1), darken(c1, 0.3)], 30)) + motif(m, palette(c1, c2), T * 2, 640 + T, 366)
    + rect(0, 1130, CW, 110, darken(c1, 0.4)) + (author ? text(author, CW / 2, 1200, 42, { face: 'bold', fill: '#fff', anchor: 'middle', max: 760 }) : mark(CW / 2, 1184, '#ffffff'));
}

function diagonal({ title: t, sub, author, badge, m, c1, c2 }) {
  const on = onColor(c1), hot = accentOn(c2, c1);
  const h = title(t, M, 106, 720, 430, { fill: on, accent: hot, maxSize: 178 });
  const tilt = (Math.atan2(-300, 900) * 180) / Math.PI, soft = luminance(c2) > 0.35 ? darken(c2, 0.12) : c2;
  return rect(0, 0, CW, CH, lin([lighten(c1, 0.12), c1, darken(c1, 0.25)], 30)) + path('M900 0V470L560 0Z', '#fff', { fillOpacity: 0.07 }) + path('M900 0V250L720 0Z', '#fff', { fillOpacity: 0.09 }) + h.svg
    + path(`M0 900L900 600V${CH}H0Z`, lin([lighten(c2, 0.35), c2, soft], 40)) + path('M0 1240V1130L900 830V1240Z', '#fff', { fillOpacity: 0.18 }) + path('M260 1240L900 1026V1240Z', '#fff', { fillOpacity: 0.16 })
    + circle(610, 942, 214, '#fff', { fillOpacity: 0.32 }) + motif(m, { ...palette(c1, c2), a: c1, b: lighten(c1, 0.4) }, 610, 942, 372)
    + path('M0 834L900 534V626L0 926Z', darken(c1, 0.45), { filter: drop(8, 6, 0.3) }) + path('M0 926L900 626V638L0 938Z', '#fff')
    + (sub ? `<g transform="translate(${M} 855) rotate(${tilt})">${text(sub, 0, 17, 46, { face: 'bold', fill: '#fff', max: 780 })}</g>` : '')
    + (badge ? burst(badge, 178, 1050, 100, darken(c1, 0.1), onColor(darken(c1, 0.1))) : '') + mark(794, 62, on === '#ffffff' ? '#ffffff' : INK, 0.8)
    + (author ? pill(author, badge ? 836 : M, 1150, 34, '#fff', darken(c1, 0.3), badge ? 'end' : 'start', 520) : '');
}

function ribbon({ title: t, sub, author, badge, m, c1, c2 }) {
  const cx = CW / 2, on = onColor(c1), hot = accentOn(c2, c1), y = 806;
  const h = title(t, cx, 104, 756, 390, { fill: on, accent: hot, anchor: 'middle', maxSize: 172 });
  const rays = clip(rect(0, 0, CW, CH, '#000'));
  return rect(0, 0, CW, CH, rad([lighten(c1, 0.28), c1, darken(c1, 0.42)], 0.5, 0.62, 0.75))
    + `<g clip-path="${rays}">${times(24, (k) => path(`M${cx} ${y}L${cx + 1200 * Math.cos((k * 15 * Math.PI) / 180)} ${y + 1200 * Math.sin((k * 15 * Math.PI) / 180)}L${cx + 1200 * Math.cos(((k * 15 + 7.5) * Math.PI) / 180)} ${y + 1200 * Math.sin(((k * 15 + 7.5) * Math.PI) / 180)}Z`, '#fff', { fillOpacity: 0.06 }))}</g>`
    + rect(34, 34, CW - 68, CH - 68, 'none', { stroke: c2, strokeWidth: 6, rx: 20 }) + h.svg
    + circle(cx, y, 256, lin([lighten(c2, 0.45), c2, darken(c2, 0.25)], 40), { filter: drop(14, 12, 0.4) }) + circle(cx, y, 232, '#fff') + circle(cx, y, 216, rad([lighten(c1, 0.75), lighten(c1, 0.42)], 0.5, 0.4, 0.7))
    + motif(m, { ...palette(c1, c2), a: contrast(c2, lighten(c1, 0.6)) > 1.6 ? c2 : c1, b: c1 }, cx, y - 26, 308)
    + (sub ? path(`M66 966L132 1000L66 1064H210V966ZM834 966L768 1000L834 1064H690V966Z`, darken(c2, 0.35)) + path(`M126 936H774V1030H126Z`, lin([lighten(c2, 0.2), c2, darken(c2, 0.12)]), { filter: drop(8, 6, 0.35) }) + text(sub, cx, 1000, 48, { face: 'bold', fill: onColor(c2), anchor: 'middle', max: 600 }) : '')
    + (badge ? burst(badge, 752, 624, 94, '#fff', darken(c1, 0.15)) : '')
    + (author ? text(author, cx, 1150, 42, { face: 'bold', fill: on, anchor: 'middle', max: 640 }) : mark(cx, 1140, on === '#ffffff' ? '#ffffff' : INK));
}

function academic({ title: t, sub, author, badge, m, c1, c2 }) {
  const paper = '#fbf8f1', ink = readable(darken(c1, 0.2), paper, 6), cx = CW / 2 + 30;
  const h = title(t, 156, 158, 660, 330, { fill: ink, accent: ink, face: 'serif', maxSize: 140, swell: 1.15 });
  return rect(0, 0, CW, CH, paper) + rect(0, 0, 92, CH, lin([c1, darken(c1, 0.3)])) + rect(92, 0, 12, CH, c2)
    + line('M156 104H816', ink, 4) + h.svg + line(`M156 ${h.bottom + 34}H296`, c2, 11) + (sub ? text(sub, 156, h.bottom + 104, 46, { face: 'semi', fill: '#4a4b68', max: 660 }) : '')
    + rect(156, 656, 660, 390, rad([lighten(c1, 0.8), lighten(c1, 0.55)], 0.5, 0.45, 0.7)) + times(12, (k) => line(`M${156 + k * 60} 656V1046`, c1, 2, { strokeOpacity: 0.12 })) + times(6, (k) => line(`M156 ${686 + k * 64}H816`, c1, 2, { strokeOpacity: 0.12 }))
    + motif(m, { a: c1, b: c2, l: '#ffffff', d: darken(c1, 0.5) }, cx + 6, 851, 348) + rect(156, 1046, 660, 12, c1)
    + (author ? text(author, 156, 1140, 44, { face: 'serif', fill: ink, max: 480 }) : '') + (badge ? pill(badge, 816, 1094, 44, c1, onColor(c1), 'end') : mark(764, 1128, ink));
}

function poster({ title: t, sub, author, badge, m, c1, c2 }) {
  const on = onColor(c1), hot = accentOn(c2, c1);
  const h = title(t, M, 196, 760, 660, { fill: on, accent: hot, face: 'poster', maxSize: 320, lead: 1.12, swell: 1.9, valign: 'middle' });
  return rect(0, 0, CW, CH, c1) + `<g opacity="0.2">${motif(m, { a: '#ffffff', b: lighten(c1, 0.5), l: '#ffffff', d: darken(c1, 0.3) }, 640, 640, 760)}</g>`
    + rect(0, 0, CW, CH, lin([[c1, 0.1], [darken(c1, 0.3), 0.55]])) + rect(M, 92, 96, 18, c2) + (badge ? pill(badge, 836, 72, 50, c2, onColor(c2), 'end') : '') + h.svg
    + rect(0, 940, CW, 300, c2) + rect(0, 940, CW, 12, '#fff')
    + (sub ? text(sub, M, 1030, 52, { face: 'bold', fill: onColor(c2), max: 540 }) : '') + (author ? text(author, M, sub ? 1100 : 1060, 40, { face: 'semi', fill: onColor(c2), max: 520 }) : '')
    + mark(122, 1174, onColor(c2) === '#ffffff' ? '#ffffff' : INK, 0.9) + circle(738, 1068, 118, '#fff') + motif(m, { a: c1, b: c2, l: lighten(c1, 0.75), d: darken(c1, 0.5) }, 738, 1068, 168);
}

const LAYOUTS = [bands, waves, panel, geometric, diagonal, ribbon, academic, poster];

/** Texture with the printed front cover for a book-like product. */
export function cover(a) {
  const lines = (Array.isArray(a.title) ? a.title : [a.title]).map((s) => String(s ?? '').trim()).filter(Boolean);
  const badge = String(a.badge ?? ''), repeated = lines.some((l) => l.split(/\s+/).includes(badge));
  const spec = { sub: a.sub, author: a.author, badge: repeated ? '' : badge, m: a.motif ?? 'none', c1: deepen(a.c1), c2: a.c2, title: lines.length ? lines : [a.name || 'Book'] };
  return art(CW, CH, () => LAYOUTS[((a.style ?? 1) - 1 + LAYOUTS.length) % LAYOUTS.length](spec));
}
/** Colours the spine and back should take so that they continue the printed front. */
export const jacket = (a) => ((a.style ?? 1) === 4 || a.style === 7 ? deepen(a.c1) : darken(deepen(a.c1), 0.06));
