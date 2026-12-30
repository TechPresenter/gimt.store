// The backend as zips for shared hosting, see docs/HOSTINGER.md. Unpacked in one folder they give
//   public_html/  the web root: index.php, .htaccess, robots.txt and media
//   backend/      what nobody may open: code, settings and storage
// node tools/package-backend.mjs [--ebooks=database] [--out=folder]
//   dist/hostinger-api.zip              the code
//   dist/hostinger-media-1.zip, -2 …    pictures
//   dist/hostinger-ebooks-1.zip, -2 …   with --ebooks: the files of the e-books in that database
import { spawnSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { zip } from './zip.mjs';

/** File managers of a hosting take about 10 MB at once. */
const LARGEST = 9_000_000;
const CODE = ['bin', 'config', 'database', 'routes', 'src'];

const backend = fileURLToPath(new URL('../backend/', import.meta.url));
const option = (name) => process.argv.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
const out = resolve(option('out') ?? fileURLToPath(new URL('../dist/', import.meta.url)));

/** [path in the zip, file here] of everything below a folder of backend/. `skip`: paths inside the folder that stay behind. */
function below(folder, target, skip = () => false) {
  const from = join(backend, folder);
  return readdirSync(from, { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
    .map((file) => [file.slice(from.length + 1).replaceAll('\\', '/'), file])
    .filter(([path]) => !skip(path))
    .map(([path, file]) => [`${target}/${path}`, file]);
}

/** The files of the e-books in a database: paid books lie in storage, together with those of other databases. */
function ebooks(database) {
  const php = process.platform === 'win32' ? `${process.env.XAMPP_DIR ?? 'C:/xampp'}/php/php.exe` : 'php';
  const code = "require 'src/bootstrap.php'; echo json_encode([Gimt\\Core\\Config::storage('ebooks'), Gimt\\Core\\Db::column('SELECT DISTINCT storage_path FROM digital_files')]);";
  const { status, stdout, stderr } = spawnSync(php, ['-r', code], { cwd: backend, env: { ...process.env, DB_NAME: database }, encoding: 'utf8' });
  if (status !== 0) throw new Error(`The e-books of "${database}" could not be read: ${stdout}${stderr}`.slice(0, 500));
  const [folder, paths] = JSON.parse(stdout);
  return paths.map((path) => [`backend/storage/ebooks/${path}`, join(folder, path)]);
}

function save(name, entries) {
  const archive = zip(entries);
  writeFileSync(join(out, name), archive);
  const note = archive.length > LARGEST ? ' Too large for the upload in a browser: use SFTP.' : '';
  console.log(`${name}: ${entries.length} files, ${(archive.length / 1e6).toFixed(1)} MB.${note}`);
}

/** Pictures and PDF files hardly get smaller in a zip, so their own size decides what fits into one. */
function saveParts(name, files) {
  let part = [];
  let size = 0;
  let number = 0;
  const finish = () => part.length > 0 && save(`${name}-${++number}.zip`, part);
  for (const [path, file] of files) {
    const content = readFileSync(file);
    const needs = content.length + 2 * Buffer.byteLength(path) + 100;
    if (size + needs > LARGEST) {
      finish();
      [part, size] = [[], 0];
    }
    part.push([path, content]);
    size += needs;
  }
  finish();
}

mkdirSync(out, { recursive: true });
for (const old of readdirSync(out)) if (/^hostinger-(api|(media|ebooks)-\d+)\.zip$/.test(old)) rmSync(join(out, old));

const code = [
  ...['index.php', '.htaccess', 'robots.txt', 'media/.htaccess'].map((path) => [`public_html/${path}`, join(backend, 'public', path)]),
  ...['.htaccess', '.env.hostinger.example'].map((path) => [`backend/${path}`, join(backend, path)]),
  // The drawings behind the sample pictures are needed on the computer of a developer only.
  ...CODE.flatMap((folder) => below(folder, `backend/${folder}`, (path) => path.startsWith('seeds/artwork/'))),
];
save('hostinger-api.zip', code.map(([path, file]) => [path, readFileSync(file)]));
saveParts('hostinger-media', below('public/media', 'public_html/media', (path) => path.startsWith('cache/') || basename(path).startsWith('.')));
if (option('ebooks')) saveParts('hostinger-ebooks', ebooks(option('ebooks')));
