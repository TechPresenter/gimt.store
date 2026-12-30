// The owner works in the design studio: sections, texts, saved blocks, Hindi, theme, popups, own pages, versions, two windows, bad connection.
// node tools/checks/design.mjs [sections texts reuse theme popup page safety] [--shots=folder]
// Local development only: it publishes test designs and puts the design it found back at the end, so let it finish.
// The published versions stay in the list of earlier versions, with notes that begin with "Check:".
import { mkdirSync, readFileSync } from 'node:fs';
import { launch, BASE } from '../browser.mjs';

if (!/^http:\/\/(localhost|127\.0\.0\.1)[:/]/.test(`${BASE}/`)) throw new Error('This check publishes designs: run it on localhost only.');
const args = process.argv.slice(2);
const shots = args.find((arg) => arg.startsWith('--shots='))?.slice(8);
const wanted = args.filter((arg) => !arg.startsWith('--'));
if (shots) mkdirSync(shots, { recursive: true });
const password = readFileSync(new URL('../../backend/.env', import.meta.url), 'utf8').match(/^SEED_ADMIN_PASSWORD=(.+?)\s*$/m)?.[1];

const SECTIONS = 'ol[aria-label="Sections of this page"]';
const CLIENT = { 'X-GIMT-Client': 'web' };
const browser = await launch();
const context = await browser.newContext({ viewport: { width: 1536, height: 900 } });
context.setDefaultTimeout(30000);
context.setDefaultNavigationTimeout(120000);
const expect = (condition, message) => { if (!condition) throw new Error(message); };
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
/** Tries again until the value is true, for things that follow a moment later. */
async function until(read, message, ms = 12000) {
  for (const end = Date.now() + ms; ;) {
    const value = await read();
    if (value) return value;
    if (Date.now() > end) throw new Error(message);
    await wait(150);
  }
}

async function call(method, path, data, from = context) {
  const res = await from.request.fetch(`${BASE}/api/v1${path}`, { method, data, headers: CLIENT, timeout: 60000 });
  const body = await res.json().catch(() => null);
  if (!res.ok()) throw new Error(`${method} ${path}: ${res.status()} ${JSON.stringify(body?.error ?? '').slice(0, 300)}`);
  return body?.data;
}
await call('POST', '/admin/login', { email: 'admin@gimt.store', password });

const problems = [];
const quiet = new Set();
let step = '';
let failed = 0;
function watch(page) {
  page.on('console', (m) => m.type() === 'error' && !quiet.has(step) && problems.push(`${step}: console ${m.text().slice(0, 300)}`));
  page.on('pageerror', (e) => problems.push(`${step}: ${String(e).slice(0, 300)}`));
  page.on('response', (r) => r.status() >= 400 && !quiet.has(step) && problems.push(`${step}: HTTP ${r.status()} ${r.request().method()} ${r.url().replace(BASE, '')}`));
  return page;
}
const page = watch(await context.newPage());

async function run(name, fn, { mayFail = false } = {}) {
  step = name;
  if (mayFail) quiet.add(name);
  const start = Date.now();
  try {
    const note = await fn();
    console.log(`  ok    ${name}${note ? `: ${note}` : ''} (${((Date.now() - start) / 1000).toFixed(1)} s)`);
  } catch (error) {
    failed++;
    console.log(`  FAIL  ${name}\n        ${String(error.message).split('\n').slice(0, 6).join('\n        ')}`);
  }
  if (shots) await page.screenshot({ path: `${shots}/${name.replace(/\W+/g, '-')}.png` }).catch(() => {});
}

// ── The studio as the owner sees it ─────────────────────────
const studio = (at) => ({
  at,
  frame: at.frameLocator('iframe[title="Preview of the shop"]'),
  settings: at.getByRole('complementary', { name: 'Settings' }),
  rows: () => at.locator(`${SECTIONS} li`).evaluateAll((list) => list.map((row) => row.dataset.section)),
  row: (id) => at.locator(`${SECTIONS} li[data-section="${id}"]`),
  part: (target) => at.frameLocator('iframe[title="Preview of the shop"]').locator(`[data-edit="${target}"]`).first(),
  status: () => at.locator('header').getByRole('status').innerText(),
  async open(query = '') {
    await at.goto(`${BASE}/admin/design${query}`, { waitUntil: 'domcontentloaded' });
    await this.frame.locator('[data-edit]').first().waitFor({ timeout: 90000 });
  },
  async area(name) {
    await at.getByRole('navigation', { name: 'Parts of the design' }).getByRole('button', { name, exact: true }).click();
  },
  async more(name, item) {
    await at.getByRole('button', { name: `More for ${name}`, exact: true }).click();
    await at.getByRole('menuitem', { name: item, exact: true }).click();
  },
  saved() {
    return until(async () => /Draft saved|Live in the shop/.test(await this.status().catch(() => '')), 'The draft was not saved', 60000);
  },
  async publish(note) {
    await this.saved();
    await at.getByRole('button', { name: 'Publish', exact: true }).click();
    const dialog = at.getByRole('dialog', { name: 'Publish your design' });
    await dialog.getByRole('button', { name: 'Publish now' }).waitFor();
    const changes = (await dialog.getByRole('list', { name: 'Changes' }).innerText().catch(() => '')).split('\n').filter((line) => line && line !== 'Show');
    if (shots) await at.screenshot({ path: `${shots}/publish-${note.replace(/\W+/g, '-')}.png` });
    await dialog.getByLabel('Note for the list of versions').fill(note);
    await dialog.getByRole('button', { name: 'Publish now' }).click();
    await dialog.waitFor({ state: 'hidden', timeout: 60000 });
    await until(async () => (await this.status()) === 'Live in the shop', 'Publishing did not finish', 40000);
    return changes;
  },
});
const ui = studio(page);
const draft = () => call('GET', '/admin/design');
const home = async () => (await draft()).doc.home.sections;

const found = await draft();
if (found.has_changes) {
  await browser.close();
  throw new Error('The draft has changes that are not published. Publish them or throw them away first: this check would lose them.');
}
const versions = await call('GET', '/admin/design/versions');
const groups = {};
/** What has to be removed when the shop has its old design again. */
const cleanUp = [];
/** A page of somebody who comes to the shop for the first time. */
const visitor = async (options = { viewport: { width: 1440, height: 900 } }) => {
  const other = await browser.newContext(options);
  other.setDefaultNavigationTimeout(90000);
  return watch(await other.newPage());
};
const drawPicture = async () => {
  const canvas = watch(await context.newPage());
  await canvas.setContent('<body style="margin:0;height:100vh;background:radial-gradient(circle at 60% 40%,#ffda45,#0f766e 60%,transparent 61%)">');
  const picture = await canvas.screenshot({ omitBackground: true });
  await canvas.close();
  return picture;
};

groups.sections = async () => {
  let before;
  await run('open the studio', async () => {
    await ui.open();
    before = await ui.rows();
    expect(before.length === found.doc.home.sections.length, 'The list does not show every section');
    return `${before.length} sections`;
  });
  await run('drag a section to another place', async () => {
    const from = await ui.row(before[1]).locator('[title="Drag to another place"]').boundingBox();
    const to = await ui.row(before[3]).boundingBox();
    await page.mouse.move(from.x + 8, from.y + 20);
    await page.mouse.down();
    await page.mouse.move(from.x + 12, from.y + 40, { steps: 5 });
    await page.mouse.move(to.x + 60, to.y + 25, { steps: 12 });
    await wait(200);
    await page.mouse.up();
    await until(async () => (await ui.rows()).indexOf(before[1]) === 3, 'The section did not move');
    await ui.saved();
    expect((await home())[3].id === before[1], 'The new order is not stored');
  });
  await run('hide, duplicate and delete', async () => {
    await ui.row(before[2]).hover();
    await ui.row(before[2]).getByRole('button', { name: /^Hide/ }).click();
    await ui.row(before[4]).hover();
    await ui.row(before[4]).getByRole('button', { name: /^More for/ }).click();
    await page.getByRole('menuitem', { name: 'Duplicate' }).click();
    const copy = await until(async () => (await ui.rows()).find((id) => !before.includes(id)), 'There is no copy');
    await ui.part(`section:${copy}`).waitFor();
    await ui.saved();
    const stored = await home();
    expect(stored.find(({ id }) => id === before[2]).hidden, 'Hiding is not stored');
    expect(stored.length === before.length + 1, 'The copy is not stored');
    await page.keyboard.press('Delete');
    await until(async () => !(await ui.rows()).includes(copy), 'The Delete key did not delete the copy');
    await page.getByRole('button', { name: 'Undo', exact: true }).last().click();
    await until(async () => (await ui.rows()).includes(copy), 'Undo in the message did not bring it back');
  });
  await run('add a section from the library', async () => {
    const count = (await ui.rows()).length;
    await page.getByRole('button', { name: 'Add section', exact: true }).first().click();
    const library = page.getByRole('dialog', { name: 'Add a section' });
    await library.getByRole('searchbox').or(library.getByRole('textbox')).first().fill('question');
    await wait(300);
    await library.getByRole('button', { name: /Questions/ }).first().click();
    await until(async () => (await ui.rows()).length === count + 1, 'No section was added');
    await ui.settings.getByRole('heading', { level: 2 }).waitFor();
    await ui.saved();
    const added = (await home()).find(({ type }) => type === 'faq');
    await ui.part(`section:${added.id}`).waitFor();
    return `its settings open: ${await ui.settings.getByRole('heading', { level: 2 }).innerText()}`;
  });
  await run('plan a section for later', async () => {
    const added = (await home()).find(({ type }) => type === 'faq');
    await ui.settings.getByRole('tab', { name: 'Behaviour' }).click();
    await ui.settings.getByLabel('Show from').first().fill('2031-01-01T10:00');
    await ui.saved();
    expect((await home()).find(({ id }) => id === added.id).starts_at === '2031-01-01T10:00', 'The start is not stored');
    await ui.row(added.id).getByText('Planned: visitors do not see it yet').waitFor({ state: 'attached' });
  });
  await run('undo twenty steps and more, then redo', async () => {
    const target = before[5];
    await ui.row(target).getByRole('button').first().click();
    const title = ui.settings.getByLabel('Title', { exact: true }).first();
    const changed = await ui.rows();
    for (let i = 1; i <= 20; i++) {
      await title.fill(`Title ${i}`);
      // A pause ends one step of typing.
      await wait(1250);
    }
    await ui.saved();
    for (let i = 0; i < 20; i++) await page.keyboard.press('Control+z');
    const wantedTitle = found.doc.home.sections.find(({ id }) => id === target).settings.title;
    await until(async () => (await title.inputValue()) === wantedTitle, 'Twenty steps back do not lead to the first title');
    expect((await ui.rows()).join() === changed.join(), 'Undoing the texts changed the order');
    const undo = page.getByRole('button', { name: 'Undo', exact: true }).first();
    let more = 0;
    for (; await undo.isEnabled(); more++) await undo.click();
    expect((await ui.rows()).join() === before.join(), 'The first order is not back');
    await ui.saved();
    expect(JSON.stringify((await draft()).doc) === JSON.stringify(found.doc), 'The stored design differs from the one at the start');
    await page.getByRole('button', { name: 'Redo', exact: true }).click();
    await until(async () => (await ui.rows()).indexOf(before[1]) === 3, 'Redo does not move the section again');
    return `20 and ${more} more steps`;
  });
};

groups.texts = async () => {
  const hero = found.doc.home.sections[0];
  const slide = 'settings.slides.0';
  let picture;
  await run('type in a banner in the preview', async () => {
    await ui.open();
    // The slider stands still while the mouse is on it.
    const title = ui.part(`section:${hero.id}`).locator(`[data-field="${slide}.title"]`).first();
    await title.dblclick();
    await page.keyboard.press('Control+a');
    await page.keyboard.type('Books for your Big Dream');
    await page.keyboard.press('Enter');
    await until(async () => (await title.innerText()).replace(/\s+/g, ' ') === 'Books for your Big Dream', 'The preview does not show the typed text');
    await ui.saved();
    expect((await home())[0].settings.slides[0].title === 'Books for your Big Dream', 'The typed text is not stored');
  });
  await run('banner: picture from the computer and own background', async () => {
    await ui.row(hero.id).getByRole('button').first().click();
    const field = (name) => ui.settings.locator(`[data-path="${slide}.${name}"]`);
    if (!(await field('title').isVisible())) await ui.settings.getByRole('button', { name: /Books for your Big Dream/ }).first().click();
    await field('title').waitFor();
    await field('image').locator('input[type="file"]').setInputFiles({ name: 'check-banner.png', mimeType: 'image/png', buffer: await drawPicture() });
    picture = await until(async () => (await home())[0].settings.slides[0].image, 'The uploaded picture is not in the design', 40000);
    await ui.settings.getByRole('radiogroup', { name: 'Settings of this entry' }).getByRole('radio', { name: 'Style' }).click();
    await field('background').getByRole('radio', { name: 'Gradient' }).click();
    await field('background').getByRole('list', { name: 'Ready gradients' }).getByRole('button').nth(3).click();
    await ui.saved();
    const { background } = (await home())[0].settings.slides[0];
    expect(background?.type === 'gradient' && background.from && background.to, 'The background is not stored');
    await until(() => ui.part(`section:${hero.id}`).evaluate((part, path) => !!part.querySelector(`img[src*="${path}"], img[srcset*="${path}"]`), picture.split('/').pop().replace(/\.\w+$/, '')), 'The preview does not show the picture');
    return `${background.from} to ${background.to}`;
  });
  await run('change the menu and the footer', async () => {
    await ui.part('header').click({ position: { x: 5, y: 5 } });
    await ui.settings.getByRole('heading', { level: 2, name: 'Header' }).waitFor();
    const menu = ui.settings.locator('[data-path="menu"]');
    if (!(await menu.locator('[data-path="menu.items"]').isVisible())) await menu.getByRole('button', { name: 'Menu', exact: true }).click();
    await menu.getByRole('button', { name: /^STEM/ }).first().click();
    await ui.settings.locator('[data-path="menu.items.5.label"]').getByRole('textbox').first().fill('Robots');
    await ui.frame.locator('header, nav').getByText('Robots', { exact: true }).first().waitFor();
    await ui.at.getByRole('button', { name: /^Footer/ }).first().click();
    await ui.settings.locator('[data-path="legal"]').getByRole('textbox').first().fill('Made for students');
    await ui.frame.getByText('Made for students').first().waitFor();
    await ui.saved();
    const { header, footer } = (await draft()).doc;
    expect(header.menu.items[5].label === 'Robots' && footer.legal === 'Made for students', 'Menu or footer are not stored');
  });
  await run('look at the texts in the shop after publishing', async () => {
    const changes = await ui.publish('Check: texts');
    const shop = await visitor();
    await shop.goto(BASE, { waitUntil: 'domcontentloaded' });
    for (const text of ['Books for your', 'Robots', 'Made for students']) await shop.getByText(text).first().waitFor({ state: 'attached' });
    expect(await shop.locator(`img[src*="${picture.split('/').pop().replace(/\.\w+$/, '')}"]`).count(), 'The shop does not show the picture');
    if (shots) await shop.screenshot({ path: `${shots}/shop-texts.png` });
    await shop.context().close();
    return changes.join(' | ');
  });
  await run('put the picture away', async () => {
    const name = picture.split('/').pop();
    const list = await call('GET', '/admin/media?folder=banners&per_page=30');
    const item = list.find(({ path }) => path.includes(name.replace(/\.\w+$/, '')));
    expect(item, 'The picture is not in the library');
    cleanUp.push(() => call('DELETE', `/admin/media/${item.id}`));
  });
};

groups.reuse = async () => {
  const name = `Check block ${Date.now().toString(36)}`;
  await run('save a section and use it again', async () => {
    await ui.open();
    const source = found.doc.home.sections.find(({ type }) => type === 'faq' || type === 'promo_cards');
    const count = (await ui.rows()).length;
    await ui.row(source.id).getByRole('button').first().click();
    await ui.settings.getByRole('button', { name: 'Save for reuse' }).click();
    const dialog = page.getByRole('dialog', { name: 'Save for reuse' });
    await dialog.getByLabel('Name').fill(name);
    await dialog.getByRole('button', { name: 'Save', exact: true }).click();
    await dialog.waitFor({ state: 'hidden' });
    const block = (await call('GET', '/admin/design/blocks')).find((item) => item.name === name);
    expect(block, 'The block is not stored');
    cleanUp.push(() => call('DELETE', `/admin/design/blocks/${block.id}`));
    await ui.row(source.id).getByRole('button').first().click();
    await page.getByRole('button', { name: 'Add section', exact: true }).first().click();
    const library = page.getByRole('dialog', { name: 'Add a section' });
    await library.getByRole('group', { name: 'Kind of section' }).getByRole('button', { name: /^Saved/ }).click();
    if (shots) await page.screenshot({ path: `${shots}/saved-blocks.png` });
    await library.getByRole('button', { name: new RegExp(name) }).first().click();
    await until(async () => (await ui.rows()).length === count + 1, 'The saved section was not added');
    await ui.saved();
    const copies = (await home()).filter(({ type, settings }) => type === source.type && JSON.stringify(settings) === JSON.stringify(source.settings));
    expect(copies.length === 2 && copies[0].id !== copies[1].id, 'The section is not a copy of the saved one');
  });
  await run('write a Hindi text', async () => {
    await ui.at.getByRole('button', { name: /^Header/ }).first().click();
    const field = ui.settings.locator('[data-path="search.placeholder"]');
    if (!(await field.isVisible())) await ui.settings.locator('[data-path="search"]').getByRole('button').first().click();
    await field.getByRole('textbox').first().fill('Search the check');
    // A text that has Hindi takes it along when the field is left, and shows it.
    await page.keyboard.press('Tab');
    const hindi = field.locator('[lang="hi"]:is(input, textarea)');
    if (!(await hindi.isVisible())) await field.getByRole('button', { name: /Hindi text/ }).click();
    await hindi.fill('जाँच में खोजें');
    await ui.saved();
    expect((await draft()).doc.hi['Search the check'] === 'जाँच में खोजें', 'The Hindi text is not stored');
  });
  await run('put the header back to the original', async () => {
    await ui.settings.getByRole('button', { name: 'Back to the original header' }).click();
    const dialog = page.getByRole('dialog', { name: 'Back to the original design' });
    await dialog.getByRole('radio', { name: /Header/, checked: true }).waitFor({ state: 'attached' });
    await dialog.getByRole('button', { name: 'Put back' }).click();
    await dialog.waitFor({ state: 'hidden' });
    const { doc } = await draft();
    expect(doc.header.search.placeholder !== 'Search the check', 'The header is not the original one');
    expect(doc.home.sections.length === found.doc.home.sections.length + 1, 'More than the header was put back');
  });
};

groups.theme = async () => {
  await run('ready look, own colour and font', async () => {
    await ui.open();
    await ui.area('Theme');
    await page.getByRole('button', { name: /Ocean blue/ }).click();
    await until(async () => (await ui.frame.locator('html').evaluate(() => getComputedStyle(document.body).fontFamily)).includes('Inter'), 'The preview does not use the fonts of the ready look');
    await ui.settings.locator('[data-path="colors.brand"]').getByRole('button').first().click();
    const code = page.getByRole('textbox', { name: /code/i }).last();
    await code.fill('#0f766e');
    await page.keyboard.press('Escape');
    const fonts = ui.settings.locator('[data-path="fonts.heading"]');
    if (!(await fonts.isVisible())) await ui.settings.getByRole('button', { name: 'Fonts', exact: true }).click();
    await fonts.getByRole('button').first().click();
    await page.getByPlaceholder('Search fonts').fill('Poppins');
    await page.getByRole('option', { name: /Poppins/ }).first().click();
    await ui.saved();
    const { colors, fonts: used } = (await draft()).doc.theme;
    expect(colors.brand === '#0f766e' && used.heading === 'poppins', `The theme is not stored: ${colors.brand}, ${used.heading}`);
  });
  await run('the shop has the new look after publishing', async () => {
    const changes = await ui.publish('Check: theme');
    const shop = await visitor();
    await shop.goto(BASE, { waitUntil: 'domcontentloaded' });
    const look = await shop.evaluate(() => {
      const probe = document.body.appendChild(Object.assign(document.createElement('i'), { className: 'text-brand-600' }));
      const color = getComputedStyle(probe).color;
      return { color, heading: getComputedStyle(document.querySelector('h2')).fontFamily, body: getComputedStyle(document.body).fontFamily };
    });
    expect(/Poppins/.test(look.heading), `Headings use ${look.heading}`);
    expect(/Inter/.test(look.body), `Texts use ${look.body}`);
    if (shots) await shop.screenshot({ path: `${shots}/shop-theme.png` });
    await shop.context().close();
    return `${look.color}; ${changes.length} lines in the publish window`;
  });
  await run('look at an earlier version and bring it back', async () => {
    await page.getByRole('button', { name: 'Earlier versions' }).click();
    const drawer = page.getByRole('dialog', { name: 'Earlier versions' });
    await drawer.getByRole('listitem').nth(1).getByRole('button', { name: 'Look at it' }).click();
    await page.getByText('You are looking at the design of').waitFor();
    if (shots) await page.screenshot({ path: `${shots}/earlier-version.png` });
    await page.getByRole('button', { name: 'Back to my draft' }).click();
    await page.getByRole('button', { name: 'Earlier versions' }).click();
    await drawer.getByRole('listitem').nth(1).getByRole('button', { name: 'Bring back' }).click();
    await page.getByRole('dialog', { name: 'Bring this version back?' }).getByRole('button', { name: 'Bring it back' }).click();
    await until(async () => (await draft()).doc.theme.colors.brand === found.doc.theme.colors.brand, 'The earlier version is not in the draft');
    await until(async () => (await ui.status()) === 'Draft saved', 'The draft is not marked as changed');
    await page.getByRole('button', { name: 'Undo', exact: true }).first().click();
    await ui.saved();
    expect((await draft()).doc.theme.colors.brand === '#0f766e', 'Undo does not bring the present draft back');
  });
};

groups.popup = async () => {
  const email = `design-check-${Date.now()}@example.com`;
  await run('create a popup from a template', async () => {
    await ui.open();
    await ui.area('Popups');
    await page.getByRole('button', { name: 'New popup' }).click();
    await page.getByRole('dialog', { name: 'New popup' }).getByRole('button', { name: /Newsletter sign-up/ }).click();
    await ui.settings.getByRole('heading', { level: 2 }).waitFor();
    await ui.settings.locator('[data-path="title"]').getByRole('textbox').first().fill('Check the popup');
    await ui.frame.getByText('Check the popup').first().waitFor();
    if (shots) await page.screenshot({ path: `${shots}/popup-in-studio.png` });
    await ui.settings.getByRole('tab', { name: 'Behaviour' }).click();
    const trigger = ui.settings.locator('[data-path="trigger"], [data-path="trigger.type"]').first();
    await trigger.waitFor();
    await ui.saved();
    const popup = (await draft()).doc.popups.at(-1);
    // Opened after two seconds, so that the check does not have to scroll.
    await ui.settings.locator('[data-path="trigger.type"]').getByRole('combobox').selectOption('delay');
    await ui.settings.locator('[data-path="trigger.seconds"]').locator('input:not([type="range"])').fill('2');
    await page.keyboard.press('Tab');
    await ui.settings.locator('[data-path="show_on"]').waitFor();
    await ui.saved();
    const stored = (await draft()).doc.popups.at(-1);
    expect(stored.id === popup.id && stored.trigger.type === 'delay' && stored.trigger.seconds === 2, `The trigger is not stored: ${JSON.stringify(stored.trigger)}`);
    return `${stored.form}, again after ${stored.every_days} days, for ${stored.audience}`;
  });
  await run('the popup opens in the shop, collects an address and does not return', async () => {
    await ui.publish('Check: popup');
    const shop = await visitor();
    await shop.goto(BASE, { waitUntil: 'domcontentloaded' });
    const popup = shop.getByRole('dialog').filter({ hasText: 'Check the popup' });
    await popup.waitFor({ timeout: 45000 });
    if (shots) await shop.screenshot({ path: `${shots}/popup-in-shop.png` });
    await popup.getByRole('button', { name: /close/i }).first().click();
    await popup.waitFor({ state: 'hidden' });
    await shop.reload({ waitUntil: 'domcontentloaded' });
    await wait(5000);
    expect(!(await popup.isVisible()), 'The popup comes back right after it was closed');
    await shop.context().close();
    const phone = await visitor({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    await phone.goto(BASE, { waitUntil: 'domcontentloaded' });
    const onPhone = phone.getByRole('dialog').filter({ hasText: 'Check the popup' });
    await onPhone.waitFor({ timeout: 45000 });
    if (shots) await phone.screenshot({ path: `${shots}/popup-on-phone.png` });
    await onPhone.getByRole('textbox', { name: /mail/i }).fill(email);
    await onPhone.locator('form').getByRole('button').first().click();
    const person = await until(async () => (await call('GET', `/admin/subscribers?q=${encodeURIComponent(email)}`)).find((row) => row.email === email), 'The address is not among the subscribers');
    cleanUp.push(() => call('DELETE', `/admin/subscribers/${person.id}`));
    const { id } = (await draft()).doc.popups.at(-1);
    await until(async () => (await call('GET', '/admin/design/popup-stats'))[id]?.submits === 1, 'The sign-up is not counted');
    await phone.context().close();
  });
  await run('statistics of the popup', async () => {
    const popup = (await draft()).doc.popups.at(-1);
    const stats = (await call('GET', '/admin/design/popup-stats'))[popup.id];
    expect(stats?.views >= 2 && stats.submits === 1, `Counted ${JSON.stringify(stats)}`);
    await ui.open();
    await ui.area('Popups');
    await page.getByText(/^\d+ seen · 1 signed up$/).waitFor();
    return JSON.stringify(stats);
  });
};

groups.page = async () => {
  const slug = `check-sale-${Date.now().toString(36)}`;
  await run('the offers page', async () => {
    await ui.open('?page=offers');
    await ui.at.getByRole('button', { name: /^Title and banners/ }).click();
    await ui.settings.locator('[data-path="title"]').getByRole('textbox').first().fill('Offers of the check');
    await ui.frame.getByText('Offers of the check').first().waitFor();
    await ui.saved();
    expect((await draft()).doc.offers.title === 'Offers of the check', 'The title is not stored');
  });
  await run('build an own page', async () => {
    await ui.open();
    await ui.area('Pages');
    await page.getByRole('button', { name: 'New page' }).click();
    const dialog = page.getByRole('dialog', { name: 'New page' });
    await dialog.getByLabel('Name of the page').fill('Check Sale');
    await dialog.getByLabel('Address').fill(slug);
    await dialog.getByRole('button', { name: 'Create page' }).click();
    await page.getByRole('heading', { level: 2, name: 'Check Sale' }).first().waitFor();
    expect((await ui.rows()).length === 5, 'The new page has no sections');
    await ui.settings.locator('[data-path="seo_title"]').getByRole('textbox').first().fill('Check Sale 2026');
    await ui.saved();
    const stored = (await draft()).doc.pages.find((item) => item.slug === slug);
    expect(stored?.seo_title === 'Check Sale 2026' && stored.sections.length === 5, 'The page is not stored');
    await ui.frame.locator('[data-edit^="section:"]').nth(3).waitFor();
  });
  await run('open the page in the shop', async () => {
    await ui.publish('Check: page');
    const shop = await visitor();
    const res = await shop.goto(`${BASE}/p/${slug}`, { waitUntil: 'domcontentloaded' });
    expect(res.status() === 200, `The page answers ${res.status()}`);
    expect((await shop.title()).includes('Check Sale 2026'), `Its title is ${await shop.title()}`);
    if (shots) await shop.screenshot({ path: `${shots}/shop-page.png`, fullPage: true });
    await shop.context().close();
  });
  await run('switch the page off', async () => {
    await ui.area('Pages');
    await ui.more('Check Sale', 'Switch off');
    await ui.publish('Check: page off');
    const res = await context.request.get(`${BASE}/p/${slug}`);
    expect(res.status() === 404, `The page still answers ${res.status()}`);
  }, { mayFail: true });
};

groups.safety = async () => {
  await run('two windows change the design at the same time', async () => {
    await ui.open();
    const second = studio(watch(await context.newPage()));
    await second.open();
    const title = (at) => at.settings.locator('[data-path="settings.title"]').getByRole('textbox').first();
    const target = found.doc.home.sections.find(({ type }) => type === 'books_by_exam').id;
    for (const window of [ui, second]) await window.row(target).getByRole('button').first().click();
    await title(ui).fill('From the first window');
    await ui.saved();
    await title(second).fill('From the second window');
    const dialog = second.at.getByRole('dialog', { name: 'The design was changed somewhere else' });
    await dialog.waitFor();
    if (shots) await second.at.screenshot({ path: `${shots}/conflict.png` });
    await dialog.getByRole('button', { name: 'Keep my version' }).click();
    await until(async () => (await home()).find(({ id }) => id === target).settings.title === 'From the second window', 'The kept version is not stored');
    await second.at.getByRole('button', { name: 'Undo', exact: true }).first().click();
    await until(async () => (await home()).find(({ id }) => id === target).settings.title === 'From the first window', 'Undo does not bring the other version back');
    await title(ui).fill('Once more');
    const again = page.getByRole('dialog', { name: 'The design was changed somewhere else' });
    await again.getByRole('button', { name: 'Take the newest version' }).click();
    await until(async () => (await title(ui).inputValue()) === 'From the first window', 'The newest version is not shown');
    await second.at.close();
  }, { mayFail: true });
  await run('no connection', async () => {
    await context.setOffline(true);
    await ui.settings.locator('[data-path="settings.title"]').getByRole('textbox').first().fill('Without a connection');
    await until(async () => /Not saved yet/.test(await page.locator('header').first().innerText()), 'The studio does not say that the change is not saved');
    if (shots) await page.screenshot({ path: `${shots}/offline.png` });
    await context.setOffline(false);
    await ui.saved();
    expect((await home()).some(({ settings }) => settings.title === 'Without a connection'), 'The change was not sent afterwards');
  }, { mayFail: true });
  await run('reload in the middle of a change', async () => {
    await page.route('**/api/v1/admin/design', (route) => (route.request().method() === 'PUT' ? route.abort() : route.continue()));
    await ui.settings.locator('[data-path="settings.title"]').getByRole('textbox').first().fill('Before the reload');
    await wait(400);
    page.once('dialog', (dialog) => dialog.accept());
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.unroute('**/api/v1/admin/design');
    await page.getByText('Your last changes are back.').waitFor({ timeout: 60000 });
    await until(async () => (await home()).some(({ settings }) => settings.title === 'Before the reload'), 'The change from before the reload is not stored', 30000);
  }, { mayFail: true });
  await run('narrow window', async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('heading', { name: 'The design studio needs a larger screen' }).waitFor();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'The page is wider than the phone');
    if (shots) await page.screenshot({ path: `${shots}/phone.png` });
    await page.setViewportSize({ width: 1536, height: 900 });
  });
  await run('somebody who may only look', async () => {
    // One of the example staff: the catalogue role sees the design and may not change it.
    const other = await visitor({ viewport: { width: 1536, height: 900 } });
    await call('POST', '/admin/login', { email: 'catalog@gimt.store', password }, other.context());
    const viewer = studio(other);
    const { revision } = await draft();
    await viewer.open();
    await viewer.at.getByText('View only').waitFor();
    expect(!(await viewer.at.getByRole('button', { name: 'Publish', exact: true }).count()), 'A viewer sees Publish');
    expect(!(await viewer.at.getByRole('button', { name: 'Add section' }).count()), 'A viewer can add sections');
    await viewer.row(found.doc.home.sections[3].id).getByRole('button').first().click();
    expect(await viewer.settings.locator('[data-path="settings.title"]').getByRole('textbox').first().isDisabled(), 'A viewer can type in the settings');
    await viewer.at.keyboard.press('Delete');
    await wait(1500);
    expect((await draft()).revision === revision, 'A viewer changed the design');
    if (shots) await viewer.at.screenshot({ path: `${shots}/viewer.png` });
    await other.context().close();
  });
};

console.log(`\nDesign studio at ${BASE}`);
try {
  for (const [name, group] of Object.entries(groups)) if (!wanted.length || wanted.includes(name)) await group();
} finally {
  // Back to what was there: the draft, and the shop when something was published.
  step = 'put the design back';
  for (const open of context.pages()) await open.close();
  const now = await draft();
  const saved = await call('PUT', '/admin/design', { doc: found.doc, revision: now.revision });
  const live = await call('GET', '/admin/design/versions');
  if (live.length !== versions.length) {
    await call('POST', '/admin/design/publish', { note: 'Design before the check', revision: saved.revision });
    await context.request.post(`${BASE}/admin/design/refresh`, { data: await call('POST', '/admin/shop-pass') });
  }
  for (const remove of cleanUp) await remove().catch((error) => problems.push(`clean up: ${error.message}`));
  await browser.close();
}
for (const problem of [...new Set(problems)]) console.log(`  note  ${problem}`);
console.log(failed ? `\n${failed} failed` : '\nAll good');
process.exit(failed ? 1 : 0);
