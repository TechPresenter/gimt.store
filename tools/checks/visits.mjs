// The part of the shop that counts visits (frontend/src/lib/visits), on a small page of its own: nothing of the shop runs or is touched.
// node tools/checks/visits.mjs
import { createRequire, registerHooks, stripTypeScriptTypes } from 'node:module';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { brotliCompressSync, gzipSync } from 'node:zlib';
import { launch } from '../browser.mjs';

const LIB = new URL('../../frontend/src/lib/', import.meta.url);
registerHooks({ resolve: (name, context, next) => next(/^\.\.?\/[\w/-]+$/.test(name) && context.parentURL?.includes('/frontend/src/lib/') ? `${name}.ts` : name, context) });
const load = (name) => import(new URL(`visits/${name}.ts`, LIB));
const source = (name) => stripTypeScriptTypes(readFileSync(new URL(`${name}.ts`, LIB), 'utf8'));

let failed = 0;
const same = (what, is, wanted) => {
  if (JSON.stringify(is) !== JSON.stringify(wanted)) throw new Error(`${what}: ${JSON.stringify(is)} instead of ${JSON.stringify(wanted)}`);
};
const expect = (condition, message) => { if (!condition) throw new Error(message); };
async function run(name, check) {
  try {
    await check();
    console.log(`  ok    ${name}`);
  } catch (error) {
    failed++;
    console.log(`  FAIL  ${name}: ${String(error.message ?? error).split('\n')[0]}`);
  }
}
const ID = /^[A-Za-z0-9]{22}$/;
const MINUTE = 60_000;
const NOON = Date.parse('2026-12-28T12:00:00+05:30');

// ── Rules without a browser ────────────────────────────────
const { newId } = await load('id');
const { visitAt, isReturning } = await load('visit');
const { pageKind } = await load('page-kind');
const { nextMark, Stopwatch } = await load('stopwatch');
const { entryOf } = await load('arrival');
const { inpOf, shiftWindows } = await load('vitals');
const { searchWords } = await load('words');
const { answersAfter, answerTo, groupsInUse, groupsToAsk } = await import(new URL('consent.ts', LIB));

await run('numbers are random and well formed', () => {
  const ids = Array.from({ length: 5000 }, newId);
  expect(ids.every((id) => ID.test(id)) && new Set(ids).size === 5000, 'not 22 letters and digits, or twice the same');
});
await run('a visit ends after 30 minutes, at midnight in India and with a new campaign', () => {
  const first = visitAt(null, NOON, 'a', false);
  same('29 minutes later', visitAt(first, NOON + 29 * MINUTE, '', false).id, first.id);
  same('the same campaign again', visitAt(first, NOON + MINUTE, 'a', false).id, first.id);
  for (const [what, next] of [['pause', visitAt(first, NOON + 30 * MINUTE, '', false)], ['campaign', visitAt(first, NOON + MINUTE, 'b', false)]]) {
    expect(next.id !== first.id && next.visitor === first.visitor, `${what}: a new visit of the same visitor`);
  }
  const late = visitAt(null, Date.parse('2026-12-28T23:59:00+05:30'), '', false);
  const night = visitAt(late, Date.parse('2026-12-29T00:01:00+05:30'), '', false);
  expect(night.id !== late.id && night.visitor !== late.visitor, 'midnight: a new visit and a new visitor');
});
await run('only who agreed is known again, and for 13 months at most', () => {
  const day = 1440 * MINUTE;
  const plain = visitAt(null, NOON, '', false);
  const agreed = visitAt(plain, NOON + MINUTE, '', true);
  same('number after the yes', agreed.visitor, plain.visitor);
  expect(!isReturning(agreed), 'the first visit is no return');
  const later = visitAt(agreed, NOON + 40 * day, '', true);
  expect(later.visitor === agreed.visitor && isReturning(later), 'known again after 40 days');
  expect(visitAt(later, NOON + 396 * day, '', true).visitor !== agreed.visitor, 'forgotten after 13 months');
  const taken = visitAt(later, NOON + 40 * day + MINUTE, '', false);
  expect(taken.visitor !== agreed.visitor && !taken.kept && !isReturning(taken), 'forgotten at once after a no');
});
await run('kinds of pages', () => {
  const kinds = { '/': 'home', '/product/a': 'product', '/category/a/b': 'category', '/shop': 'listing', '/exam/upsc': 'listing', '/wishlist': 'listing', '/search': 'search', '/cart': 'cart', '/checkout/result': 'checkout', '/login': 'account', '/account/orders': 'account', '/policies/privacy': 'content', '/p/sale': 'content', '/partnership': 'content', '/shopping': 'other' };
  for (const [path, kind] of Object.entries(kinds)) same(path, pageKind(path), kind);
});
await run('time in use and the moments of the messages', () => {
  same('marks', [0, 10_000, 29_999, 30_000, 60_000, 119_999, 120_000, 300_000].map(nextMark), [10_000, 30_000, 30_000, 60_000, 120_000, 120_000, 240_000, 480_000]);
  const watch = new Stopwatch();
  watch.go(0);
  watch.go(20_000);
  same('ends 30 seconds after the last touch', [watch.read(25_000), watch.read(900_000), watch.left(45_000), watch.left(60_000)], [25_000, 50_000, 5000, 0]);
  watch.stop(900_000);
  same('stands', [watch.read(990_000), watch.left(990_000)], [50_000, 0]);
});
await run('where a visit comes from', () => {
  const at = (address, referrer) => entryOf(new URL(address), referrer);
  same('Google Ads', at('https://gimt.store/shop?utm_source=google&utm_medium=&gclid=Cj0&x=1', 'https://www.google.com/search?q=secret#a'), { referrer: 'https://www.google.com/search', tags: { utm_source: 'google', gclid: '1' } });
  same('own page', at('https://gimt.store/?utm_source=banner', 'https://www.gimt.store/shop'), { referrer: '', tags: {} });
  same('an app', at('https://gimt.store/', 'android-app://com.whatsapp/'), { referrer: 'android-app://com.whatsapp/', tags: {} });
  same('nowhere', at('https://gimt.store/', ''), { referrer: '', tags: {} });
});
await run('INP and CLS as web.dev defines them', () => {
  same('no interaction', inpOf([], 0), undefined);
  same('the worst one', inpOf([80, 400, 120], 49), 400);
  same('one in 50 is left out', inpOf([80, 400, 120], 50), 120);
  const shifts = shiftWindows();
  for (const [at, value] of [[100, 0.1], [900, 0.1], [1800, 0.05], [2800, 0.2]]) shifts.add(at, value);
  same('a gap of a second ends a window', Math.round(shifts.worst() * 1000), 250);
  const long = shiftWindows();
  for (let at = 0; at < 9000; at += 900) long.add(at, 0.01);
  same('a window lasts five seconds', Math.round(long.worst() * 1000), 60);
});
await run('search words without contact details', () => {
  same('kept', ['NCERT 2026', '9788177098877', 'class 10'].map(searchWords), ['NCERT 2026', '9788177098877', 'class 10']);
  same('left out', ['98765 43210', 'call +91 9876543210'].map(searchWords), ['…', 'call …']);
});
await run('visitors are asked only for what is in use', () => {
  const ids = (some) => ({ ga4_id: '', gtm_id: '', meta_pixel_id: '', clarity_id: '', ...some });
  const asked = (some, recognises) => groupsToAsk(groupsInUse(ids(some), []), recognises);
  same('nothing in use', asked({}, false), []);
  same('only recognition', asked({}, true), ['analytics']);
  same('Meta and recognition', asked({ meta_pixel_id: '1' }, true), ['analytics', 'marketing']);
  same('Google and recognition', asked({ ga4_id: 'G-1' }, true), ['analytics']);
});
await run('a yes to being recognised is none to Google, which is added later', () => {
  const group = ['analytics'];
  const yes = answersAfter(group, group, {}, true);
  same('recognised', [answerTo('analytics', yes, true), answerTo('analytics', yes, false)], [true, undefined]);
  same('a no holds for both', [true, false].map((only) => answerTo('analytics', answersAfter([], group, yes, true), only)), [false, false]);
  const all = answersAfter(group, group, yes, false);
  same('a yes to statistics holds for both', [true, false].map((only) => answerTo('analytics', all, only)), [true, true]);
  same('and can be taken back', [true, false].map((only) => answerTo('analytics', answersAfter([], group, all, true), only)), [false, false]);
});
await run('the counter stays small', async () => {
  const { minify } = createRequire(import.meta.url)('../../frontend/node_modules/next/dist/compiled/terser');
  const parts = (names) => names.map((name, i) => source(name).replace(/^import\b[^;]*;$/gm, '').replace(/^export /gm, '').replace(/\bKEY\b/g, `KEY${i}`)).join('\n');
  const size = async (names, kept) => {
    const { code } = await minify(`(()=>{${parts(names.map((name) => name.replace('./', 'visits/')))}\nwindow.kept=[${kept}]})()`, { ecma: 2022, compress: { passes: 3 }, mangle: true });
    return [gzipSync(code).length, brotliCompressSync(code).length];
  };
  const [late, lateBr] = await size(['./id', './visit', './stopwatch', './arrival', './words', './clicks', './vitals', './counter'], 'startCounter');
  const [always] = await size(['storage', './staff', './skip', './page-kind', './index'], 'startCounting,countGoal,recogniseVisitor,pageChanged,pageKind');
  console.log(`        the counter: ${late} bytes with gzip, ${lateBr} with brotli, loaded when the page is ready; part of every page: ${always} bytes`);
  expect(late < 4600, `${late} bytes`);
});

// ── In a browser ───────────────────────────────────────────
const TITLES = { '/': 'Home', '/product/atlas': 'School Atlas', '/product/atlas-2': 'School Atlas', '/account/orders/GIMT1001': 'Order GIMT1001 | GIMT.Store' };
const page = (path) => `<!doctype html><html lang="en"><title>${TITLES[path] ?? 'Page'}</title><style>button{width:160px;height:40px}.box{height:60px}</style>
<header><span role="timer" id="clock">0</span></header>
<main>
  <button id="dead" type="button">Compare <span>3</span></button>
  <button id="works" type="button">Add to cart</button>
  <span data-fast-clicks><button id="plus" type="button">+</button></span>
  <button id="call" type="button">Call 98765 43210 now</button>
  <button id="again" type="button" data-clarity-mask="true">Hello, Asha</button>
  <button id="number" type="button" aria-label="Copy GIMT1001"><svg width="9" height="9"></svg></button>
  <p id="price"><b id="badge">50 % off</b></p>
  <p id="long">A long text that people read, mark and click into while they read it, which is no sign of trouble at all.</p>
  <img id="picture" alt="" width="80" height="40"><input id="range" type="range"><div id="empty" class="box"></div>
  <a id="tel" href="tel:+919876543210">Call us</a> <a id="mail" href="mailto:help@gimt.store">Write</a> <a id="wa" href="https://wa.me/919625446477?text=Hi">Chat</a>
  <a id="share" href="https://wa.me/?text=Look">WhatsApp</a> <a id="out" href="https://www.youtube.com/@gimt">YouTube</a> <a id="pdf" href="/api/v1/products/atlas/sample">Sample</a> <a id="inside" href="/shop">Shop</a>
  <div style="height:3000px"></div>
</main>
<script type="module">
  import * as visits from '/lib/visits';
  window.visits = visits;
  works.onclick = () => works.toggleAttribute('data-added');
  setInterval(() => (clock.textContent = Number(clock.textContent) + 1), 200);
  document.querySelectorAll('a').forEach((link) => link.addEventListener('click', (event) => event.preventDefault()));
  window.go = (path, title) => { history.pushState(null, '', path); document.title = title; scrollTo(0, 0); visits.pageChanged(); };
  const query = new URLSearchParams(location.search);
  if (query.has('agreed')) visits.recogniseVisitor(true);
  if (query.has('goal')) visits.countGoal({ name: 'view_item', product_id: 7 });
  visits.startCounting(query.has('skips_staff'));
</script>`;

/** Every message, oldest first. */
let got = [];
const server = createServer((request, response) => {
  const { pathname } = new URL(request.url, 'http://localhost');
  if (request.method === 'POST') {
    let text = '';
    request.on('data', (part) => (text += part)).on('end', () => {
      if (pathname === '/api/v1/visits') got.push({ ...JSON.parse(text), headers: request.headers });
      response.writeHead(204).end();
    });
  } else if (pathname === '/lib/visits') response.writeHead(302, { Location: '/lib/visits/index' }).end();
  else if (pathname.startsWith('/lib/')) response.writeHead(200, { 'Content-Type': 'text/javascript' }).end(source(pathname.slice(5)));
  else response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Set-Cookie': 'gimt_session=secret' }).end(page(pathname));
});
const port = await new Promise((resolve, reject) => {
  let next = 3185;
  server.on('error', () => (next < 3189 ? server.listen(++next, '127.0.0.1') : reject(new Error('Ports 3185 to 3189 are taken.'))));
  server.listen(next, '127.0.0.1').on('listening', () => resolve(next));
});
const BASE = `http://127.0.0.1:${port}`;
const browser = await launch();
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(read, message, ms = 5000) {
  for (const end = Date.now() + ms; ; await wait(25)) {
    const value = read();
    if (value) return value;
    if (Date.now() > end) throw new Error(`${message}; got ${JSON.stringify(got.map(({ headers: _, ...rest }) => rest)).slice(0, 900)}`);
  }
}
const message = (test, what) => until(() => got.find(test), what);
const clicksOf = (kind) => Object.fromEntries(got.flatMap(({ clicks = [] }) => clicks).filter((click) => click.kind === kind).map(({ target, count }) => [target, count]));
const goals = () => got.flatMap(({ events = [] }) => events).map(({ id: _, ...goal }) => goal);

/** A visitor with a browser of their own. `clock`: the time does not pass by itself but with tab.clock. */
async function visitor(check, { init, clock, isTest = true, ...options } = {}) {
  got = [];
  const context = await browser.newContext({ viewport: { width: 1000, height: 600 }, locale: 'hi-IN', timezoneId: 'Asia/Kolkata', ...options });
  if (isTest) await context.addInitScript(() => location.protocol === 'http:' && localStorage.setItem('gimt_count_test', '1'));
  if (init) await context.addInitScript(init);
  if (clock) await context.clock.install({ time: clock });
  const problems = [];
  context.on('weberror', (error) => problems.push(String(error.error())));
  const open = async (path, goto) => {
    const tab = await context.newPage();
    await tab.goto(BASE + path, goto);
    return tab;
  };
  try {
    await check({ context, open });
    same('errors in the page', problems, []);
  } finally {
    await context.close();
  }
}
const hide = (tab, hidden) => tab.evaluate((value) => {
  Object.defineProperty(document, 'hidden', { value, configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
}, hidden);
const isFirst = ({ arrival }) => arrival;

await run('first page: where from, which page, no cookie', () => visitor(async ({ open }) => {
  await open('/?utm_source=insta&gclid=abc', { referer: 'https://www.google.com/search?q=x' });
  const first = await message(isFirst, 'no message');
  expect(ID.test(first.visit) && ID.test(first.visitor) && ID.test(first.view.id), 'numbers');
  same('arrival', first.arrival, { referrer: 'https://www.google.com/search', tags: { utm_source: 'insta', gclid: '1' }, screen: 1000, language: 'hi-IN', timezone: 'Asia/Calcutta' });
  same('page', { ...first.view, id: '' }, { id: '', path: '/', title: 'Home', kind: 'home', is_missing: false });
  same('rest', [first.is_returning, first.seconds, first.vitals, first.events, first.clicks], [false, 0, undefined, [], []]);
  same('headers', [first.headers['x-gimt-client'], first.headers['content-type'], first.headers.cookie], ['web', 'application/json', undefined]);
}));

await run('messages after 10, 30 and 60 seconds in use, none while nobody is there', () => visitor(async ({ open }) => {
  const tab = await open('/');
  await tab.clock.runFor(4000);
  await message(isFirst, 'no first message');
  await tab.clock.runFor(8000);
  await message(({ seconds }) => seconds === 10, 'none after 10 seconds');
  await tab.mouse.move(50, 50);
  await tab.clock.runFor(19_000);
  await message(({ seconds }) => seconds === 30, 'none after 30 seconds');
  await tab.clock.runFor(20 * MINUTE);
  await wait(100);
  const quiet = got.length;
  const { seconds } = got.at(-1);
  expect(seconds > 35 && seconds < 45, `${seconds} seconds for somebody who left after 12`);
  await tab.clock.runFor(5 * MINUTE);
  same('messages while nobody is there', got.length, quiet);
  await tab.mouse.move(60, 60);
  await tab.clock.runFor(28_000);
  await message((one) => one.seconds === 60, 'none after 60 seconds');
  same('one visit, one page', [new Set(got.map(({ visit }) => visit)).size, new Set(got.map(({ view }) => view.id)).size], [1, 1]);
}, { clock: NOON }));

await run('next page without loading: new view, same visit, goal on the right page', () => visitor(async ({ open }) => {
  const tab = await open('/');
  await message(isFirst, 'no first message');
  await tab.evaluate(() => {
    // Like React: the new page tells its goal before the counter hears of the address.
    history.pushState(null, '', '/product/atlas');
    visits.countGoal({ name: 'view_item', product_id: 7 });
    visits.countGoal({ name: 'view_item', product_id: 7 });
    document.title = 'School Atlas';
    visits.pageChanged();
  });
  const next = await message(({ view, events }) => view.path === '/product/atlas' && events.length, 'no goal');
  same('goal', goals(), [{ name: 'view_item', product_id: 7 }]);
  same('page', [next.view.title, next.view.kind, next.arrival, next.visit === got[0].visit], ['School Atlas', 'product', undefined, true]);
  expect(got.some(({ view, vitals }) => view.path === '/' && vitals), 'the first page is not finished');
  await tab.evaluate(() => go('/account/orders/GIMT1001', 'Order GIMT1001 | GIMT.Store'));
  await message(({ view }) => view.path === '/account/orders/GIMT1001' && view.title === 'Order GIMT1001 | GIMT.Store' && view.kind === 'account', 'order page');
  await tab.evaluate(() => go('/nowhere', 'Not found') ?? document.body.toggleAttribute('data-missing', true));
  await message(({ view }) => view.path === '/nowhere' && view.is_missing, 'a missing page');
  await tab.evaluate(() => dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
  await until(() => new Set(got.filter(({ view }) => view.path === '/nowhere').map(({ view }) => view.id)).size === 2, 'a page out of the back/forward cache is a new view');
}));

await run('depth of scrolling, and a tab in the background', () => visitor(async ({ open }) => {
  const tab = await open('/');
  await tab.clock.runFor(4000);
  const { scroll } = await message(isFirst, 'no first message');
  expect(scroll > 10 && scroll < 25, `${scroll} % at the beginning`);
  await tab.clock.runFor(1000);
  await tab.evaluate(() => scrollTo(0, document.documentElement.scrollHeight / 2));
  await tab.waitForTimeout(100);
  await tab.clock.runFor(1000);
  await tab.evaluate(() => scrollTo(0, 0));
  await tab.clock.runFor(1000);
  await hide(tab, true);
  const left = await message(({ vitals }) => vitals, 'no message when the tab is left');
  expect(left.scroll > 55 && left.scroll < 75, `${left.scroll} % after the middle`);
  await tab.clock.runFor(3 * MINUTE);
  const count = got.length;
  await hide(tab, false);
  await tab.clock.runFor(12_000);
  const back = await message(({ seconds }) => seconds === 10, 'does not go on');
  same('same page', [back.view.id, back.visit], [left.view.id, left.visit]);
  expect(got.length > count, 'silent after coming back');
}, { clock: NOON }));

await run('a tab opened in the background counts when somebody looks at it', () => visitor(async ({ open }) => {
  const tab = await open('/product/atlas?goal=1');
  await wait(1500);
  same('messages', got.length, 0);
  await hide(tab, false);
  await until(() => goals().length, 'the goal is lost');
  same('goal', goals(), [{ name: 'view_item', product_id: 7 }]);
}, { init: () => Object.defineProperty(document, 'hidden', { value: true, configurable: true }) }));

await run('rage clicks, dead clicks and what is neither', () => visitor(async ({ open }) => {
  const tab = await open('/');
  await message(isFirst, 'no first message');
  const box = await tab.locator('#dead').boundingBox();
  for (let i = 0; i < 4; i++) await tab.mouse.click(box.x + 20 + i, box.y + 20);
  await wait(800);
  for (const id of ['plus', 'plus', 'plus', '', 'works', '', 'picture', '', 'badge', '', 'long', 'empty', 'inside', '']) await (id ? tab.click(`#${id}`) : wait(650));
  await tab.dblclick('#badge');
  const range = await tab.locator('#range').boundingBox();
  await tab.mouse.move(range.x + 10, range.y + 8);
  await tab.mouse.down();
  await tab.mouse.move(range.x + 60, range.y + 8);
  await tab.mouse.up();
  await tab.focus('#works');
  await tab.keyboard.press('Enter');
  await wait(750);
  await hide(tab, true);
  await until(() => clicksOf('dead').picture, 'no clicks');
  same('clicks', clicksOf('click'), { Compare: 4, '+': 3, 'Add to cart': 2, Shop: 1 });
  same('rage', clicksOf('rage'), { Compare: 1 });
  same('dead', clicksOf('dead'), { Compare: 4, '+': 3, picture: 1, '50 % off': 1 });
}));

await run('words of buttons without anything personal', () => visitor(async ({ open }) => {
  const tab = await open('/');
  await message(isFirst, 'no first message');
  for (const id of ['call', 'again']) await tab.click(`#${id}`);
  await tab.evaluate(() => go('/account/orders/GIMT1001', 'Order'));
  for (const id of ['number', 'inside', 'badge']) await tab.click(`#${id}`);
  await wait(700);
  await hide(tab, true);
  await until(() => clicksOf('click').Copy, 'no clicks');
  same('clicks', clicksOf('click'), { 'Call … now': 1, button: 1, Copy: 1 });
}));

await run('Google and Clarity wait for a yes, the own counter does not; Clarity hears the answer', () => visitor(async ({ context, open }) => {
  const asked = [];
  await context.route(/clarity|google/, (route) => (asked.push(route.request().url()), route.fulfill({ body: '' })));
  const tab = await open('/product/atlas');
  await message(isFirst, 'no first message');
  const state = () => tab.evaluate(() => [window.clarity?.q ?? null, (window.dataLayer ?? []).filter((entry) => entry[0] === 'event').map((entry) => entry[1])]);
  await tab.evaluate(async () => {
    window.shop = await import('/lib/analytics');
    window.product = { id: 7, name: 'Atlas', price: 90, mrp: 100 };
    shop.track('view_item', { product });
    shop.track('generate_lead', { kind: 'popup' });
    shop.track('view_item_list', { list: 'Shop', items: [product] });
    shop.tagClarity({ page: 'product' });
  });
  await until(() => goals().length, 'the own counter waits, too');
  same('before the answer', [await state(), asked], [[null, []], []]);
  await tab.evaluate(() => {
    shop.startAnalytics({ ga4_id: 'G-1', gtm_id: '', meta_pixel_id: '', clarity_id: 'abc' }, ['analytics']);
    shop.tagClarity({ page: 'product' });
    shop.track('view_item', { product });
    shop.track('purchase', { order: { order_number: 'GIMT1001', items: [], grand_total: 90 } });
  });
  same('after a yes to statistics', await state(), [[['consentv2', { ad_Storage: 'denied', analytics_Storage: 'granted' }], ['set', 'page', 'product'], ['event', 'view_item'], ['event', 'purchase']], ['view_item', 'purchase']]);
  await until(() => goals().length === 3, 'the order is missing');
  same('goals', goals(), [{ name: 'view_item', product_id: 7 }, { name: 'newsletter', label: 'popup' }, { name: 'purchase', order_number: 'GIMT1001' }]);
}));

await run('links that are goals', () => visitor(async ({ open }) => {
  const tab = await open('/');
  await message(isFirst, 'no first message');
  for (const id of ['tel', 'mail', 'wa', 'share', 'out', 'pdf', 'inside']) await tab.click(`#${id}`);
  await until(() => goals().length === 6, 'goals are missing');
  same('goals', goals(), [{ name: 'phone_click' }, { name: 'email_click' }, { name: 'whatsapp_click' }, { name: 'outbound', label: 'wa.me' }, { name: 'outbound', label: 'youtube.com' }, { name: 'download', label: 'atlas (sample)' }]);
}));

await run('two tabs are one visit', () => visitor(async ({ open }) => {
  await open('/');
  const first = await message(isFirst, 'no first message');
  await open('/product/atlas');
  const second = await message(({ view }) => view.path === '/product/atlas', 'second tab');
  same('second tab', [second.visit, second.visitor, second.arrival], [first.visit, first.visitor, undefined]);
}));

await run('after 40 minutes, and at midnight, a new visit begins on the same page', () => visitor(async ({ open }) => {
  const tab = await open('/');
  await tab.clock.runFor(4000);
  const first = await message(isFirst, 'no first message');
  await tab.clock.fastForward(40 * MINUTE);
  await wait(100);
  got = [];
  await tab.mouse.move(50, 50);
  await tab.clock.runFor(1500);
  const second = await message(isFirst, 'no new visit');
  expect(second.visit !== first.visit && second.view.id !== first.view.id && second.visitor === first.visitor, 'numbers after the pause');
  same('arrival', [second.arrival.referrer, second.arrival.tags, second.view.title], ['', {}, 'Home']);
  same('the old visit is not touched again', got.filter(({ visit }) => visit === first.visit).length, 0);
  await tab.clock.fastForward(11 * MINUTE);
  await tab.mouse.move(80, 80);
  await tab.clock.runFor(1500);
  const third = await message((one) => isFirst(one) && one.visit !== second.visit, 'no new visit on the new day');
  expect(third.visitor !== second.visitor, 'the visitor keeps the number of yesterday');
}, { clock: Date.parse('2026-12-28T23:12:00+05:30') }));

await run('known again only after a yes, never with Global Privacy Control', async () => {
  const nextDay = async ({ context, open }, path) => {
    const tab = await open(path);
    await tab.clock.runFor(4000);
    const first = await message(isFirst, 'no first message');
    await tab.close();
    await context.clock.setSystemTime(NOON + 1440 * MINUTE);
    got = [];
    const other = await open(path);
    await other.clock.runFor(4000);
    const second = await message((one) => isFirst(one) && one.visit !== first.visit, 'no second visit');
    return [first.is_returning, second.is_returning, second.visitor === first.visitor];
  };
  await visitor(async (one) => same('without a yes', await nextDay(one, '/'), [false, false, false]), { clock: NOON });
  await visitor(async (one) => same('with a yes', await nextDay(one, '/?agreed=1'), [false, true, true]), { clock: NOON });
  await visitor(async (one) => same('with a yes and the signal', await nextDay(one, '/?agreed=1'), [false, false, false]), { clock: NOON, init: () => Object.defineProperty(navigator, 'globalPrivacyControl', { value: true }) });
});

await run('works with blocked storage', () => visitor(async ({ open }) => {
  const tab = await open('/?gimt_count_test=1');
  const first = await message(isFirst, 'no message');
  await tab.evaluate(() => go('/shop', 'Shop'));
  const next = await message(({ view }) => view.path === '/shop', 'no second page');
  same('one visit', [next.visit, next.arrival], [first.visit, undefined]);
}, { isTest: false, init: () => Object.defineProperty(window, 'localStorage', { get: () => { throw new DOMException('Blocked', 'SecurityError'); } }) }));

await run('leaves out the team, the panel and programs', async () => {
  await visitor(({ open }) => open('/').then(() => wait(1200)), { isTest: false });
  same('a program', got.length, 0);
  await visitor(({ open }) => open('/admin').then(() => wait(1200)));
  same('the panel', got.length, 0);
  const isStaff = () => location.protocol === 'http:' && localStorage.setItem('gimt_staff', 'true');
  await visitor(({ open }) => open('/?skips_staff=1').then(() => wait(1200)), { init: isStaff });
  same('the team', got.length, 0);
  await visitor(({ open }) => open('/').then(() => message(isFirst, 'the team counts when the owner wants it')), { init: isStaff });
});

await run('a goal that got lost goes along with the next message, once', () => visitor(async ({ open }) => {
  const tab = await open('/');
  await message(isFirst, 'no first message');
  let refused = 0;
  await tab.route('**/api/v1/visits', (route) => (refused++, route.abort()));
  await tab.evaluate(() => visits.countGoal({ name: 'newsletter' }));
  await until(() => refused === 1, 'nothing was sent');
  await wait(1500);
  same('tries', refused, 1);
  await tab.unroute('**/api/v1/visits');
  await hide(tab, true);
  await until(() => goals().length, 'the goal is lost');
  same('goals', goals(), [{ name: 'newsletter' }]);
}));

await run('speed of the page, with the last message of the first page', () => visitor(async ({ open }) => {
  const tab = await open('/');
  await message(isFirst, 'no first message');
  await tab.evaluate(() => works.addEventListener('click', () => { for (const end = performance.now() + 120; performance.now() < end; ); }));
  await tab.click('#works');
  await wait(400);
  // A real departure: pagehide, and a message that outlives the page.
  await tab.goto(`${BASE}/shop`);
  const { vitals } = await message(({ vitals }) => vitals, 'no speed');
  same('measured', Object.keys(vitals).sort(), ['cls', 'fcp', 'inp', 'lcp', 'ttfb']);
  expect(vitals.inp >= 120 && vitals.inp < 1000 && vitals.lcp >= vitals.fcp && vitals.fcp >= vitals.ttfb && Object.values(vitals).every(Number.isInteger), JSON.stringify(vitals));
}));

await browser.close();
server.close();
console.log(failed ? `${failed} failed` : 'All good');
process.exitCode = failed ? 1 : 0;
