// node tools/email-art.mjs: pictures for e-mails in frontend/public/images/email, made from the shop's own artwork.
// Mail programs do not show SVG and older Outlook versions do not show WebP, so everything becomes PNG at twice its size.
import { mkdirSync, readFileSync } from 'node:fs';
import sharp from 'sharp';
import { launch } from './browser.mjs';

const images = new URL('../frontend/public/images/', import.meta.url);
const file = (path) => new URL(path, images);
const out = file('email/');
mkdirSync(out, { recursive: true });

// Icons are drawn in the browser: [name, size in pixels, svg]
const paths = Object.fromEntries(
  readFileSync(new URL('../frontend/src/components/store/brand-icons.tsx', import.meta.url), 'utf8').matchAll(/key: '(\w+)',[\s\S]*?path: '([^']+)'/g).map((m) => [m[1], m[2]]),
);
const social = { youtube: '#e60f0f', linkedin: '#0a66c2', instagram: '#d6249f', facebook: '#1465ea', x: '#111111' };
const star = 'm12 1.8 3.1 6.4 7 1-5 4.9 1.2 7-6.3-3.4-6.3 3.4 1.2-7-5-4.9 7-1z';
const svg = (body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">${body}</svg>`;
const icons = [
  ...Object.entries(social).map(([key, color]) => [`social-${key}`, 64, svg(`<circle cx="12" cy="12" r="12" fill="${color}"/><path fill="#fff" transform="translate(5.4 5.4) scale(.55)" d="${paths[key]}"/>`)]),
  ['star', 72, svg(`<path fill="#f5a623" d="${star}"/>`)],
  ['check', 48, svg('<circle cx="12" cy="12" r="12" fill="#0b8a4b"/><path fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" d="m6.8 12.6 3.4 3.4 7-7.6"/>')],
  ['picture', 240, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" fill="#f3eefe"/><path fill="none" stroke="#b79df6" stroke-width="4" stroke-linejoin="round" d="M60 44c-8-6-18-8-28-8v42c10 0 20 2 28 8 8-6 18-8 28-8V36c-10 0-20 2-28 8Zm0 0v42"/></svg>`],
];
// White on transparent: the mail puts them on a circle in the brand colour.
const glyphs = ['check', 'truck', 'package', 'wallet', 'book-open', 'gift', 'rotate-ccw', 'x', 'school', 'mail', 'key-round', 'heart', 'clock', 'bell', 'star', 'percent', 'shopping-cart', 'graduation-cap', 'sparkles', 'message-circle', 'store', 'headphones', 'map-pin', 'lightbulb'];
for (const glyph of glyphs) {
  const { __iconData } = await import(new URL(`../frontend/node_modules/lucide-react/dist/esm/icons/${glyph}.mjs`, import.meta.url));
  const body = __iconData.node.map(([tag, { key, ...attributes }]) => `<${tag} ${Object.entries(attributes).map(([name, value]) => `${name}="${value}"`).join(' ')}/>`).join('');
  icons.push([`icon-${glyph}`, 64, svg(`<g fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</g>`)]);
}
const browser = await launch();
try {
  const page = await browser.newPage();
  const draw = async (name, width, height, markup) => {
    await page.setViewportSize({ width, height });
    await page.setContent(`<style>body{margin:0}svg{display:block;width:${width}px;height:${height}px}</style>${markup}`);
    const png = await page.screenshot({ omitBackground: true });
    await sharp(png).png({ palette: true, quality: 90 }).toFile(new URL(`${name}.png`, out).pathname.replace(/^\/(?=[A-Z]:)/i, ''));
  };
  for (const [name, size, markup] of icons) await draw(name, size, size, markup);
  for (const name of ['logo', 'logo-light']) await draw(name, 590, 120, readFileSync(file(`brand/${name}.svg`), 'utf8'));
} finally {
  await browser.close();
}

const art = {
  student: 'hero/student.webp', 'thumbs-up': 'exam/student-thumbs-up.webp', 'exam-books': 'exam/book-stack.webp', backpack: 'trio/back-to-school.webp',
  ebook: 'trio/ebooks.webp', stem: 'trio/stem.webp', institution: 'promo/institution.webp', cap: 'footer/books-cap.webp',
};
for (const [name, source] of Object.entries(art)) {
  await sharp(readFileSync(file(source))).resize({ width: 520, withoutEnlargement: true }).png({ palette: true, quality: 82, effort: 10 }).toFile(new URL(`${name}.png`, out).pathname.replace(/^\/(?=[A-Z]:)/i, ''));
}
console.log(`Written to ${out.pathname}`);
