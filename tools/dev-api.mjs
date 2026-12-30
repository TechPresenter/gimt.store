// Serves backend/public on http://127.0.0.1:8095 with XAMPP's Apache. The config comes from tools/config/httpd.conf.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const slashes = (path) => path.replaceAll('\\', '/').replace(/\/$/, '');
const root = slashes(fileURLToPath(new URL('..', import.meta.url)));
const xampp = slashes(process.env.XAMPP_DIR ?? 'C:/xampp');
const folders = { ROOT: root, APACHE: `${xampp}/apache`, PHP: `${xampp}/php` };
const bin = `${folders.APACHE}/bin/httpd.exe`;
if (!existsSync(bin)) throw new Error(`Not found: ${bin}. Set XAMPP_DIR; see docs/SETUP.md`);

const template = readFileSync(`${root}/tools/config/httpd.conf`, 'utf8');
const config = `${root}/.runtime/httpd.conf`;
mkdirSync(`${root}/.runtime`, { recursive: true });
writeFileSync(config, template.replace(/\{\{(\w+)\}\}/g, (_, name) => folders[name]));

// PHP extensions such as curl load their DLLs from the PHP folder.
const env = { ...process.env, PATH: `${folders.PHP};${process.env.PATH}` };
spawn(bin, ['-f', config], { stdio: 'inherit', env }).on('exit', (code) => process.exit(code ?? 0));
