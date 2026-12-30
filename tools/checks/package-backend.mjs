// The zips for shared hosting (tools/package-backend.mjs): what is in them, and whether the API runs when they are unpacked.
// node tools/checks/package-backend.mjs
// It works in a folder of its own and asks no database.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crc32, inflateRawSync } from 'node:zlib';

let failed = 0;
function check(name, isRight, seen = '') {
  if (!isRight) failed++;
  console.log(isRight ? `  ok    ${name}` : `  FAIL  ${name}: ${typeof seen === 'string' ? seen : JSON.stringify(seen)}`);
}

/** Reads a zip from the list at its end, as unzip programs do. @returns {[string, Buffer, number][]} name, content, rights */
function unzip(path) {
  const zip = readFileSync(path);
  const end = zip.lastIndexOf(Buffer.from('PK\x05\x06', 'latin1'));
  const files = [];
  for (let i = 0, at = zip.readUInt32LE(end + 16); i < zip.readUInt16LE(end + 10); i++) {
    const [nameLength, extra, comment] = [28, 30, 32].map((field) => zip.readUInt16LE(at + field));
    const name = zip.toString('utf8', at + 46, at + 46 + nameLength);
    const start = zip.readUInt32LE(at + 42);
    const from = start + 30 + zip.readUInt16LE(start + 26) + zip.readUInt16LE(start + 28);
    const data = zip.subarray(from, from + zip.readUInt32LE(at + 20));
    const content = zip.readUInt16LE(at + 10) === 8 ? inflateRawSync(data) : data;
    if (crc32(content) !== zip.readUInt32LE(at + 16)) throw new Error(`${name} is damaged in ${path}`);
    files.push([name, content, zip.readUInt32LE(at + 38) >>> 16]);
    at += 46 + nameLength + extra + comment;
  }
  return files;
}

const root = fileURLToPath(new URL('../../', import.meta.url));
const folder = mkdtempSync(join(tmpdir(), 'gimt-package-'));
let server;
try {
  const { status, stderr } = spawnSync(process.execPath, [join(root, 'tools/package-backend.mjs'), `--out=${join(folder, 'zips')}`], { encoding: 'utf8' });
  if (status !== 0) throw new Error(stderr);
  const zips = readdirSync(join(folder, 'zips'));
  check('one zip for the code, the rest are pictures', zips.includes('hostinger-api.zip') && zips.includes('hostinger-media-1.zip') && zips.every((name) => /^hostinger-(api|media-\d+)\.zip$/.test(name)), zips);
  check('each fits through a browser', zips.every((name) => statSync(join(folder, 'zips', name)).size <= 9_000_000));

  const files = zips.flatMap((name) => unzip(join(folder, 'zips', name)));
  const names = files.map(([name]) => name);
  check('no file twice', new Set(names).size === names.length);
  check('only the two folders of the server, with "/"', names.every((name) => /^(public_html|backend)\/[^\\]+$/.test(name)), names.filter((name) => name.includes('\\')).slice(0, 3));
  check('usual rights', files.every(([, , rights]) => rights === 0o100644));
  check('the web root holds what belongs there', names.filter((name) => /^public_html\/(media\/\.|[^/]+$)/.test(name)).sort().join() === 'public_html/.htaccess,public_html/index.php,public_html/media/.htaccess,public_html/robots.txt');
  const needed = ['bin/console.php', 'config/config.php', 'database/schema.sql', 'database/seeds/content/design.php', 'routes/core.php', 'src/bootstrap.php', '.htaccess', '.env.hostinger.example'];
  check('the private part is complete', needed.every((name) => names.includes(`backend/${name}`)), needed.filter((name) => !names.includes(`backend/${name}`)));
  const wrong = names.filter((name) => /\/\.env$|\/\.env\.example|^backend\/(tests|storage|public)\/|\/cache\/|\.(log|eml|sql\.gz|gimtbackup|mjs)$|router\.php/.test(name) || /^public_html\/(?!media\/).*\.(sql|zip)$/.test(name));
  check('nothing private, no tests, logs or caches', wrong.length === 0, wrong.slice(0, 5));

  for (const [name, content] of files) {
    const file = join(folder, name);
    if (!existsSync(dirname(file))) mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content);
  }
  writeFileSync(join(folder, 'backend/.env'), readFileSync(join(folder, 'backend/.env.hostinger.example'), 'utf8')
    .replace(/^PUBLIC_DIR=.*$/m, `PUBLIC_DIR=${join(folder, 'public_html').replaceAll('\\', '/')}`)
    .replace(/^PROXY_SECRET=.*$/m, `PROXY_SECRET=${'k'.repeat(40)}`)
    .replace(/^DB_HOST=.*$/m, 'DB_HOST=127.0.0.1\nDB_PORT=9')); // nobody answers there
  const php = process.platform === 'win32' ? `${process.env.XAMPP_DIR ?? 'C:/xampp'}/php/php.exe` : 'php';
  const port = await new Promise((done) => {
    const probe = createServer().listen(0, '127.0.0.1', () => {
      const { port: free } = probe.address();
      probe.close(() => done(free));
    });
  });
  server = spawn(php, ['-S', `127.0.0.1:${port}`, '-t', join(folder, 'public_html')], { cwd: folder, stdio: 'ignore' });
  const get = (path, headers = {}) => fetch(`http://127.0.0.1:${port}${path}`, { redirect: 'manual', headers });
  for (const until = Date.now() + 10000; !(await get('/robots.txt').then(() => true, () => false)); ) {
    if (Date.now() > until) throw new Error('PHP does not start.');
    await new Promise((done) => setTimeout(done, 100));
  }
  const robots = await get('/robots.txt');
  check('search engines are told to stay away', robots.status === 200 && /^Disallow: \/$/m.test(await robots.text()));
  const front = await get('/');
  check('the front page leads to the shop', front.status === 302 && front.headers.get('location') === 'https://gimt.store/', front.headers.get('location'));
  const direct = await get('/api/v1/nothing');
  check('index.php finds the private part beside it', direct.status === 404 && (await direct.json()).error?.code === 'not_found', direct.status);
  check('what is asked for directly is not for search engines', direct.headers.get('x-robots-tag') === 'noindex');
  check('what the shop asks for is', (await get('/api/v1/nothing', { 'X-Gimt-Proxy': 'k'.repeat(40) })).headers.get('x-robots-tag') === null);
  const broken = await get('/api/v1/site');
  const text = await broken.text();
  check('without a database: an error that tells nothing', broken.status >= 500 && !/SQLSTATE|backend|kkkk/.test(text), text.slice(0, 300));
  check('missing folders are made, in the private part', existsSync(join(folder, 'backend/storage/logs')) && !existsSync(join(folder, 'public_html/storage')));
} finally {
  server?.kill();
  rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
console.log(failed === 0 ? 'All right.' : `${failed} failed.`);
process.exitCode = failed === 0 ? 0 : 1;
