// An API on a database of its own, for browser checks that save something: nothing of the shop is touched.
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BASE } from './browser.mjs';

const backend = fileURLToPath(new URL('../backend/', import.meta.url));
const HEADERS = { 'X-GIMT-Client': 'web', Origin: BASE };

/** A value of backend/.env, for the logins of the sample staff. */
export const secret = (name) => readFileSync(join(backend, '.env'), 'utf8').match(new RegExp(`^${name}=(.+?)\\s*$`, 'm'))?.[1];

/** Creates the database with sample data and starts PHP on a free port. stop() removes both. */
export async function startApi(database) {
  if (!database.includes('test')) throw new Error('The name of the database must contain "test".');
  const php = `${process.env.XAMPP_DIR ?? 'C:/xampp'}/php/php.exe`;
  const folder = mkdtempSync(join(tmpdir(), 'gimt-check-'));
  const env = { ...process.env, APP_URL: BASE, DB_NAME: database, STORAGE_DIR: join(folder, 'storage'), MEDIA_DIR: join(folder, 'media'), MAIL_DRIVER: 'log', PHP_CLI_SERVER_WORKERS: '4' };
  mkdirSync(env.STORAGE_DIR);
  mkdirSync(env.MEDIA_DIR);
  const run = (...command) => {
    const { status, stdout, stderr } = spawnSync(php, command, { cwd: backend, env, encoding: 'utf8' });
    if (status !== 0) throw new Error(`php ${command.join(' ')}: ${stdout}${stderr}`.slice(0, 1500));
  };
  const sql = (statement) => run('-r', `require 'src/bootstrap.php'; Gimt\\Core\\Db::connect('')->exec('${statement}');`);
  sql(`DROP DATABASE IF EXISTS ${database}`);
  sql(`CREATE DATABASE ${database} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  run('bin/console.php', 'migrate');
  run('bin/console.php', 'seed');
  const port = await new Promise((resolve) => {
    const probe = createServer().listen(0, '127.0.0.1', () => {
      const { port: free } = probe.address();
      probe.close(() => resolve(free));
    });
  });
  const server = spawn(php, ['-S', `127.0.0.1:${port}`, '-t', 'public', 'public/router.php'], { cwd: backend, env, stdio: 'ignore' });
  const url = `http://127.0.0.1:${port}`;
  const stop = () => {
    server.kill();
    sql(`DROP DATABASE IF EXISTS ${database}`);
    rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  };
  for (const end = Date.now() + 20000; !(await fetch(`${url}/api/v1/site`).then((res) => res.ok, () => false)); ) {
    if (Date.now() > end) {
      stop();
      throw new Error('The API of the check does not start.');
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  return { url, stop };
}

/** Leads every API request of a browser window to the API of the check, and signs somebody in to the panel. */
export async function signInTo(api, context, email, password) {
  await context.route('**/api/v1/**', async (route) => {
    const response = await route.fetch({ url: route.request().url().replace(BASE, api.url), timeout: 60000 }).catch(() => null);
    await (response ? route.fulfill({ response }) : route.abort()).catch(() => {});
  });
  // The shop that runs here is not the one that is changed.
  await context.route('**/admin/design/refresh', (route) => (route.request().method() === 'POST' ? route.fulfill({ json: {} }) : route.fallback()));
  const answer = await context.request.post(`${api.url}/api/v1/admin/login`, { data: { email, password }, headers: HEADERS });
  if (!answer.ok()) throw new Error(`Signing in as ${email}: ${answer.status()}`);
  await context.addCookies((await context.cookies(api.url)).map(({ name, value }) => ({ name, value, url: BASE })));
}
