import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import os from 'node:os';

export const here = path.dirname(fileURLToPath(import.meta.url));
export const root = path.resolve(here, '../..');
export const outDir = path.join(root, 'frontend/public/images');
export const workDir = process.env.ARTWORK_WORK ?? path.join(os.tmpdir(), 'gimt-artwork');
export const loadSharp = () => createRequire(path.join(root, 'tools/index.js'))('sharp');
// Folder holding this tool's own node_modules (background-removal model, font, path converter).
export const deps = createRequire(path.join(process.env.ARTWORK_DEPS ?? here, 'index.js'));

// Repaints a rectangle by blending its four borders (Coons patch): enough for text and buttons on smooth backdrops.
const erase = ({ data, width, height }, [x0, y0, x1, y1]) => {
  const at = (x, y, c) => data[(Math.min(height - 1, Math.max(0, y)) * width + Math.min(width - 1, Math.max(0, x))) * 3 + c];
  const l = x0 > 0 ? x0 - 1 : x1;
  const r = x1 < width ? x1 : x0 - 1;
  const t = y0 > 0 ? y0 - 1 : y1;
  const b = y1 < height ? y1 : y0 - 1;
  const patch = [];
  for (let y = y0; y < y1; y++)
    for (let x = x0; x < x1; x++) {
      const u = (x - x0 + 1) / (x1 - x0 + 1);
      const v = (y - y0 + 1) / (y1 - y0 + 1);
      for (let c = 0; c < 3; c++) {
        const edges = (1 - u) * at(l, y, c) + u * at(r, y, c) + (1 - v) * at(x, t, c) + v * at(x, b, c);
        const corners = (1 - u) * (1 - v) * at(l, t, c) + u * (1 - v) * at(r, t, c) + (1 - u) * v * at(l, b, c) + u * v * at(r, b, c);
        patch.push((y * width + x) * 3 + c, Math.min(255, Math.max(0, edges - corners)));
      }
    }
  for (let i = 0; i < patch.length; i += 2) data[patch[i]] = patch[i + 1];
};

// Native crop of a job as raw RGB, with its erase rectangles applied.
export const crop = async (sharp, { src, box: [x0, y0, x1, y1], erase: rects = [], blank = [] }) => {
  const { data, info } = await sharp(path.join(root, 'design', `${src}.webp`))
    .removeAlpha()
    .extract({ left: x0, top: y0, width: x1 - x0, height: y1 - y0 })
    .raw()
    .toBuffer({ resolveWithObject: true });
  const image = { data, width: info.width, height: info.height };
  for (const [a, b, c, d] of rects) erase(image, [a - x0, b - y0, c - x0, d - y0]);
  for (const [a, b, c, d] of blank) for (let y = b - y0; y < d - y0; y++) image.data.fill(255, (y * image.width + a - x0) * 3, (y * image.width + c - x0) * 3);
  return image;
};
