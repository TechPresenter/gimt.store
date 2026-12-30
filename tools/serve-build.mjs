// Serves the production build of the shop on http://localhost:3100: quick pages and little memory, but no live code changes.
// The build comes first, see docs/SETUP.md. There can be two builds, .next-build and .next-build-b: the newer one is served, so the
// shop can stay open while the other one is made.
import { cpSync, existsSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const frontend = fileURLToPath(new URL('../frontend/', import.meta.url));
const age = (name) => statSync(`${frontend}${name}/BUILD_ID`).mtimeMs;
const [name] = ['.next-build', '.next-build-b']
  .filter((folder) => existsSync(`${frontend}${folder}/BUILD_ID`) && existsSync(`${frontend}${folder}/standalone/server.js`))
  .sort((a, b) => age(b) - age(a));
if (!name) throw new Error('There is no build yet; see docs/SETUP.md.');
const build = `${frontend}${name}/`;
const server = `${build}standalone/`;

// Next leaves these two folders out of its standalone server.
cpSync(`${frontend}public`, `${server}public`, { recursive: true });
cpSync(`${build}static`, `${server}${name}/static`, { recursive: true });

Object.assign(process.env, { NODE_ENV: 'production', HOSTNAME: '::', PORT: process.env.PORT ?? '3100' });
process.chdir(server);
await import(new URL(`../frontend/${name}/standalone/server.js`, import.meta.url).href);
