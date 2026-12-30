// node tools/fonts/build.mjs [slug …]
// Downloads the families below from Google Fonts (all under the SIL Open Font License) into frontend/public/fonts
// and writes catalog.json, which the storefront and the visual editor read. With slugs only those are fetched again.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

const OUT = new URL('../../frontend/public/fonts/', import.meta.url);
const metrics = createRequire(new URL('../../frontend/package.json', import.meta.url))('next/dist/server/capsize-font-metrics.json');
const SUBSETS = ['latin', 'latin-ext', 'devanagari'];
// For a current browser Google answers with woff2 files split by script; for a Mac they come without the hinting data that no current system uses.
const HEADERS = { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36' };

/** name, category, weights ("min..max" for a variable font), what it suits, slugs of body fonts that go with it */
const FAMILIES = [
  ['Noto Sans', 'sans', '100..900', 'The font of the original design. Clear in English and Hindi.', ['noto-sans', 'mukta', 'inter']],
  ['Inter', 'sans', '100..900', 'Neutral and very readable at small sizes.', ['inter', 'source-sans-3', 'noto-sans']],
  ['Poppins', 'sans', '400;500;600;700;800', 'Round and friendly, with matching Hindi letters.', ['poppins', 'inter', 'hind']],
  ['Plus Jakarta Sans', 'sans', '200..800', 'Modern and open, good for a premium look.', ['plus-jakarta-sans', 'inter', 'dm-sans']],
  ['DM Sans', 'sans', '100..1000', 'Simple geometric shapes, calm in long texts.', ['dm-sans', 'inter', 'source-sans-3']],
  ['Manrope', 'sans', '200..800', 'Technical yet warm. Numbers and prices look great.', ['manrope', 'inter', 'noto-sans']],
  ['Outfit', 'sans', '100..900', 'Clean and geometric, strong in large headings.', ['inter', 'dm-sans', 'figtree']],
  ['Figtree', 'sans', '300..900', 'Light-hearted and clear, close to handwriting in its curves.', ['figtree', 'noto-sans', 'inter']],
  ['Urbanist', 'sans', '100..900', 'Elegant and slim, suits a minimal shop.', ['urbanist', 'inter', 'open-sans']],
  ['Montserrat', 'sans', '100..900', 'Wide and confident, a classic for headings.', ['open-sans', 'source-sans-3', 'inter']],
  ['Nunito', 'sans', '200..1000', 'Soft round ends, friendly for school products.', ['nunito', 'open-sans', 'noto-sans']],
  ['Open Sans', 'sans', '300..800', 'Neutral and proven for body text.', ['open-sans', 'noto-sans', 'source-sans-3']],
  ['Roboto', 'sans', '100..900', 'Familiar from Android phones.', ['roboto', 'open-sans', 'noto-sans']],
  ['Source Sans 3', 'sans', '200..900', 'Slim and professional, fits a lot of text.', ['source-sans-3', 'noto-sans', 'open-sans']],
  ['Lexend', 'sans', '100..900', 'Designed to make reading easier for learners.', ['lexend', 'inter', 'noto-sans']],
  ['Work Sans', 'sans', '100..900', 'Calm and businesslike, easy on the eyes.', ['work-sans', 'source-sans-3', 'noto-sans']],
  ['Sora', 'sans', '100..800', 'Bold and technical, good for electronics and STEM.', ['inter', 'dm-sans', 'manrope']],
  ['Mukta', 'sans', '400;500;600;700;800', 'Made for Hindi first, with matching English letters.', ['mukta', 'hind', 'noto-sans']],
  ['Hind', 'sans', '400;500;600;700', 'Compact Hindi and English for screens.', ['hind', 'mukta', 'noto-sans']],
  ['Anek Devanagari', 'sans', '100..800', 'Contemporary Hindi and English in one style.', ['anek-devanagari', 'mukta', 'noto-sans']],
  ['Baloo 2', 'display', '400..800', 'Plump and playful in Hindi and English, for younger children.', ['mukta', 'nunito', 'hind']],
  ['Fredoka', 'display', '300..700', 'Round and cheerful, for toys and early learning.', ['nunito', 'open-sans', 'figtree']],
  ['Merriweather', 'serif', '300..900', 'A book typeface, serious and easy to read.', ['source-sans-3', 'open-sans', 'merriweather']],
  ['Lora', 'serif', '400..700', 'Soft serif with a literary feeling.', ['source-sans-3', 'lora', 'inter']],
  ['Playfair Display', 'serif', '400..900', 'High contrast and elegant, only for headings.', ['source-sans-3', 'lora', 'inter']],
  ['Martel', 'serif', '400;600;700;800', 'Serif for Hindi and English, like a printed book.', ['mukta', 'martel', 'noto-sans']],
];

const slugOf = (name) => name.toLowerCase().replaceAll(' ', '-');
const camel = (name) => name.replace(/\s+(\w)/g, (_, letter) => letter.toUpperCase()).replace(/^\w/, (letter) => letter.toLowerCase());
const percent = (value) => `${Math.round(value * 10000) / 100}%`;

async function get(url) {
  const res = await fetch(url, { headers: HEADERS });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return Buffer.from(await res.arrayBuffer());
}

/** Overrides that make Arial or Times New Roman as wide and high as the web font, so nothing jumps when it arrives. */
function fallbackOf(name, category) {
  const font = metrics[camel(name)];
  const local = category === 'serif' ? 'Times New Roman' : 'Arial';
  const base = metrics[category === 'serif' ? 'timesNewRoman' : 'arial'];
  if (!font) throw new Error(`No metrics for ${name}`);
  const adjust = font.xWidthAvg / font.unitsPerEm / (base.xWidthAvg / base.unitsPerEm);
  const over = (value) => percent(Math.abs(value) / (font.unitsPerEm * adjust));
  return { local, size_adjust: percent(adjust), ascent: over(font.ascent), descent: over(font.descent), line_gap: over(font.lineGap) };
}

async function build([name, category, weights, note, pairs]) {
  const slug = slugOf(name);
  const folder = new URL(`${slug}/`, OUT);
  await mkdir(folder, { recursive: true });
  const css = String(await get(`https://fonts.googleapis.com/css2?family=${name.replaceAll(' ', '+')}:wght@${weights}&display=swap`));
  const variable = weights.includes('..');
  const files = [];
  for (const [, subset, body] of css.matchAll(/\/\* ([\w-]+) \*\/\s*@font-face \{([^}]+)\}/g)) {
    if (!SUBSETS.includes(subset)) continue;
    const read = (pattern) => pattern.exec(body)?.[1] ?? '';
    const weight = read(/font-weight: ([\d ]+)/);
    const file = `${subset}${variable ? '' : `-${weight}`}.woff2`;
    await writeFile(new URL(file, folder), await get(read(/url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)/)));
    files.push({ file: `/fonts/${slug}/${file}`, subset, weight, range: read(/unicode-range: ([^;]+)/) });
  }
  if (!files.some((f) => f.subset === 'latin')) throw new Error(`No Latin letters for ${name}`);
  const licence = `https://raw.githubusercontent.com/google/fonts/main/ofl/${slug.replaceAll('-', '')}/OFL.txt`;
  await writeFile(new URL('OFL.txt', folder), await get(licence));
  return {
    slug, name, category, note, variable, pairs, files,
    weights: variable ? weights.split('..').map(Number) : weights.split(';').map(Number),
    devanagari: files.some((f) => f.subset === 'devanagari'),
    fallback: fallbackOf(name, category),
  };
}

const only = process.argv.slice(2);
const catalog = new URL('catalog.json', OUT);
const known = only.length ? JSON.parse(await readFile(catalog, 'utf8')) : [];
const families = [];
for (const family of FAMILIES) {
  const slug = slugOf(family[0]);
  const kept = known.find((f) => f.slug === slug);
  families.push(only.length && !only.includes(slug) && kept ? kept : await build(family));
  console.log(slug);
}
await writeFile(catalog, `${JSON.stringify(families, null, 1)}\n`);
