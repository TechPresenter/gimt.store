// A demo customer shops through the browser: log in, search, filter, cart, coupon, checkout, invoice, e-book, tracking.
// node tools/checks/journey.mjs [folder for screenshots]   Local development only: it places two real test orders.
import { readFileSync, mkdirSync } from 'node:fs';
import { launch, BASE } from '../browser.mjs';

if (!/^http:\/\/(localhost|127\.0\.0\.1)[:/]/.test(`${BASE}/`)) throw new Error('This check places orders: run it on localhost only.');
const shots = process.argv[2];
if (shots) mkdirSync(shots, { recursive: true });
const password = readFileSync(new URL('../../backend/.env', import.meta.url), 'utf8').match(/^SEED_CUSTOMER_PASSWORD=(.+?)\s*$/m)?.[1];
if (!password) throw new Error('Run `console.php seed` first');

const browser = await launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 950 }, acceptDownloads: true });
const page = await context.newPage();
page.setDefaultTimeout(20000);
const problems = [];
page.on('crash', () => problems.push(`${step}: the tab crashed`));
page.on('console', (m) => m.type() === 'error' && problems.push(`${step}: console ${m.text().slice(0, 300)}`));
page.on('pageerror', (e) => problems.push(`${step}: ${String(e).slice(0, 300)}`));
page.on('response', (r) => r.status() >= 400 && problems.push(`${step}: HTTP ${r.status()} ${r.request().method()} ${r.url().replace(BASE, '')}`));
let step = '';
let failed = 0;
const run = async (name, fn) => {
  step = name;
  const start = Date.now();
  try {
    const note = await fn();
    console.log(`  ok    ${name}${note ? `: ${note}` : ''} (${((Date.now() - start) / 1000).toFixed(1)} s)`);
  } catch (error) {
    failed++;
    console.log(`  FAIL  ${name}\n        ${String(error.message).split('\n').slice(0, 6).join('\n        ')}\n        at ${page.url()}`);
  }
  if (shots) await page.screenshot({ path: `${shots}/${name.replace(/\W+/g, '-')}.png` }).catch(() => {});
};
// On the built shop Chrome renews its cache in the background, and Playwright never hears that those requests ended.
const go = async (path) => {
  await page.goto(BASE + path, { waitUntil: 'load', timeout: 60000 });
  await page.waitForLoadState('networkidle', { timeout: 3000 }).catch(() => {});
};
const api = (path) => page.evaluate(async (p) => (await fetch(`/api/v1${p}`)).json(), path);
const expect = (condition, message) => { if (!condition) throw new Error(message); };

await run('log in', async () => {
  await go('/login?next=%2Faccount');
  await page.getByLabel('E-mail address').fill('demo@example.com');
  await page.locator('input[autocomplete="current-password"]').fill(password);
  await page.locator('main form').getByRole('button', { name: /^(sign|log) in/i }).click();
  await page.waitForURL('**/account');
  return (await api('/auth/me')).data.user.name;
});
if (failed) { await browser.close(); process.exit(1); } // the rest needs the login
await run('empty the cart', async () => {
  const cart = (await api('/cart')).data;
  for (const item of cart.items) {
    await page.evaluate((id) => fetch(`/api/v1/cart/items/${id}`, { method: 'DELETE', headers: { 'X-GIMT-Client': 'web' } }), item.id ?? item.product_id);
  }
  return `${cart.items.length} lines removed`;
});
await run('search from the header', async () => {
  await go('/');
  const box = page.getByRole('combobox').or(page.getByRole('searchbox')).first();
  await box.fill('polity');
  await page.waitForTimeout(900);
  await box.press('Enter');
  await page.waitForURL('**/search?q=polity');
  await page.locator('main a[href^="/product/"]').first().waitFor();
  return `${await page.locator('main a[href^="/product/"]').count()} product links`;
});
await run('product page and add to cart', async () => {
  await page.locator('main a[href^="/product/"]').first().click();
  await page.waitForURL('**/product/**');
  await page.locator('main').getByRole('button', { name: /add to cart/i }).first().click();
  await page.waitForTimeout(1500);
  const cart = (await api('/cart')).data;
  expect(cart.items.length === 1, `cart has ${cart.items.length} lines`);
  return cart.items[0].product?.name ?? cart.items[0].name;
});
await run('cart page', async () => {
  await go('/cart');
  await page.getByText('STUDENT50').or(page.getByText(/coupon/i)).first().waitFor();
});
let cod, paid;
await run('cash on delivery order', async () => {
  await go('/checkout');
  await page.waitForTimeout(1500);
  await page.getByRole('radio', { name: /cash on delivery/i }).or(page.getByLabel(/cash on delivery/i)).first().check({ force: true });
  await page.waitForTimeout(1200);
  await page.getByRole('button', { name: /place (the )?order|pay/i }).last().click();
  await page.waitForURL('**/checkout/result**');
  await page.waitForTimeout(1500);
  cod = new URL(page.url()).searchParams.get('order');
  const order = (await api(`/account/orders/${cod}`)).data;
  expect(order.payment_method === 'cod' && order.status === 'placed', `${order.payment_method} ${order.status}`);
  return `${cod}, ₹${order.totals?.grand_total ?? order.grand_total}`;
});
await run('order page', async () => { await go(`/account/orders/${cod}`); await page.getByText(cod).first().waitFor(); });
await run('track order', async () => { await go(`/track-order?order=${cod}`); });
await run('e-book paid with the simulator', async () => {
  const list = (await api('/products?type=digital&per_page=40')).data;
  const owned = new Set((await api('/account/library')).data.map((x) => x.product?.id ?? x.product_id));
  const book = (list.items ?? list).find((p) => !owned.has(p.id));
  await go(`/product/${book.slug}`);
  await page.locator('main').getByRole('button', { name: /add to cart/i }).first().click();
  await page.waitForTimeout(1500);
  await go('/checkout');
  await page.waitForTimeout(1500);
  await page.getByRole('button', { name: /place (the )?order|pay/i }).last().click();
  await page.waitForTimeout(2500);
  const success = page.getByRole('button', { name: /success|pay now|paid/i }).last();
  if (await success.isVisible().catch(() => false)) await success.click();
  await page.waitForURL('**/checkout/result**');
  await page.waitForTimeout(2000);
  const number = new URL(page.url()).searchParams.get('order');
  const order = (await api(`/account/orders/${number}`)).data;
  expect(order.payment_status === 'paid', `payment ${order.payment_status}`);
  paid = number;
  return `${number}, ${book.name}`;
});
await run('invoice', async () => { await go(`/account/orders/${paid}/invoice`); await page.getByText(/tax invoice|bill of supply/i).first().waitFor(); });
await run('download the e-book', async () => {
  await go('/account/library');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /download/i }).first().click()]);
  const head = readFileSync(await download.path()).subarray(0, 5).toString();
  expect(head === '%PDF-', `not a PDF: ${head}`);
  return download.suggestedFilename();
});
for (const path of ['/account', '/account/orders', '/account/addresses', '/account/profile', '/account/reviews', '/account/quotes', '/wishlist']) {
  await run(`page ${path}`, async () => { await go(path); await page.locator('h1').first().waitFor(); });
}
await browser.close();
console.log(problems.length ? `\nProblems seen by the browser:\n  ${[...new Set(problems)].join('\n  ')}` : '\nNo console errors or failed requests');
console.log(`${failed} step(s) failed`);
process.exit(failed ? 1 : 0);
