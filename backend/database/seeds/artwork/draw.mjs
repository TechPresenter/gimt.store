/**
 * Draws the blog covers and the pictures of the demo customers into backend/public/media.
 *   node backend/database/seeds/artwork/draw.mjs
 */
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { avatars } from './avatars.mjs';
import { covers } from './covers.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const MEDIA = path.resolve(HERE, '../../../public/media');
const sharp = createRequire(path.resolve(HERE, '../../../../tools/package.json'))('sharp');

for (const [folder, pictures, quality] of [['blog', covers, 84], ['avatars', avatars, 86]]) {
  mkdirSync(path.join(MEDIA, folder), { recursive: true });
  for (const [name, svg] of Object.entries(pictures)) {
    await sharp(Buffer.from(svg)).webp({ quality }).toFile(path.join(MEDIA, folder, `${name}.webp`));
  }
  console.log(`${Object.keys(pictures).length} pictures in ${folder}`);
}
