// Makes dist/hostinger-web.zip: the finished shop for a hosting that starts Node.js but cannot build it (docs/HOSTINGER.md).
//   PROXY_SECRET=<as in the .env of the server> node tools/package-frontend.mjs https://example.com https://api.example.com [--reuse]
// --reuse packs the build of the last run once more. Building takes some minutes and asks no API: every page is drawn at its first visit.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync, constants } from 'node:zlib';
import { zip } from './zip.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const frontend = join(root, 'frontend');
const DIST = '.next-host';
const build = join(frontend, DIST);
const standalone = join(build, 'standalone');
/** File managers of a hosting take about 10 MB at once. */
const LARGEST = 9_000_000;

const [site, api] = process.argv.slice(2).filter((word) => /^https:\/\/[^/]+$/.test(word));
const { PROXY_SECRET, ...env } = process.env;
if (!site || !api) throw new Error('Give the address of the shop and the address of its API, both with https:// and nothing behind the name.');
if (!PROXY_SECRET || PROXY_SECRET.length < 32) throw new Error('PROXY_SECRET is missing or shorter than 32 characters.');

if (!process.argv.includes('--reuse')) {
  // Next writes the folder of a build into these two.
  const touched = ['tsconfig.alt.json', 'next-env.d.ts'].map((name) => join(frontend, name)).filter(existsSync).map((file) => [file, readFileSync(file)]);
  const { status } = spawnSync(process.execPath, [join(frontend, 'node_modules/next/dist/bin/next'), 'build'], {
    cwd: frontend,
    stdio: 'inherit',
    // The real API_ORIGIN is read from settings.json. CIRCLE_NODE_TOTAL limits the memory: Next starts one helper less.
    env: { ...env, NEXT_DIST_DIR: DIST, NEXT_PUBLIC_SITE_URL: site, API_ORIGIN: 'http://127.0.0.1:9', BUILD_WITHOUT_API: '1', CIRCLE_NODE_TOTAL: '3', NEXT_TELEMETRY_DISABLED: '1' },
  });
  for (const [file, content] of touched) writeFileSync(file, content);
  if (status !== 0) throw new Error('The build failed.');
}
if (!existsSync(join(standalone, 'server.js'))) throw new Error('There is no build yet: run this without --reuse.');

/** What server.js unpacks: [path, content]. Packed as one piece it needs half the room, and no uploader leaves out node_modules or a hidden file. */
const files = new Map();
/** `skip`: paths inside the folder that stay behind. */
const addFolder = (from, to, skip = () => false) => {
  for (const entry of readdirSync(from, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const file = join(entry.parentPath, entry.name);
    const path = file.slice(from.length + 1).replaceAll('\\', '/');
    if (!skip(path)) files.set(`${to}/${path}`, readFileSync(file));
  }
};

// Pages were built without the shop's own texts. Left out, each is drawn anew at its first visit; the rest never changes.
const { routes } = JSON.parse(readFileSync(join(build, 'prerender-manifest.json'), 'utf8'));
const drawnLater = Object.entries(routes).filter(([, page]) => page.initialRevalidateSeconds !== false).map(([path]) => `server/app/${path === '/' ? 'index' : path.slice(1)}`);
const isDrawnLater = (path) => drawnLater.some((page) => path.startsWith(`${page}.`) && /^\.(html|rsc|meta|body|segments\/.*)$/.test(path.slice(page.length)));
addFolder(join(standalone, DIST), 'build', (path) => /^cache\/|\.map$/.test(path) || isDrawnLater(path));
addFolder(join(build, 'static'), 'build/static');
addFolder(join(frontend, 'public'), 'public');
// Only pictures need sharp, and PHP makes those.
addFolder(join(standalone, 'node_modules'), 'node_modules', (path) => /^(@img|detect-libc|semver|sharp)\/|\.map$/.test(path));

files.set('cache.cjs', readFileSync(join(frontend, 'hosting/cache.cjs')));

// Next has written the name of the build folder into the code.
for (const [path, content] of files) {
  if (path.startsWith('build/server/') && path.endsWith('.js')) files.set(path, Buffer.from(content.toString().replaceAll(`distDir:"${DIST}"`, 'distDir:"build"')));
}
// Without the folders of this computer, and without the ways to the API, which server.js knows better. A quiet process is ended by
// the hosting: the next one starts in half the time when it does not load every page of the panel first.
const change = (name, edit) => files.set(name, Buffer.from(JSON.stringify(edit(JSON.parse(files.get(name).toString())))));
change('build/required-server-files.json', ({ version, config: { outputFileTracingRoot, repoRoot, turbopack, ...config } }) => ({ version, config: { ...config, distDir: './build', distDirRoot: 'build', experimental: { ...config.experimental, preloadEntriesOnStart: false } }, appDir: '.', relativeAppDir: '', files: [], ignore: [] }));
change('build/routes-manifest.json', (manifest) => ({ ...manifest, rewrites: Object.fromEntries(Object.entries(manifest.rewrites).map(([when, list]) => [when, list.filter(({ destination }) => destination.startsWith('/'))])) }));

const traces = [frontend, frontend.replaceAll('\\', '/'), JSON.stringify(frontend).slice(1, -1), DIST, 'localhost:3100'].map((text) => text.toLowerCase());
const isLocal = (content) => traces.some((text) => content.includes(text));
const local = [...files].filter(([path, content]) => /(^|\/)\.env/.test(path) || isLocal(content.toString('latin1').toLowerCase())).map(([path]) => path);
if (local.length > 0) throw new Error(`Files that belong to this computer:\n${local.join('\n')}`);

// Files of one kind stand together: they are alike, and that is what makes the pack small.
const sorted = [...files].sort(([a], [b]) => extname(a).localeCompare(extname(b)) || a.localeCompare(b));
const list = Buffer.from(JSON.stringify(sorted.map(([path, content]) => [path, content.length])));
const length = Buffer.alloc(4);
length.writeUInt32LE(list.length);
const content = Buffer.concat([length, list, ...sorted.map(([, file]) => file)]);
const pack = brotliCompressSync(content, { params: { [constants.BROTLI_PARAM_LGWIN]: constants.BROTLI_MAX_WINDOW_BITS, [constants.BROTLI_PARAM_SIZE_HINT]: content.length } });

const json = (value) => Buffer.from(`${JSON.stringify(value, null, 2)}\n`);
const about = { name: 'gimtstore-web', version: '1.0.0' };
const engines = { node: '22.x' };
const archive = zip([
  // Without packages, but with a lock file: the hosting always installs what stands here.
  ['package.json', json({ ...about, private: true, engines, scripts: { start: 'node server.js' } })],
  ['package-lock.json', json({ ...about, lockfileVersion: 3, requires: true, packages: { '': { ...about, engines } } })],
  ['settings.json', json({ NEXT_PUBLIC_SITE_URL: site, API_ORIGIN: api, PROXY_SECRET })],
  ['server.js', readFileSync(join(frontend, 'hosting/server.cjs'))],
  ['app.pack', pack],
]);
const megabytes = (archive.length / 1e6).toFixed(1);
if (archive.length > LARGEST) throw new Error(`The zip would have ${megabytes} MB. The hosting takes ${LARGEST / 1e6} MB at once.`);
mkdirSync(join(root, 'dist'), { recursive: true });
writeFileSync(join(root, 'dist/hostinger-web.zip'), archive);
console.log(`dist/hostinger-web.zip: ${megabytes} MB, ${files.size} files inside. It holds PROXY_SECRET: nobody else may get it.`);
