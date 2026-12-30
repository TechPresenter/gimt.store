/**
 * Product image generator.
 *   node tools/product-art/generate.mjs <products.json> [--only sku,sku] [--out dir] [--concurrency 3] [--size 800] [--force]
 * products.json: [{ sku, name, art: { kind, c1, c2, ... } }]. See README.md for the kinds.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { Worker } from 'node:worker_threads';
import { isKnown } from './lib/scenes/index.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, '../..'), CACHE = path.join(HERE, '.cache.json');
const { values: opt, positionals: [input] } = parseArgs({
  allowPositionals: true,
  options: {
    only: { type: 'string' }, out: { type: 'string', default: path.join(ROOT, 'backend/public/media/products') },
    concurrency: { type: 'string', default: '3' }, size: { type: 'string', default: '800' }, force: { type: 'boolean', default: false },
  },
});
if (!input) {
  console.error('Usage: node tools/product-art/generate.mjs <products.json> [--only sku,sku] [--out dir] [--concurrency 3] [--size 800] [--force]');
  process.exit(2);
}

const sources = readdirSync(path.join(HERE, 'lib'), { recursive: true }).filter((f) => f.endsWith('.mjs')).sort();
const engine = createHash('sha1');
for (const f of sources) engine.update(readFileSync(path.join(HERE, 'lib', f)));
const engineHash = engine.digest('hex'), size = Number(opt.size), out = path.resolve(opt.out);
const hashOf = ({ name, art }) => createHash('sha1').update(JSON.stringify([engineHash, size, name, art])).digest('hex');
const keyOf = (file) => path.relative(ROOT, file).replaceAll('\\', '/');

const readCache = () => (existsSync(CACHE) ? JSON.parse(readFileSync(CACHE, 'utf8')) : {});
const cache = readCache(), drawn = {};
/** Merges into the file on disk, so that two runs on different products keep each other's entries. */
const saveCache = () => {
  const live = Object.entries({ ...readCache(), ...drawn }).filter(([k]) => existsSync(path.resolve(ROOT, k))).sort(([a], [b]) => (a < b ? -1 : 1));
  writeFileSync(CACHE, JSON.stringify(Object.fromEntries(live), null, 1) + '\n');
};

const only = opt.only && new Set(opt.only.toLowerCase().split(',').map((s) => s.trim()));
const products = JSON.parse(readFileSync(input, 'utf8')).filter((p) => !only || only.has(p.sku.toLowerCase()));
mkdirSync(out, { recursive: true });

const jobs = [];
for (const item of products) {
  if (!/^[\w.-]+$/.test(item.sku) || !item.art) {
    console.warn(`! ${item.sku}: skipped, ${item.art ? 'the SKU cannot be used as a file name' : 'no art definition'}`);
    process.exitCode = 1;
    continue;
  }
  if (!isKnown(item.art.kind)) console.warn(`! ${item.sku}: unknown kind "${item.art.kind}", drawing a labelled box`);
  const file = path.join(out, `${item.sku.toLowerCase()}.webp`), hash = hashOf(item);
  if (opt.force || !existsSync(file) || cache[keyOf(file)] !== hash) jobs.push({ item, file, hash, size });
}
console.log(`${jobs.length} to draw, ${products.length - jobs.length} unchanged or skipped`);

const started = Date.now();
let next = 0, done = 0, failed = 0;
await Promise.all(Array.from({ length: Math.min(jobs.length, Math.max(1, Number(opt.concurrency))) }, () => new Promise((resolve, reject) => {
  const worker = new Worker(new URL('./lib/worker.mjs', import.meta.url));
  let job;
  const take = () => {
    job = jobs[next++];
    if (job) worker.postMessage({ item: job.item, file: job.file, size: job.size });
    else worker.terminate().then(resolve);
  };
  worker.on('error', reject);
  worker.on('message', ({ sku, error }) => {
    if (error) {
      failed++;
      console.error(`x ${sku}: ${error}`);
    } else {
      drawn[keyOf(job.file)] = job.hash;
      if (++done % 25 === 0) {
        saveCache();
        console.log(`  ${done}/${jobs.length}`);
      }
    }
    take();
  });
  take();
})));
saveCache();
console.log(`${done} drawn, ${failed} failed in ${((Date.now() - started) / 1000).toFixed(1)} s -> ${out}`);
if (failed) process.exitCode = 1;
