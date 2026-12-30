// Country codes, number lengths and flags for mobile numbers. Run it again when a country changes its numbers:
//   mkdir <folder>; cd <folder>; npm install --ignore-scripts flag-icons libphonenumber-js
//   node tools/phone-data.mjs <folder>
// Sources: libphonenumber (Apache 2.0) and flag-icons (MIT). The server and the shop each get the same table; a server test compares them.
import { createRequire } from 'node:module';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch } from './browser.mjs';

const folder = resolve(process.argv[2] ?? '.');
const { countries, country_calling_codes: codes } = createRequire(`${folder}/`)('libphonenumber-js/metadata.mobile.json');
const root = fileURLToPath(new URL('../', import.meta.url));
const COLUMNS = 16;
const [WIDTH, HEIGHT] = [48, 36];

const mobile = (iso) => countries[iso][11]?.[1] ?? [countries[iso][2]];
/** Canada has no code of its own; its area codes tell it from the United States. */
const canada = () => Array.from({ length: 800 }, (_, i) => `${i + 200}`).filter((area) => new RegExp(`^(?:${mobile('CA')[0]})$`).test(`${area}2345678`));

const table = {};
for (const iso of Object.keys(countries).sort()) {
  const data = countries[iso];
  const isShared = codes[data[0]].length > 1 && codes[data[0]][0] !== iso;
  const start = iso === 'CA' ? canada().join('|') : isShared ? String(data[10] || 'x') : '';
  // [country code, digit in front inside the country, digits of a mobile number, how its numbers start when it shares the code of a larger country; "x" = no difference]
  table[iso] = [data[0], data[5] ? String(data[5]) : '', mobile(iso)[1] ?? data[3], ...(start ? [start] : [])];
}
table.IN[2] = [10];

const text = `{\n${Object.entries(table).map(([iso, row]) => `  ${JSON.stringify(iso)}: ${JSON.stringify(row)}`).join(',\n')}\n}\n`;
writeFileSync(`${root}backend/config/phone-countries.json`, text);
writeFileSync(`${root}frontend/src/lib/phone-countries.json`, text);

const picture = (iso) => {
  const file = [iso, `sh-${iso}`].map((name) => `${folder}/node_modules/flag-icons/flags/4x3/${name.toLowerCase()}.svg`).find(existsSync);
  if (!file) throw new Error(`No flag for ${iso}`);
  return `data:image/svg+xml;base64,${readFileSync(file).toString('base64')}`;
};
const browser = await launch();
try {
  const page = await browser.newPage();
  const data = await page.evaluate(
    async ({ flags, COLUMNS, WIDTH, HEIGHT }) => {
      const canvas = Object.assign(document.createElement('canvas'), { width: COLUMNS * WIDTH, height: Math.ceil(flags.length / COLUMNS) * HEIGHT });
      const paint = canvas.getContext('2d');
      paint.imageSmoothingQuality = 'high';
      for (const [i, src] of flags.entries()) {
        const image = Object.assign(new Image(WIDTH * 4, HEIGHT * 4), { src });
        await image.decode();
        paint.drawImage(image, (i % COLUMNS) * WIDTH, Math.floor(i / COLUMNS) * HEIGHT, WIDTH, HEIGHT);
      }
      return canvas.toDataURL('image/webp', 0.9);
    },
    { flags: Object.keys(table).map(picture), COLUMNS, WIDTH, HEIGHT },
  );
  const bytes = Buffer.from(data.split(',')[1], 'base64');
  writeFileSync(`${root}frontend/public/images/flags.webp`, bytes);
  console.log(`${Object.keys(table).length} countries, table ${text.length} bytes, flags ${bytes.length} bytes`);
} finally {
  await browser.close();
}
