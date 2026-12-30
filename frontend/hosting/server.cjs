'use strict';
/**
 * Starts the finished shop on a hosting that loads this file itself, such as LiteSpeed's lsnode.js. It replaces
 * http.Server.listen, takes only the first one and wants it within three seconds: so this listens at once and loads Next with
 * the first page. Packed by tools/package-frontend.mjs as server.js.
 *
 * Settings come from the environment, else from settings.json beside this file:
 * NEXT_PUBLIC_SITE_URL, API_ORIGIN, PROXY_SECRET, and VISITOR_HEADER where the last address in X-Forwarded-For is not the visitor.
 */
const { createHash } = require('node:crypto');
const dns = require('node:dns');
const { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } = require('node:fs');
const http = require('node:http');
const https = require('node:https');
const { isIP } = require('node:net');
const { networkInterfaces } = require('node:os');
const { dirname, join } = require('node:path');
const { brotliDecompressSync } = require('node:zlib');

const TIMEOUT_MS = 120_000;
const LOOK_FOR_API_MS = 3_000;
const LOOK_AGAIN_MS = 60_000;

const file = join(__dirname, 'settings.json');
for (const [name, value] of Object.entries(existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {})) process.env[name] ||= value;
process.env.NODE_ENV = 'production';
const { NEXT_PUBLIC_SITE_URL, API_ORIGIN, PROXY_SECRET, VISITOR_HEADER = 'X-Forwarded-For' } = process.env;
if (!NEXT_PUBLIC_SITE_URL || !API_ORIGIN) throw new Error('NEXT_PUBLIC_SITE_URL or API_ORIGIN is missing: see settings.json');

const shop = new URL(NEXT_PUBLIC_SITE_URL);
const api = new URL(API_ORIGIN);
const client = api.protocol === 'https:' ? https : http;
const kept = new client.Agent({ keepAlive: true });
const single = new client.Agent();

/**
 * The address of the API on this very computer, when it is here. The name leads to the CDN in front of it, which takes a shop
 * that asks for many visitors at once for an attack and locks it out. Only somebody with the certificate of the API is believed.
 */
let apiHere;
const { lookup } = dns;
dns.lookup = (name, options, done = options) => {
  if (!apiHere || name !== api.hostname) return lookup(name, options, done);
  const family = isIP(apiHere);
  return process.nextTick(() => (options.all ? done(null, [{ address: apiHere, family }]) : done(null, apiHere, family)));
};

const answersAt = (address) =>
  new Promise((resolve, reject) => {
    const ask = client.get({ host: address, port: api.port, path: '/robots.txt', servername: api.hostname, headers: { Host: api.host }, agent: false, timeout: LOOK_FOR_API_MS }, (answer) => {
      answer.resume();
      if (answer.statusCode === 200) resolve(address);
      else reject(new Error(`${address}: ${answer.statusCode}`));
    });
    ask.on('timeout', () => ask.destroy(new Error(`${address}: timeout`)));
    ask.on('error', reject);
  });

async function lookForApi() {
  if (api.protocol !== 'https:') return;
  const own = Object.values(networkInterfaces()).flat().filter(({ internal, family }) => !internal && family === 'IPv4').slice(0, 20);
  const found = await Promise.any(['127.0.0.1', ...own.map(({ address }) => address)].map(answersAt)).catch(({ errors }) => {
    if (apiHere !== null) console.log(`The API is asked through its public address. ${errors.map(({ message }) => message).slice(0, 5).join(', ')}`);
    return null;
  });
  if (found && !apiHere) console.log(`The API is on this computer: ${found}`);
  apiHere = found;
}
const apiFound = lookForApi();
setInterval(lookForApi, LOOK_AGAIN_MS).unref();

/** Go to PHP. Not as rewrites of Next: those keep a whole upload in memory, and cannot add the secret. */
const TO_API = /^\/(api\/v1|media|feeds)(\/|$)/;
const PERSONAL = /^\/(account|admin|cart|checkout|forgot-password|login|register|reset-password|track-order|unsubscribe|verify-email|wishlist)(\/|$)/;
const MAY_BE_KEPT = /^\/(_next|fonts|images)\/|\.(ico|txt|webmanifest|xml)$/;
/** They belong to one connection, not to the message. */
const OF_THE_CONNECTION = ['connection', 'keep-alive', 'proxy-connection', 'transfer-encoding', 'upgrade', 'te', 'trailer', 'expect', 'alt-svc'];

/** What stands before the last address can be made up by the visitor. Only the web server of the hosting is believed, not a visitor who comes directly. */
function visitorOf(req) {
  const plain = (address) => address?.trim().replace(/^::ffff:/i, '');
  const peer = plain(req.socket.remoteAddress);
  if (peer && peer !== '::1' && !peer.startsWith('127.')) return peer;
  const named = [VISITOR_HEADER, 'X-Real-IP'].map((name) => plain(req.headers[name.toLowerCase()]?.split(',').at(-1)));
  return named.find((address) => address && isIP(address)) ?? peer ?? '127.0.0.1';
}

function passOn(req, res, isRetry = false) {
  const headers = { ...req.headers, host: api.host };
  if (PROXY_SECRET) headers['x-gimt-proxy'] = PROXY_SECRET;
  const isReading = req.method === 'GET' || req.method === 'HEAD';
  const isChunked = 'transfer-encoding' in headers;
  for (const name of OF_THE_CONNECTION) delete headers[name];
  // A length without its body would make the API take the next visitor's request on this connection for the body.
  if (isReading) delete headers['content-length'];
  else if (isChunked) headers['transfer-encoding'] = 'chunked';
  else if (!('content-length' in headers)) headers['content-length'] = '0';

  // The other side may close a kept connection at the moment it is used. Only reading may be repeated then; the rest gets a fresh one.
  const { protocol, hostname, port } = api;
  const out = client.request({ protocol, hostname, port, method: req.method, path: req.url, headers, agent: isReading ? kept : single, timeout: TIMEOUT_MS });
  let isAnswered = false;
  const leave = () => out.destroy();
  res.on('close', leave);
  out.on('timeout', () => out.destroy(new Error('timeout')));
  out.on('response', (answer) => {
    isAnswered = true;
    const raw = answer.rawHeaders;
    res.writeHead(answer.statusCode, answer.statusMessage, raw.filter((_, i) => !OF_THE_CONNECTION.includes(raw[i - (i % 2)].toLowerCase())));
    answer.on('error', () => res.destroy());
    answer.pipe(res);
  });
  out.on('error', (error) => {
    if (isAnswered || res.destroyed) return;
    if (!isRetry && isReading && out.reusedSocket) {
      res.off('close', leave);
      passOn(req, res, true);
      return;
    }
    console.error(`API: ${req.method} ${req.url.split('?', 1)[0]}: ${error.code ?? error.message}`);
    // An upload that is still coming would block the connection for the next request.
    res.writeHead(502, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', Connection: 'close' });
    res.end(JSON.stringify({ error: { code: 'unreachable', message: 'The shop did not answer. Please try again in a moment.' } }));
  });
  if (isReading) out.end();
  else req.pipe(out);
}

/**
 * The folder of the shop, unpacked by the first start after an upload. Its name comes from the content, so nothing of an older
 * package is mixed in, and it appears all at once: of two processes that start together the slower one throws its copy away.
 */
function unpack() {
  const pack = readFileSync(join(__dirname, 'app.pack'));
  const folder = join(__dirname, `app-${createHash('sha256').update(pack).digest('hex').slice(0, 12)}`);
  if (existsSync(folder)) return folder;
  const draft = `${folder}.${process.pid}`;
  const content = brotliDecompressSync(pack);
  let at = 4 + content.readUInt32LE(0);
  for (const [path, size] of JSON.parse(content.toString('utf8', 4, at))) {
    mkdirSync(dirname(join(draft, path)), { recursive: true });
    writeFileSync(join(draft, path), content.subarray(at, (at += size)));
  }
  try {
    renameSync(draft, folder);
  } catch (error) {
    rmSync(draft, { recursive: true, force: true });
    if (!existsSync(folder)) throw error;
  }
  return folder;
}

async function startNext() {
  const folder = unpack();
  process.chdir(folder);
  const { config } = JSON.parse(readFileSync(join(folder, 'build/required-server-files.json'), 'utf8'));
  process.env.__NEXT_PRIVATE_STANDALONE_CONFIG = JSON.stringify({ ...config, cacheHandler: join(folder, 'cache.cjs') });
  // Next takes its own address from here, not from a request: no redirect can lead to an inner one.
  const app = require(join(folder, 'node_modules/next'))({ dev: false, dir: folder, hostname: shop.hostname, port: Number(shop.port) || (shop.protocol === 'https:' ? 443 : 80) });
  await app.prepare();
  return app.getRequestHandler();
}
let starting;

async function answer(req, res) {
  const path = req.url.split('?', 1)[0];
  if (req.headers.host?.toLowerCase() === `www.${shop.host}`) {
    res.writeHead(301, { Location: shop.origin + (path.startsWith('/') ? req.url : '/'), 'Cache-Control': 'public, max-age=3600' });
    res.end();
    return;
  }
  await apiFound;
  // From here on there is one address, and it is the right one.
  req.headers['x-forwarded-for'] = visitorOf(req);
  delete req.headers['x-real-ip'];
  if (TO_API.test(path)) {
    passOn(req, res);
    return;
  }
  req.headers.host = shop.host;
  req.headers['x-forwarded-proto'] = shop.protocol.slice(0, -1);
  // Next allows shared caches to keep pages. A CDN would do so beyond the next deployment, whose scripts have other names.
  if (!MAY_BE_KEPT.test(path)) res.setHeader('Cache-Control', PERSONAL.test(path) ? 'private, no-store' : 'private, no-cache');
  // The rules of next.config.ts for pictures count for one that is missing, too: it would stay missing for a week.
  const { writeHead } = res;
  res.writeHead = (status, ...rest) => {
    if (status >= 400) res.setHeader('Cache-Control', 'private, no-store');
    return writeHead.call(res, status, ...rest);
  };
  // When it could not start, the next visitor tries again.
  starting ??= startNext().catch((error) => {
    starting = undefined;
    throw error;
  });
  await (await starting)(req, res);
}

const server = http.createServer((req, res) => {
  answer(req, res).catch((error) => {
    console.error(error);
    if (!res.headersSent) res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'Retry-After': '10' });
    res.end('The shop cannot be shown right now. Please try again in a moment.');
  });
});
// Longer than the web server in front keeps a connection: otherwise it could use one that is being closed here.
server.keepAliveTimeout = 75_000;
server.listen(process.env.PORT || 3000);
