/**
 * Contact sheet of generated images.
 *   node tools/product-art/sheet.mjs <dir> [--out sheet.webp] [--cols 8] [--tile 220] [--only text,text] [--page 1] [--per 48]
 */
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import sharp from 'sharp';
import { esc } from './lib/text.mjs';

const { values: o, positionals: [dir] } = parseArgs({
  allowPositionals: true,
  options: {
    out: { type: 'string' }, cols: { type: 'string', default: '8' }, tile: { type: 'string', default: '220' },
    only: { type: 'string' }, page: { type: 'string', default: '1' }, per: { type: 'string', default: '48' },
  },
});
if (!dir) {
  console.error('Usage: node tools/product-art/sheet.mjs <dir> [--out sheet.webp] [--cols 8] [--tile 220] [--only text,text] [--page 1] [--per 48]');
  process.exit(2);
}
const [cols, tile, page, per] = [o.cols, o.tile, o.page, o.per].map(Number), out = path.resolve(o.out ?? path.join(dir, '..', 'contact-sheet.webp'));
const wanted = o.only?.toLowerCase().split(',');
const all = readdirSync(dir).filter((f) => f.endsWith('.webp') && (!wanted || wanted.some((w) => f.includes(w)))).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
const files = all.slice((page - 1) * per, page * per), row = tile + 24;
if (!files.length) throw new Error(`No matching images in ${dir}`);

const layers = [];
for (const [k, f] of files.entries()) {
  const left = (k % cols) * (tile + 6) + 3, top = Math.floor(k / cols) * row + 3;
  layers.push({ input: await sharp(path.join(dir, f)).resize(tile, tile).toBuffer(), left, top });
  layers.push({ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${tile}" height="18"><text x="${tile / 2}" y="13" text-anchor="middle" font-family="Segoe UI, Noto Sans, Arial" font-size="12" fill="#333">${esc(f.replace('.webp', ''))}</text></svg>`), left, top: top + tile });
}
await sharp({ create: { width: cols * (tile + 6), height: Math.ceil(files.length / cols) * row + 6, channels: 3, background: '#e3e1ee' } }).composite(layers).webp({ quality: 90 }).toFile(out);
console.log(`${files.length} of ${all.length} images -> ${out}`);
