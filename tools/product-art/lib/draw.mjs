import sharp from 'sharp';
import { mix, rgb } from './color.mjs';
import { render } from './render.mjs';
import { scene } from './scenes/index.mjs';
import { loadFonts, settle } from './text.mjs';

sharp.concurrency(1);
sharp.cache(false);

let fonts;
/** White goods would vanish on the white background, so their paint is capped just below it. */
const PRINTED = new Set(['book', 'ebook', 'course', 'combo-books']);
const visible = (c) => (Math.min(...rgb(c)) > 214 ? mix(c, '#c9d0de', 0.55) : c);
const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

/** Renders one product { sku, name, art } to a WebP file. */
export async function draw({ name, art }, file, size = 800) {
  await (fonts ??= loadFonts());
  const paint = (c, spare) => (HEX.test(c) ? (PRINTED.has(art.kind) ? c : visible(c)) : spare);
  const spec = { ...art, c1: paint(art.c1, '#5b14d6'), c2: paint(art.c2, '#ffc42e') };
  const { parts, view } = await settle(() => scene(spec, name));
  await (await render([parts].flat(9), view, size)).webp({ quality: 86, effort: 5, smartSubsample: true }).toFile(file);
}
