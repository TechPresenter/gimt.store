// Brand vectors (text converted to paths), favicons, product placeholder and the default social image.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { deps, loadSharp, outDir } from './lib.mjs';

const sharp = loadSharp();
const opentype = deps('opentype.js');
const brandDir = path.join(outDir, 'brand');
mkdirSync(brandDir, { recursive: true });

const fontCache = {};
const font = (weight) => {
  fontCache[weight] ??= (() => {
    const bytes = readFileSync(deps.resolve(`@expo-google-fonts/noto-sans/${weight}/NotoSans_${weight}.ttf`));
    return opentype.parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  })();
  return fontCache[weight];
};

// Text as path data, starting at x. Returns the pen position after the last glyph.
const text = (string, x, y, size, weight, tracking = 0) => {
  const face = font(weight);
  const glyphs = face.stringToGlyphs(string);
  let pen = x;
  let d = '';
  glyphs.forEach((glyph, i) => {
    d += glyph.getPath(pen, y, size).toPathData(2);
    const kern = glyphs[i + 1] ? face.getKerningValue(glyph, glyphs[i + 1]) : 0;
    pen += ((glyph.advanceWidth + kern) / face.unitsPerEm) * size + tracking * size;
  });
  return { d, end: pen - tracking * size };
};

// Right half of the open book, drawn around a vertical axis at x = 0; the left half is its mirror image.
const PAGES = {
  outer: 'M1 62 31.5 43Q33 42 33 40.2V15.8Q33 14 31.2 14H28.4V37.6Q28.4 39 27.2 39.7C16.2 46.2 8 52.4 1 62Z',
  middle: 'M1 60.6C7.4 51.2 15.6 44.8 26 38.3Q26.8 37.8 26.8 36.8V8.9Q26.8 7.1 25.1 7.7L21.7 9Q20.9 9.3 20.9 10.2V34.6Q20.9 35.8 20 36.6C11.8 43.6 6 50.8 1 60.6Z',
  front: 'M1 59V18.8C3.4 12.6 10.2 5 17.4 1.1Q19.4 0 19.4 2.2V33.6Q19.4 34.8 18.5 35.6C10.8 42.2 5.2 49.4 1 59Z',
};
const gradient = (id, from, to, box = '0 0 1 1') => {
  const [x1, y1, x2, y2] = box.split(' ');
  return `<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"><stop stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient>`;
};
const VIVID = { outer: ['#C850F6', '#9A2AE6'], middle: ['#7DA2FF', '#5A6BFA'], left: ['#12B5FF', '#0A5CF5'], right: ['#4FCBFF', '#1488FF'] };
// The colours of gimtjobs.com: teal pages, orange in front.
const TEAL = { outer: ['#0F7F9A', '#00384D'], middle: ['#2BB3CF', '#0E657D'], left: ['#FFC531', '#F58200'], right: ['#FFB900', '#F07A00'] };
const TEAL_LIGHT = { outer: ['#8BCBE3', '#209DB7'], middle: ['#BFE6F2', '#57B4CD'], left: ['#FFD35C', '#F79B33'], right: ['#FFB900', '#F58200'] };
const DEEP = { outer: ['#6A22D8', '#34129A'], middle: ['#5B45E8', '#3A1FB8'], left: ['#1FBBFF', '#0A5CF0'], right: ['#2C9DFF', '#0A55E0'] };

const mark = (palette, prefix = '') => ({
  defs: ['outer', 'middle', 'left', 'right'].map((k) => gradient(`${prefix}${k}`, ...palette[k], '0 0 .6 1')).join(''),
  body: ['matrix(-1 0 0 1 33 0)', 'translate(33)']
    .map((t, side) => `<g transform="${t}"><path fill="url(#${prefix}outer)" d="${PAGES.outer}"/><path fill="url(#${prefix}middle)" d="${PAGES.middle}"/><path fill="url(#${prefix}${side ? 'right' : 'left'})" d="${PAGES.front}"/></g>`)
    .join(''),
});
const svg = (width, height, body, title = 'GIMT.Store') =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${title}">${body}</svg>\n`;

const MARK_W = 66;
const MARK_H = 62;

const markSvg = ({ defs, body }, size = 66) => svg(size, size, `<defs>${defs}</defs><g transform="translate(0 2)">${body}</g>`);

// Mark, wordmark and tagline, set to the proportions of the header logo.
const lockup = ({ palette, split, first, second, tagline }) => {
  const book = mark(palette);
  const scale = 0.74;
  const x = 58.5;
  const size = 31.8;
  const a = text(split[0], x, 27.6, size, '800ExtraBold', -0.012);
  const b = text(split[1], a.end - 0.4, 27.6, size, '800ExtraBold', -0.012);
  const wide = text('Your Complete Educational Store', 0, 0, 100, '500Medium');
  const strap = text('Your Complete Educational Store', x + 0.6, 42.6, ((b.end - x - 1.2) / wide.end) * 100, '500Medium');
  const width = Math.ceil(b.end + 1);
  return svg(
    width,
    48,
    `<defs>${book.defs}${gradient('word', ...second, '0 0 1 1')}</defs><g transform="translate(1 1.2) scale(${scale})">${book.body}</g><path fill="${first}" d="${a.d}"/><path fill="url(#word)" d="${b.d}"/><path fill="${tagline}" d="${strap.d}"/>`,
  );
};

const save = (name, content) => writeFileSync(path.join(brandDir, name), content);

save('mark.svg', markSvg(mark(VIVID)));
save('logo.svg', lockup({ palette: DEEP, split: ['GIMT', '.Store'], first: '#10112E', second: ['#8B1FEA', '#5B14D6'], tagline: '#10112E' }));
save('logo-light.svg', lockup({ palette: VIVID, split: ['GIMT.', 'Store'], first: '#FFFFFF', second: ['#D268FF', '#B048F5'], tagline: '#FFFFFF' }));
save('mark-teal.svg', markSvg(mark(TEAL)));
save('logo-teal.svg', lockup({ palette: TEAL, split: ['GIMT', '.Store'], first: '#00384D', second: ['#F79B33', '#E06F00'], tagline: '#00384D' }));
save('logo-teal-light.svg', lockup({ palette: TEAL_LIGHT, split: ['GIMT.', 'Store'], first: '#FFFFFF', second: ['#FFD35C', '#FFA31A'], tagline: '#FFFFFF' }));
save(
  'placeholder.svg',
  svg(
    800,
    800,
    `<rect width="800" height="800" fill="#F8F7FD"/><g transform="translate(400 392) scale(4.6)" fill="#D9CFF6">${[-1, 1]
      .map((s) => `<g transform="scale(${s} 1) translate(0 -${MARK_H / 2})"><path opacity=".55" d="${PAGES.outer}"/><path opacity=".75" d="${PAGES.middle}"/><path d="${PAGES.front}"/></g>`)
      .join('')}</g>`,
    'No image yet',
  ),
);

const markPng = (px, file = 'mark.svg') => sharp(path.join(brandDir, file), { density: (72 * px) / MARK_W }).resize(px, px).png().toBuffer();
const framed = async (px, inset, background, radius, file) => {
  const inner = Math.round(px * (1 - inset * 2));
  const plate = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}"><rect width="${px}" height="${px}" rx="${radius}" fill="${background}"/></svg>`);
  const offset = Math.round((px - inner) / 2);
  return sharp(plate).composite([{ input: await markPng(inner, file), left: offset, top: offset }]).png({ compressionLevel: 9 }).toBuffer();
};
save('icon-192.png', await framed(192, 0.12, '#FFFFFF', 40, 'mark-teal.svg'));
save('icon-teal.png', await framed(192, 0.12, '#FFFFFF', 40, 'mark-teal.svg'));
save('icon-512.png', await framed(512, 0.12, '#FFFFFF', 106, 'mark-teal.svg'));
save('apple-touch-icon.png', await framed(180, 0.14, '#FFFFFF', 0, 'mark-teal.svg'));

// favicon.ico: PNG frames behind an ICO directory.
const sizes = [16, 32, 48];
const frames = await Promise.all(sizes.map((px) => markPng(px, 'mark-teal.svg')));
const head = Buffer.alloc(6 + 16 * sizes.length);
head.writeUInt16LE(1, 2);
head.writeUInt16LE(sizes.length, 4);
let offset = head.length;
sizes.forEach((px, i) => {
  const at = 6 + 16 * i;
  head.writeUInt8(px, at);
  head.writeUInt8(px, at + 1);
  head.writeUInt16LE(1, at + 4);
  head.writeUInt16LE(32, at + 6);
  head.writeUInt32LE(frames[i].length, at + 8);
  head.writeUInt32LE(offset, at + 12);
  offset += frames[i].length;
});
save('favicon.ico', Buffer.concat([head, ...frames]));

const student = await sharp(path.join(outDir, 'hero/student.webp')).resize({ height: 588 }).toBuffer({ resolveWithObject: true });
const line = (string, y, fill) => `<path fill="${fill}" d="${text(string, 72, y, 58, '800ExtraBold', -0.012).d}"/>`;
const backdrop = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><defs>${gradient('bg', '#00384D', '#0E7B98')}<radialGradient id="glow" cx=".78" cy=".45" r=".5"><stop stop-color="#38B6D6" stop-opacity=".7"/><stop offset="1" stop-color="#38B6D6" stop-opacity="0"/></radialGradient></defs><rect width="1200" height="630" fill="url(#bg)"/><rect width="1200" height="630" fill="url(#glow)"/>${line('Books, E-books &', 300, '#FFFFFF')}${line('Learning Essentials', 374, '#FFFFFF')}${line('for Every Student', 448, '#FFB900')}<path fill="#DDF1F8" d="${text('School  •  College  •  Competitive Exams', 74, 508, 24, '500Medium').d}"/></svg>`;
const logo = await sharp(path.join(brandDir, 'logo-teal-light.svg'), { density: 288 }).resize({ width: 400 }).png().toBuffer();
await sharp(Buffer.from(backdrop))
  .composite([
    { input: logo, left: 70, top: 100 },
    { input: student.data, left: 1172 - student.info.width, top: 630 - student.info.height },
  ])
  .jpeg({ quality: 88, mozjpeg: true })
  .toFile(path.join(brandDir, 'og-default.jpg'));
console.log('brand files written to', brandDir);
