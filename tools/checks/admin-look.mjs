// The Admin Designer with a real browser: looks, saving, refusing, earlier looks, the dashboard, each person's own view, ?plain=1.
// node tools/checks/admin-look.mjs [--shots=folder]
// It saves on a database of its own (gimtstore_test_look, dropped at the end). Pages come from the running dev server.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { BASE, launch } from '../browser.mjs';
import { secret, signInTo, startApi } from '../test-api.mjs';

const shots = process.argv.find((arg) => arg.startsWith('--shots='))?.slice(8);
if (shots) mkdirSync(shots, { recursive: true });

let failed = 0;
function check(name, isRight, seen = '') {
  if (!isRight) failed++;
  console.log(isRight ? `  ok    ${name}` : `  FAIL  ${name}: ${typeof seen === 'string' ? seen : JSON.stringify(seen)}`);
}

const PREVIEW = 'iframe[title="Preview of the admin panel"]';
const api = await startApi('gimtstore_test_look');
let browser;
try {
  browser = await launch();
  const context = await browser.newContext({ viewport: { width: 1536, height: 900 }, reducedMotion: 'reduce' });
  context.setDefaultTimeout(20000);
  await signInTo(api, context, 'admin@gimt.store', secret('SEED_ADMIN_PASSWORD'));
  const page = await context.newPage();
  const problems = [];
  page.on('pageerror', (error) => problems.push(String(error).slice(0, 300)));
  page.on('response', (res) => res.status() >= 400 && res.status() !== 422 && problems.push(`HTTP ${res.status()} ${res.url().replace(BASE, '')}`));

  const picture = (name) => shots && page.screenshot({ path: join(shots, `${name}.png`) });
  const button = (name) => page.locator('main').getByRole('button', { name, exact: true });
  const part = (name) => page.getByRole('button', { name: new RegExp(`^${name}`) }).first().click();
  const look = (selector) => page.evaluate((where) => (where ? document.querySelector(where).contentDocument : document).getElementById('panel-look').textContent, selector);
  const value = (name) => page.evaluate((variable) => getComputedStyle(document.documentElement).getPropertyValue(variable).trim(), name);
  const saved = async () => (await (await context.request.get(`${api.url}/api/v1/admin-look`)).json()).data.look;
  const inPreview = page.frameLocator(PREVIEW);
  const titles = () => inPreview.locator('h2').allInnerTexts();
  const question = page.getByRole('dialog').filter({ hasText: 'Change the panel for everybody?' });

  await page.goto(`${BASE}/admin/appearance/admin`, { waitUntil: 'load', timeout: 90000 });
  await inPreview.getByText('Quick actions').waitFor({ timeout: 90000 });
  check('there is nothing to save at first', await button('Save for everybody').isDisabled());

  await page.getByRole('button', { name: 'Fresh green' }).click();
  check('the preview shows a chosen look, the window does not yet', (await look(PREVIEW)).includes('#04372a') && !(await look()).includes('#04372a'));
  await picture('look');
  await button('Save for everybody').click();
  check('it asks first and names the parts', /main colour.*menu.*charts/.test(await question.innerText()), await question.innerText());
  await question.getByRole('button', { name: 'Go back' }).click();
  check('going back saves nothing', (await saved()).brand === '#6d28d9');
  await button('Save for everybody').click();
  await question.getByRole('button', { name: 'Save for everybody' }).click();
  await page.getByText('Everybody in the panel sees this look now').waitFor();
  check('the look is saved for everybody', (await saved()).brand === '#047857', (await saved()).brand);
  check('and shows in this window at once', (await value('--side-ground')).includes('#04372a'), await value('--side-ground'));

  await part('Dashboard');
  await page.getByRole('button', { name: 'Move Recent orders up' }).focus();
  for (let i = 0; i < 6; i++) await page.keyboard.press('Enter');
  await page.waitForTimeout(400);
  check('the keyboard moves a card', (await titles())[0] === 'Recent orders', await titles());
  await page.getByRole('radiogroup', { name: 'Width of Recent orders' }).getByRole('radio', { name: 'Full' }).click();
  await page.getByRole('switch', { name: 'Best sellers' }).click();
  const cards = page.getByRole('list', { name: 'Cards of the dashboard' });
  const grip = (label) => cards.locator('li').filter({ has: page.getByText(label, { exact: true }) }).locator('.cursor-grab');
  await grip('Stock').scrollIntoViewIfNeeded();
  const [from, to] = [await grip('Stock').boundingBox(), await grip('Quick actions').boundingBox()];
  await page.mouse.move(from.x + 10, from.y + 10);
  await page.mouse.down();
  await page.mouse.move(from.x + 10, from.y - 20, { steps: 4 });
  await page.mouse.move(to.x + 10, to.y + 5, { steps: 12 });
  await page.mouse.up();
  await picture('dashboard');
  await button('Save for everybody').click();
  await question.getByRole('button', { name: 'Save for everybody' }).click();
  await question.waitFor({ state: 'hidden' });
  const { dashboard } = await saved();
  const place = (key) => dashboard.findIndex((card) => card.key === key);
  check('order, width and a hidden card are saved', place('orders') === 0 && dashboard[0].width === 'full' && !dashboard[place('best_sellers')].show && place('inventory') < place('best_sellers'), dashboard);

  await part('Menu and top bar');
  for (const [name, hex] of [['Colour of the menu', '#ffffff'], ['Colour of the menu at the bottom', '#000000']]) {
    await page.getByRole('button', { name: new RegExp(`^${name}: `) }).click();
    await page.getByRole('textbox', { name: `${name}, colour code` }).fill(hex);
    await page.keyboard.press('Escape');
  }
  await button('Save for everybody').click();
  await question.getByRole('button', { name: 'Save for everybody' }).click();
  await page.getByText('No words can be read on both colours of the menu').waitFor();
  check('a menu that nobody could read is refused, the changes stay', await button('Save for everybody').isEnabled());
  await button('Undo changes').click();
  check('undo goes back to the saved look', await button('Save for everybody').isDisabled());

  await part('Earlier looks');
  await page.getByRole('button', { name: 'Use again' }).last().click();
  await page.getByRole('dialog').getByRole('button', { name: 'Use this look' }).click();
  await page.getByRole('dialog').first().waitFor({ state: 'hidden' });
  check('an earlier look comes back', (await saved()).dashboard[0].key === 'todo' && (await saved()).brand === '#047857', (await saved()).dashboard[0]);

  await page.getByRole('button', { name: /^Your account/ }).click();
  await page.getByRole('menuitem', { name: 'My view' }).click();
  const mine = page.getByRole('dialog', { name: 'My view' });
  await mine.getByRole('radio', { name: 'Compact' }).click();
  await mine.getByRole('switch', { name: 'Only icons in the menu' }).click();
  await page.keyboard.press('Escape');
  check('a personal choice counts at once', Number.parseFloat(await value('--spacing')) === 0.225, await value('--spacing'));
  const tip = page.locator('aside [popover=manual]:popover-open');
  const customers = page.locator('aside').getByRole('button', { name: 'Customers' });
  await customers.hover();
  check('the name appears beside an icon', (await tip.allInnerTexts()).join() === 'Customers', await tip.allInnerTexts());
  await picture('icons');
  await page.mouse.move(800, 500);
  await page.locator('aside').getByRole('link', { name: 'Dashboard' }).focus();
  await page.keyboard.press('Tab');
  check('and for the keyboard', (await tip.allInnerTexts()).join() === 'Analytics', await tip.allInnerTexts());
  await customers.click();
  await page.locator('aside [popover=auto]:popover-open a').first().waitFor({ timeout: 5000 }).catch(() => {});
  check('the menu of a group takes its place', (await tip.count()) === 0 && (await page.locator('aside [popover=auto]:popover-open a').count()) > 0);
  await page.evaluate(() => localStorage.clear());
  await page.goto(`${BASE}/admin`, { waitUntil: 'load', timeout: 90000 });
  await page.waitForFunction(() => document.documentElement.dataset.density === 'compact').catch(() => {});
  check('the choice comes along to another browser', (await page.evaluate(() => document.documentElement.dataset.density)) === 'compact' && (await page.locator('aside').boundingBox()).width < 80);

  await page.goto(`${BASE}/admin?plain=1`, { waitUntil: 'load', timeout: 90000 });
  await page.getByText('This window shows the original design').waitFor();
  check('?plain=1 shows the original design', (await value('--color-brand-600')) === '#6d28d9' && (await page.evaluate(() => document.documentElement.dataset.density)) === 'designed', await value('--color-brand-600'));
  await page.getByRole('button', { name: 'Show the saved look' }).click();
  await page.waitForFunction(() => location.search === '' && !('plain' in document.documentElement.dataset));
  check('and there is a way back', true);
  check('no errors in the browser', !problems.length, problems.join('\n        '));
} finally {
  await browser?.close();
  api.stop();
}
console.log(failed ? `${failed} failed` : 'All good');
process.exitCode = failed ? 1 : 0;
