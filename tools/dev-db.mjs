// Starts the project's private MariaDB on port 3311. The first start creates it, with the database and login
// from backend/.env. Its data lives in ~/.gimtstore, not in the project folder: a database must not sit on a
// removable or FAT32 drive.
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const slashes = (path) => path.replaceAll('\\', '/').replace(/\/$/, '');
const bin = `${slashes(process.env.XAMPP_DIR ?? 'C:/xampp')}/mysql/bin`;
const home = slashes(process.env.GIMT_DB_HOME ?? join(homedir(), '.gimtstore'));
const port = process.env.GIMT_DB_PORT ?? '3311';
const config = `${home}/my.ini`;
if (!existsSync(`${bin}/mysqld.exe`)) throw new Error(`Not found: ${bin}/mysqld.exe. Set XAMPP_DIR; see docs/SETUP.md`);

mkdirSync(home, { recursive: true });
if (!existsSync(config)) {
  const template = readFileSync(new URL('config/my.ini', import.meta.url), 'utf8');
  writeFileSync(config, template.replaceAll('{{HOME}}', home).replaceAll('{{PORT}}', port));
}

const args = [`--defaults-file=${config}`, '--console'];
if (!existsSync(`${home}/mysql/mysql`)) {
  const env = Object.fromEntries(
    readFileSync(new URL('../backend/.env', import.meta.url), 'utf8').matchAll(/^(DB_\w+)=(.*?)\s*$/gm).map((m) => [m[1], m[2]]),
  );
  const text = (value) => `'${value.replace(/['\\]/g, '\\$&')}'`;
  if (!/^\w+$/.test(env.DB_NAME ?? '') || !env.DB_USER || !env.DB_PASS) throw new Error('Set DB_NAME, DB_USER and DB_PASS in backend/.env first');
  console.log(`Creating a database server in ${home}/mysql`);
  execFileSync(`${bin}/mysql_install_db.exe`, [`--datadir=${home}/mysql`], { stdio: 'inherit' });
  // One line per statement, as --init-file wants. The second grant is for the databases of backend/tests.
  const user = `${text(env.DB_USER)}@'127.0.0.1'`;
  writeFileSync(`${home}/init.sql`, [
    `CREATE DATABASE IF NOT EXISTS ${env.DB_NAME} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`,
    `CREATE USER IF NOT EXISTS ${user} IDENTIFIED BY ${text(env.DB_PASS)};`,
    `GRANT ALL ON \`${env.DB_NAME}\`.* TO ${user};`,
    `GRANT ALL ON \`${env.DB_NAME.replaceAll('_', '\\_')}\\_test\\_%\`.* TO ${user};`,
  ].join('\n') + '\n');
  args.push(`--init-file=${home}/init.sql`);
}
spawn(`${bin}/mysqld.exe`, args, { stdio: 'inherit' }).on('exit', (code) => process.exit(code ?? 0));
