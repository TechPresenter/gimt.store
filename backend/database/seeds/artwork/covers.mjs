/** Blog covers: flat drawings in the brand colours, without text apart from a few figures. */
const C = { deep: '#2E1A8C', brand: '#5B14D6', mid: '#7C3AED', light: '#C4A7FB', pale: '#F3EEFE', sun: '#FFDA45', gold: '#F9CB1C', rose: '#E11D48', mint: '#12A150', sky: '#38BDF8', ink: '#10112E', wood: '#D9A05B' };

const rect = (x, y, w, h, fill, r = 0, more = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" ${more}/>`;
const circle = (x, y, r, fill, more = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${more}/>`;
const path = (d, fill = 'none', more = '') => `<path d="${d}" fill="${fill}" ${more}/>`;
const line = (d, color, width) => path(d, 'none', `stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"`);
const group = (x, y, content, turn = 0, scale = 1) => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${scale})">${content}</g>`;
const text = (x, y, size, value, fill = C.ink, anchor = 'middle') => `<text x="${x}" y="${y}" font-family="Poppins, Segoe UI, Arial, sans-serif" font-weight="700" font-size="${size}" fill="${fill}" text-anchor="${anchor}">${value}</text>`;
const shadow = (x, y, rx, ry = 16) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${C.ink}" opacity=".16"/>`;
const tick = (x, y, size, color = C.mint) => line(`M${x} ${y}l${size * 0.35} ${size * 0.35} ${size * 0.65}-${size * 0.75}`, color, size * 0.22);
const each = (list, draw) => list.map(draw).join('');
const range = (n) => Array.from({ length: n }, (_, i) => i);

const pencil = (length, color) => rect(0, -12, length, 24, color) + rect(0, -4, length, 8, '#fff', 0, 'opacity=".28"') + rect(-34, -12, 24, 24, '#F9A8C0', 6) + rect(-14, -12, 16, 24, '#CBD5E1')
  + path(`M${length} -12l40 12-40 12z`, '#F6D7A8') + path(`M${length + 27} -4l13 4-13 4z`, C.ink);
const clock = (r) => circle(0, 0, r, '#fff') + circle(0, 0, r - 5, 'none', `stroke="${C.brand}" stroke-width="10"`)
  + each(range(12), (i) => `<g transform="rotate(${i * 30})">${rect(-2.5, -r + 18, 5, i % 3 ? 8 : 15, C.deep, 2)}</g>`) + line(`M0 0V${-r * 0.55}M0 0L${r * 0.38} ${r * 0.2}`, C.ink, 8) + circle(0, 0, 8, C.rose);
const book = (w, h, color, band = C.sun) => rect(0, 0, w, h, color, 9) + rect(w - 26, 8, 26, h - 16, '#FFF9EC', 3) + each(range(3), (i) => rect(w - 24, 13 + i * ((h - 26) / 2.6), 24, 2, '#E4D9C0')) + rect(40, 0, 14, h, band) + rect(70, h / 2 - 5, w * 0.36, 10, '#fff', 5, 'opacity=".75"');
const sheet = (w, h) => rect(8, 10, w, h, C.ink, 14, 'opacity=".12"') + rect(0, 0, w, h, '#fff', 14);
const calendar = (w, h, head) => sheet(w, h) + path(`M0 14a14 14 0 0 1 14-14h${w - 28}a14 14 0 0 1 14 14v52H0z`, head) + each([0.25, 0.75], (at) => rect(w * at - 7, -20, 14, 44, C.ink, 7));

const scenes = {
  'study-timetable-you-will-follow': [['#EFE7FF', '#CDB6FD'], () => group(300, 130, calendar(480, 400, C.brand)
      + each(range(6), (col) => each(range(4), (row) => {
        const filled = (col * 3 + row * 5) % 4;
        return rect(28 + col * 72, 92 + row * 74, 62, 60, [C.pale, '#FFF1BF', '#DDF7E8', '#FBE1EA'][filled], 10) + (filled === 2 ? tick(28 + col * 72 + 18, 92 + row * 74 + 32, 28) : filled ? rect(42 + col * 72, 118 + row * 74, 34, 8, [C.light, C.gold, C.mint, C.rose][filled], 4) : '');
      })))
    + group(870, 230, clock(105)) + shadow(900, 556, 150) + group(770, 520, pencil(220, C.gold), -6)],
  'ssc-banking-railway-quant-reasoning-plan': [['#FFF3C4', '#FFD75E'], () => shadow(420, 574, 170) + group(280, 120, rect(0, 0, 280, 440, C.deep, 28) + rect(24, 26, 232, 88, '#D8F3E3', 12) + text(238, 90, 56, '37.5%', C.deep, 'end')
      + each(range(4), (row) => each(range(4), (col) => rect(24 + col * 60, 138 + row * 70, 52, 56, col === 3 ? C.gold : row === 0 ? C.mid : '#fff', 12))), -5)
    + shadow(810, 560, 230) + each([[640, 120, C.light], [730, 190, C.mid], [820, 270, C.brand], [910, 360, C.rose]], ([x, h, color]) => rect(x, 550 - h, 70, h, color, 12))
    + line('M650 390L770 310 860 240 985 140', C.ink, 10) + path('M1000 122l-44 10 32 32z', C.ink) + each([[650, 390], [770, 310], [860, 240]], ([x, y]) => circle(x, y, 13, '#fff', `stroke="${C.ink}" stroke-width="7"`))],
  'ncert-books-for-upsc-prelims': [['#E3EDFF', '#B9CDFB'], () => group(690, 150, path('M0 130L180 30 360 130z', '#fff') + circle(180, 92, 18, C.gold) + rect(0, 130, 360, 24, '#fff', 4) + each(range(5), (i) => rect(24 + i * 72, 162, 30, 190, '#fff', 4) + rect(16 + i * 72, 154, 46, 14, C.pale, 4)) + rect(-14, 352, 388, 24, '#fff', 4) + rect(-34, 376, 428, 26, C.pale, 4))
    + shadow(400, 562, 250) + each([[190, 490, 420, 68, C.brand], [225, 426, 370, 64, C.rose], [175, 364, 400, 62, C.mint], [240, 304, 340, 60, C.gold], [205, 240, 370, 64, C.deep]], ([x, y, w, h, color], i) => group(x, y, book(w, h, color, i === 3 ? C.brand : C.sun)))
    + group(330, 214, rect(0, 0, 150, 18, C.ink, 6) + path('M-34 -14L75 -52 184 -14 75 22z', C.ink) + line('M160 -10v44', C.gold, 6) + circle(160, 40, 9, C.gold), -3)],
  'last-30-days-before-board-exams': [['#FFE4EC', '#FBB6CB'], () => group(210, 140, calendar(360, 370, C.rose) + text(180, 270, 190, '30', C.ink) + each(range(6), (i) => rect(54 + i * 44, 308, 30, 12, i < 4 ? C.rose : '#E5E7EB', 6)), -5)
    + group(640, 110, sheet(360, 450) + rect(36, 40, 180, 18, C.brand, 9) + rect(36, 72, 120, 10, '#D6D3E8', 5) + each(range(5), (i) => rect(36, 122 + i * 60, 34, 34, i < 4 ? '#DDF7E8' : C.pale, 9) + (i < 4 ? tick(43, 139 + i * 60, 22) : '') + rect(88, 126 + i * 60, [220, 190, 230, 160, 200][i], 11, '#D6D3E8', 5) + rect(88, 145 + i * 60, [150, 170, 120, 190, 110][i], 9, '#EAE8F5', 4)), 4)
    + group(900, 560, pencil(200, C.brand), -48)],
  'stationery-that-lasts-the-school-year': [['#DDF7E8', '#9FE3BF'], () => shadow(600, 574, 400) + group(330, 0, group(40, 330, pencil(200, C.gold), -100) + group(100, 330, pencil(250, C.rose), -92) + group(160, 330, pencil(215, C.brand), -84) + group(208, 330, pencil(170, C.sky), -74)
      + path('M-10 320h260l-22 240a18 18 0 0 1-18 16H30a18 18 0 0 1-18-16z', C.deep) + path('M-4 380h248l-5 54H1z', C.gold) + rect(-20, 306, 280, 30, C.brand, 12))
    + group(680, 236, rect(0, 0, 270, 330, C.brand, 16) + rect(0, 0, 44, 330, C.deep, 16) + rect(82, 60, 152, 78, '#fff', 10) + rect(98, 82, 96, 10, C.light, 5) + rect(98, 104, 70, 10, C.pale, 5) + each(range(7), (i) => rect(-14, 28 + i * 42, 34, 12, '#CBD5E1', 6)), 5)
    + group(180, 520, rect(0, 0, 210, 48, C.gold, 8) + each(range(13), (i) => rect(12 + i * 15, 0, 3, i % 2 ? 14 : 24, C.ink)), -8) + group(966, 520, rect(0, 0, 100, 52, '#fff', 12) + rect(0, 0, 48, 52, C.rose, 12), 8)],
  'stem-experiments-at-home': [['#DDF1FF', '#9AD5FA'], () => shadow(430, 574, 190) + group(430, 130, path('M-44 0h88M-32 0v150L-150 390a36 36 0 0 0 32 54h236a36 36 0 0 0 32-54L32 150V0', '#fff', `fill-opacity=".75" stroke="${C.deep}" stroke-width="12" stroke-linejoin="round" stroke-linecap="round"`)
      + path('M-88 278c40-22 62 18 100 4 26-10 50-12 72-2l56 114a28 28 0 0 1-25 42h-230a28 28 0 0 1-25-42z', C.mid) + each([[-50, 350, 15], [10, 320, 10], [50, 380, 18], [-10, 400, 9], [-4, 210, 11], [12, 150, 7]], ([x, y, r]) => circle(x, y, r, '#fff', 'opacity=".75"')) + circle(-20, -46, 20, C.light) + circle(30, -84, 13, C.gold))
    + shadow(830, 574, 210) + group(690, 190, path('M0 130a100 100 0 0 1 200 0v70h-62v-70a38 38 0 0 0-76 0v70H0z', C.rose) + rect(0, 164, 62, 42, '#E2E8F0') + rect(138, 164, 62, 42, '#E2E8F0') + line('M18 236v26M44 236v18M156 236v18M182 236v26', C.ink, 6))
    + group(960, 220, circle(0, 0, 66, C.sun) + path('M-30 54h60v34a12 12 0 0 1-12 12h-36a12 12 0 0 1-12-12z', '#94A3B8') + line('M-18 8l18 18 18-18M0 26v26', C.deep, 6) + each(range(5), (i) => `<g transform="rotate(${-90 + i * 45})">${line('M0 -88v-22', C.gold, 9)}</g>`))
    + group(700, 500, rect(0, 0, 300, 68, C.brand, 14) + rect(300, 18, 18, 32, '#94A3B8', 4) + text(40, 50, 46, '−', '#fff') + text(262, 50, 46, '+', '#fff') + path('M160 8l-28 32h22l-10 22 32-34h-24z', C.sun))],
  'how-to-choose-a-school-bag': [['#FFEBD6', '#FFC58F'], () => shadow(600, 582, 260) + group(420, 90, line('M120 40C120-20 240-20 240 40', C.ink, 20) + path('M20 180C20 70 90 30 180 30s160 40 160 150v250a44 44 0 0 1-44 44H64a44 44 0 0 1-44-44z', C.brand) + rect(-34, 270, 70, 170, C.deep, 26) + rect(324, 270, 70, 170, C.deep, 26)
      + path('M62 200C62 110 110 74 180 74s118 36 118 126z', C.mid) + line('M62 200h236', C.ink, 8) + rect(168, 196, 14, 40, C.sun, 6) + rect(62, 268, 236, 160, C.mid, 26) + line('M82 310h196', C.ink, 7) + rect(230, 306, 13, 34, C.sun, 6) + rect(94, 100, 172, 10, '#fff', 5, 'opacity=".5"') + circle(130, 378, 22, C.sun) + line('M120 379l8 8 14-16', C.deep, 6))
    + group(190, 210, circle(70, 70, 70, '#fff') + line('M40 70h60M56 52L38 70l18 18M84 52l18 18-18 18', C.brand, 10)) + group(170, 410, rect(0, 0, 160, 120, C.rose, 18) + rect(0, 34, 160, 14, '#fff', 0, 'opacity=".35"') + rect(62, 26, 36, 30, C.sun, 8))
    + group(900, 180, circle(70, 70, 70, '#fff') + path('M34 104l10-54h52l10 54z', C.brand) + circle(70, 40, 13, 'none', `stroke="${C.brand}" stroke-width="8"`) + text(70, 94, 30, 'kg', '#fff')) + group(910, 390, rect(20, 0, 64, 26, C.ink, 8) + rect(0, 22, 104, 170, C.sky, 26) + rect(0, 80, 104, 44, '#fff', 0, 'opacity=".6"'))],
  'ebook-or-printed-book': [['#E9E0FF', '#B99BFB'], () => shadow(370, 568, 230) + group(150, 210, path('M0 30C70-10 160-6 220 34v300C160 296 70 292 0 330z', '#fff') + path('M440 30C370-10 280-6 220 34v300c60-38 150-42 220-4z', '#FFF9EC') + path('M-18 46v306c84-34 176-30 238 8 62-38 154-42 238-8V46h-18v284c-70-38-160-34-220 4-60-38-150-42-220-4V46z', C.rose)
      + each(range(6), (i) => line(`M34 ${84 + i * 38}q80-28 152 6`, '#D6D3E8', 8) + line(`M406 ${84 + i * 38}q-80-28-152 6`, '#E5DCC8', 8)) + path('M330 6h34v96l-17-16-17 16z', C.brand))
    + shadow(850, 568, 170) + group(700, 100, rect(0, 0, 310, 450, C.ink, 30) + rect(18, 24, 274, 402, '#fff', 14) + rect(42, 54, 150, 18, C.brand, 9) + rect(42, 94, 226, 120, C.pale, 12) + path('M62 198l50-60 36 40 26-26 64 46z', C.light) + circle(226, 126, 13, C.gold) + each(range(6), (i) => rect(42, 238 + i * 24, i % 3 === 2 ? 140 : 226, 9, '#D6D3E8', 4)) + rect(42, 392, 226, 10, C.pale, 5) + rect(42, 392, 104, 10, C.mid, 5) + circle(146, 397, 11, C.brand), 5)
    + group(600, 150, circle(0, 0, 46, C.sun) + line('M-20 -8h38M6 -22l14 14-14 14M20 14h-38M-6 0l-14 14 14 14', C.deep, 7))],
};

const frame = ([from, to], content) => `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="675" viewBox="0 0 1200 675"><defs><linearGradient id="b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs>
${rect(0, 0, 1200, 675, 'url(#b)')}${circle(1080, 90, 190, '#fff', 'opacity=".28"')}${circle(90, 600, 150, '#fff', 'opacity=".25"')}${rect(0, 566, 1200, 109, '#fff', 0, 'opacity=".38"')}
${each(range(20), (i) => circle(60 + (i % 5) * 24, 60 + Math.floor(i / 5) * 24, 4, C.brand, 'opacity=".2"'))}${content}</svg>`;

export const covers = Object.fromEntries(Object.entries(scenes).map(([slug, [colors, draw]]) => [slug, frame(colors, draw())]));
