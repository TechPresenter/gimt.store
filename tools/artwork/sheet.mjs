// Contact sheet for checking edges: node sheet.mjs <out.png> <cell px> <folder> [name filter...]
// Each image is shown over dark purple and over a pale tile, side by side.
import { globSync } from 'node:fs';
import path from 'node:path';
import { loadSharp } from './lib.mjs';

const sharp = loadSharp();
const [out, cellArg, dir, ...filters] = process.argv.slice(2);
const cell = Number(cellArg);
const files = globSync('**/*.{webp,png,svg,jpg}', { cwd: dir })
  .map((f) => f.replaceAll('\\', '/'))
  .filter((f) => !filters.length || filters.some((k) => f.includes(k)))
  .sort();
const cols = Math.max(1, Math.floor(1560 / (cell * 2 + 8)));
const rowHeight = cell + 22;
const width = cols * (cell * 2 + 8);
const height = Math.ceil(files.length / cols) * rowHeight;
const layers = [];
let svg = '';
for (const [i, file] of files.entries()) {
  const x = (i % cols) * (cell * 2 + 8);
  const y = Math.floor(i / cols) * rowHeight;
  const { data, info } = await sharp(path.join(dir, file)).resize(cell - 12, cell - 12, { fit: 'inside' }).png().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = await sharp(path.join(dir, file)).metadata();
  svg += `<rect x="${x}" y="${y + 18}" width="${cell}" height="${cell}" fill="#3B1C8C"/><rect x="${x + cell}" y="${y + 18}" width="${cell}" height="${cell}" fill="#F6EFE9"/><text x="${x + 2}" y="${y + 13}" font-family="Arial" font-size="12">${file} ${w}x${h}</text>`;
  for (const dx of [0, cell]) layers.push({ input: data, left: x + dx + Math.round((cell - info.width) / 2), top: y + 18 + Math.round((cell - info.height) / 2) });
}
const sheet = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="#fff"/>${svg}</svg>`);
await sharp(sheet).composite(layers).png().toFile(out);
console.log(out, `${width}x${height}`, files.length, 'files');
