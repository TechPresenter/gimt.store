// The Appearance section of the panel with a real browser: every tab, the live preview, undo, saving, publishing, switches.
// node tools/checks/appearance.mjs [tabs design floating code features versions roles laptop tablet phone] [--shots=folder] [--api=http://127.0.0.1:port]
// It never touches the shop's database: it starts its own API on a database of its own (gimtstore_test_appearance, dropped at the
// end) and leads every request of the test browser there. Pages come from the running dev server. --api uses an API that runs
// already, on a database with "test" in its name.
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BASE, launch } from '../browser.mjs';
import { secret, signInTo, startApi } from '../test-api.mjs';

const args = process.argv.slice(2);
const option = (name) => args.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
const shots = option('shots');
const wanted = args.filter((arg) => !arg.startsWith('--'));
if (shots) mkdirSync(shots, { recursive: true });

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const expect = (condition, message) => {
  if (!condition) throw new Error(message);
};
/** Tries again until the value is true, for things that follow a moment later. */
async function until(read, message, ms = 12000) {
  for (const end = Date.now() + ms; ; ) {
    const value = await read();
    if (value) return value;
    if (Date.now() > end) throw new Error(message);
    await wait(120);
  }
}

// ── The windows of the panel ─────────────────────────────────
const api = option('api') ? { url: option('api'), stop() {} } : await startApi('gimtstore_test_appearance');
const HEADERS = { 'X-GIMT-Client': 'web', Origin: BASE };
let browser;
const problems = [];
let step = '';
let failed = 0;

/** A window of the panel, signed in, whose requests go to the API of this check. */
async function windowFor(email, password, viewport = { width: 1536, height: 864 }) {
  const context = await browser.newContext({ viewport, reducedMotion: 'reduce' });
  context.setDefaultTimeout(20000);
  context.setDefaultNavigationTimeout(90000);
  await signInTo(api, context, email, password);
  const page = await context.newPage();
  // React's hint about script tags belongs to the dev server: ?plain=1 needs its script only in pages that come from the server.
  page.on('console', (m) => m.type() === 'error' && !/^(Failed to load resource|Encountered a script tag)/.test(m.text()) && problems.push(`${step}: console ${m.text().slice(0, 300)}`));
  page.on('pageerror', (e) => problems.push(`${step}: ${String(e).slice(0, 300)}`));
  page.on('response', (r) => r.status() >= 400 && r.status() !== 422 && problems.push(`${step}: HTTP ${r.status()} ${r.request().method()} ${r.url().replace(BASE, '')}`));
  const call = async (method, path, data) => {
    const res = await context.request.fetch(`${api.url}/api/v1${path}`, { method, data, headers: HEADERS });
    const body = await res.json().catch(() => null);
    expect(res.ok(), `${method} ${path}: ${res.status()} ${JSON.stringify(body?.error ?? '').slice(0, 300)}`);
    return body?.data;
  };
  return { context, page, call };
}

async function run(name, fn) {
  step = name;
  const start = Date.now();
  try {
    const note = await fn();
    console.log(`  ok    ${name}${note ? `: ${note}` : ''} (${((Date.now() - start) / 1000).toFixed(1)} s)`);
  } catch (error) {
    failed++;
    console.log(`  FAIL  ${name}: ${String(error.message ?? error).split('\n').slice(0, 4).join(' | ')}`);
    if (shots) await main?.page.screenshot({ path: join(shots, `fail-${name.replace(/\W+/g, '-').slice(0, 60)}.png`) }).catch(() => {});
  }
}

const TABS = ['general', 'themes', 'admin', 'website', 'layout', 'header', 'footer', 'colors', 'elements', 'motion', 'floating', 'features', 'mobile', 'code', 'advanced'];
let main;

async function openTab(tab, { page } = main) {
  const link = page.locator(`nav[aria-label="Appearance"] a[href="/admin/appearance/${tab}"]`);
  if (await link.count()) await link.click();
  else await page.goto(`${BASE}/admin/appearance/${tab}`);
  await page.locator(`nav[aria-label="Appearance"] a[aria-current=page][href$="/${tab}"]`).waitFor({ timeout: 60000 });
  await until(async () => (await page.locator('main section[aria-label], main [role=alert]').count()) > 0 && !(await page.locator('main [role=status][aria-label^=Loading]').count()), `The tab "${tab}" does not load.`, 40000);
}
/** The page inside the preview, once it shows the draft. */
async function preview({ page } = main) {
  const frame = await until(() => page.frames().find((f) => f.url().includes('/studio-preview')), 'There is no preview.');
  await frame.locator('[data-edit="header"], header').first().waitFor({ timeout: 90000 });
  return frame;
}
const draft = () => main.call('GET', '/admin/design').then(({ doc }) => doc);
const saved = () => until(async () => (await main.page.locator('main header [role=status]').innerText()).match(/Draft saved|Live in the shop/), 'The draft is not saved.', 20000);
const undo = () => main.page.getByRole('button', { name: 'Undo', exact: true }).first().click();
const card = (name) => main.page.locator(`main section[aria-label="${name}"]`);
/** Opens a card whose settings are folded away. */
async function openCard(name) {
  const button = card(name).locator('h2 button');
  if ((await button.getAttribute('aria-expanded')) === 'false') await button.click();
  return card(name);
}
const token = (frame, name) => frame.evaluate((key) => getComputedStyle(document.documentElement).getPropertyValue(key).trim().toLowerCase(), name);

/** One change: visible in the preview, taken back, done again, saved, and still there after loading the page again. */
async function change({ tab, make, seen, stored }) {
  await openTab(tab);
  const frame = await preview();
  const before = await seen(frame);
  const old = JSON.stringify(await stored(await draft()));
  await make();
  await until(async () => (await seen(frame)) !== before, `The preview does not follow (it stays at ${before}).`);
  const after = await seen(frame);
  await saved();
  await until(async () => JSON.stringify(await stored(await draft())) !== old, 'The change is not saved.');
  await undo();
  await until(async () => (await seen(frame)) === before, `Undo does not bring ${before} back in the preview, it shows ${await seen(frame)}.`);
  await main.page.getByRole('button', { name: 'Redo', exact: true }).first().click();
  await until(async () => (await seen(frame)) === after, 'Redo does not bring the change again.');
  await saved();
  const value = JSON.stringify(await stored(await draft()));
  expect(value !== old, 'The change is lost after undo and redo.');
  await main.page.reload();
  await until(async () => (await seen(await preview())) === after, 'The change is not there after loading the page again.', 40000);
  return `${before} → ${after}`;
}
/** The number field of a setting; its name ends with the unit. */
const number = (card, name) => card.getByRole('textbox', { name });
const fill = async (field, value) => {
  await field.fill(value);
  await field.press('Enter');
};

/** Every tab in a window of this size, and the preview, which a button opens where it has no place beside the settings. */
async function size(width, height) {
  const { page } = main;
  await page.setViewportSize({ width, height });
  for (const tab of TABS) {
    await run(`tab ${tab} at ${width} px`, async () => {
      await openTab(tab);
      await wait(500);
      const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      expect(wide <= 0, `The page is ${wide} pixels too wide.`);
      if (shots) await page.screenshot({ path: join(shots, `${tab}-${width}.png`) });
    });
  }
  await run(`the preview at ${width} px`, async () => {
    await openTab('layout');
    if (width >= 1280) return void (await preview());
    await page.getByRole('button', { name: 'Preview', exact: true }).click();
    await preview();
    if (shots) await page.screenshot({ path: join(shots, `preview-${width}.png`) });
    await page.getByRole('button', { name: 'Close the preview' }).click();
  });
  await page.setViewportSize({ width: 1536, height: 864 });
}

const PARTS = {
  async tabs() {
    for (const tab of TABS) {
      await run(`tab ${tab} opens`, async () => {
        await openTab(tab);
        await wait(400);
        const wide = await main.page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        expect(wide <= 0, `The page is ${wide} pixels too wide.`);
        const text = await main.page.locator('main').innerText();
        expect(!/could not be loaded|Not found|undefined|NaN/.test(text), 'Something is missing on the tab.');
        if (shots) await main.page.screenshot({ path: join(shots, `${tab}.png`) });
      });
    }
    await run('the search leads to a single setting', async () => {
      await main.page.keyboard.press('Escape');
      await main.page.locator('h1').first().click();
      await main.page.keyboard.press('/');
      await main.page.keyboard.type('height of the logo');
      await main.page.getByRole('option', { name: /Height of the logo/ }).first().click();
      await main.page.waitForURL('**/admin/appearance/{header,general}');
      await main.page.getByRole('slider', { name: /Height of the logo/ }).waitFor();
    });
  },

  async design() {
    const { page } = main;
    await run('a ready look changes the whole shop', () =>
      change({
        tab: 'themes',
        make: () => page.getByRole('button', { name: /Ocean blue/ }).click(),
        seen: (frame) => token(frame, '--color-brand-600'),
        stored: ({ theme }) => theme.colors,
      }),
    );
    await run('a colour is typed in', () =>
      change({
        tab: 'colors',
        make: async () => {
          await page.getByRole('button', { name: /^Main colour/ }).click();
          await fill(page.locator('[popover]:popover-open input[type=text], [popover]:popover-open input:not([type])').first(), '#0f766e');
          await page.keyboard.press('Escape');
        },
        seen: (frame) => token(frame, '--color-brand-600'),
        stored: ({ theme }) => theme.colors.brand,
      }),
    );
    await run('a ready font pair is one step', () =>
      change({
        tab: 'colors',
        make: () => card('Fonts').getByRole('button', { name: /Poppins \+/ }).click(),
        seen: (frame) => frame.evaluate(() => [document.querySelector('main h2') ?? document.body, document.body].map((el) => getComputedStyle(el).fontFamily.split(',')[1].trim()).join(' + ')),
        stored: ({ theme }) => [theme.fonts.heading, theme.fonts.body],
      }),
    );
    await run('light buttons ask for dark words', async () => {
      await openTab('elements');
      const buttons = await openCard('Buttons');
      const colors = JSON.stringify((await draft()).theme.button);
      for (const name of [/^Colour/, /^Second colour/]) {
        await buttons.getByRole('button', { name }).first().click();
        await fill(page.locator('[popover]:popover-open input[type=text], [popover]:popover-open input:not([type])').first(), '#ffe066');
        await page.keyboard.press('Escape');
        // Changes of the buttons in quick succession are one step.
        await wait(1300);
      }
      await buttons.getByRole('button', { name: 'Use dark text' }).click();
      await until(async () => (await draft()).theme.button.text === '#10112e', 'The words stay white.');
      expect(!(await buttons.getByText('hard to read').count()), 'The warning stays.');
      for (let i = 0; i < 3; i++) await undo();
      await until(async () => JSON.stringify((await draft()).theme.button) === colors, 'Undo does not bring the buttons back.');
    });
    await run('the corners of buttons', () =>
      change({
        tab: 'elements',
        make: async () => fill(number(await openCard('Buttons'), /Round corners/), '22'),
        seen: (frame) => token(frame, '--radius-btn'),
        stored: ({ theme }) => theme.button.radius,
      }),
    );
    await run('the width of the shop', () =>
      change({
        tab: 'layout',
        make: async () => fill(number(await openCard('Width and spacing'), /Widest content/), '1280'),
        seen: (frame) => frame.evaluate(() => Math.round(document.querySelector('.container-page')?.getBoundingClientRect().width ?? 0)),
        stored: ({ theme }) => theme.layout.width,
      }),
    );
    await run('the height of the logo', () =>
      change({
        tab: 'header',
        make: async () => fill(number(await openCard('Logo'), /Height of the logo/), '64'),
        seen: (frame) => frame.evaluate(() => Math.round(document.querySelector('[data-edit="header"] img, header img')?.getBoundingClientRect().height ?? 0)),
        stored: ({ header }) => header.logo_height,
      }),
    );
    await run('a part of the footer is switched off', () =>
      change({
        tab: 'footer',
        make: () => card('Promises above the footer').getByRole('switch').click(),
        seen: (frame) => frame.evaluate(() => document.querySelector('[data-edit="footer"], footer')?.innerText.length ?? 0),
        stored: ({ footer }) => footer.trust.show,
      }),
    );
    await run('a section is hidden', () =>
      change({
        tab: 'website',
        make: () => page.getByRole('button', { name: /^Hide Promo cards/ }).click(),
        seen: (frame) => frame.locator('[data-edit^="section:"]:visible').count(),
        stored: ({ home }) => home.sections.map(({ hidden }) => hidden),
      }),
    );
    await run('products in a row on phones', () =>
      change({
        tab: 'mobile',
        make: async () => {
          await page.getByRole('button', { name: /^Phones below/ }).click();
          await fill(number(await openCard('Distances and columns'), /Products in a row.*phone/i), '1');
        },
        seen: (frame) => frame.evaluate(() => [...document.querySelectorAll('style')].some(({ textContent }) => /--cols:\s*1\b/.test(textContent ?? ''))),
        stored: ({ theme }) => theme.layout.listing.columns.phone,
      }),
    );
  },

  async floating() {
    const { page } = main;
    const outlined = (frame, name) => frame.locator('[data-studio]').getByText(name, { exact: true }).first().waitFor();
    await run('a floating button is added with one click', () =>
      change({
        tab: 'floating',
        make: async () => {
          await card('Floating buttons').getByRole('button', { name: 'WhatsApp chat', exact: true }).click();
        },
        seen: (frame) => frame.locator('[data-edit^="floating:"]:visible').count(),
        stored: ({ floating }) => floating.items.map(({ id, active }) => [id, active]),
      }),
    );
    await run('a click in the preview opens its settings', async () => {
      const frame = await preview();
      const { items } = (await draft()).floating;
      const at = items.findLastIndex(({ kind }) => kind === 'whatsapp');
      await frame.locator(`[data-edit="floating:${items[at].id}"]`).first().click();
      await outlined(frame, items[at].name);
      await card('Floating buttons').getByRole('textbox', { name: /^Name/ }).first().waitFor();
    });
    await run('it is dragged inside the preview', async () => {
      const frame = await preview();
      const item = (await draft()).floating.items.findLast(({ kind }) => kind === 'whatsapp');
      const box = await frame.locator(`[data-edit="floating:${item.id}"]`).first().boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      for (const up of [8, 40, 90, 120]) await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 - up, { steps: 3 });
      await page.mouse.up();
      return until(async () => {
        const { y } = (await draft()).floating.items.find(({ id }) => id === item.id).place.desktop;
        return y !== item.place.desktop.y && `${item.place.desktop.y} → ${y} px from the edge`;
      }, 'The button stays where it was.');
    });
    await run('it is dragged to another corner', async () => {
      const { items } = (await draft()).floating;
      const item = items.findLast(({ kind }) => kind === 'whatsapp');
      await card('Where everything sits').scrollIntoViewIfNeeded();
      const box = await card('Where everything sits').getByRole('button', { name: new RegExp(`^${item.name}`) }).boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      const frame = await card('Where everything sits').getByRole('button', { name: new RegExp(`^${item.name}`) }).evaluate((el) => el.parentElement.getBoundingClientRect().toJSON());
      await page.mouse.move(frame.left + frame.width / 2, frame.top + frame.height / 2, { steps: 5 });
      await page.mouse.move(frame.left + 14, frame.bottom - 14, { steps: 5 });
      await page.mouse.up();
      await saved();
      const corner = await until(async () => {
        const now = (await draft()).floating.items.find(({ id }) => id === item.id).place.desktop.corner;
        return now !== item.place.desktop.corner && now;
      }, 'The button stays in its corner.');
      expect(corner === 'bottom-left', `The button went to ${corner}.`);
      return corner;
    });
  },

  async code() {
    const { page } = main;
    const box = () => page.getByRole('textbox', { name: 'CSS for all devices' });
    await run('own CSS works in the preview while typing', () =>
      change({
        tab: 'code',
        make: () => box().fill('body {\n  outline: 3px solid rgb(1, 2, 3);\n}'),
        seen: (frame) => frame.evaluate(() => getComputedStyle(document.body).outlineColor),
        stored: ({ css }) => css.all,
      }),
    );
    await run('dangerous CSS is refused, with the line', async () => {
      const before = (await draft()).css.all;
      await box().fill('p {\n  color: red;\n}\n@import url(https://example.com/x.css);');
      await page.getByRole('button', { name: 'Line 4' }).waitFor();
      expect((await draft()).css.all === before, 'The refused CSS was stored.');
      await box().fill(before);
      await saved();
    });
    await run('a script is saved, and asks before it runs', async () => {
      const list = card('Custom scripts');
      await list.getByRole('button', { name: 'New script' }).click();
      const form = page.getByRole('dialog', { name: 'New script' });
      await form.getByLabel('Name').fill('Check script');
      await form.getByRole('textbox', { name: 'Code' }).fill('console.log("hello");');
      await form.getByRole('button', { name: 'Save script' }).click();
      await list.getByText('Check script', { exact: true }).waitFor();
      await list.getByRole('switch', { name: /Check script/ }).click();
      await page.getByRole('button', { name: 'I trust this code, run it' }).click();
      await until(async () => (await main.call('GET', '/admin/scripts')).some(({ name, active }) => name === 'Check script' && active), 'The script is not running.');
      await list.getByRole('button', { name: 'Earlier versions of Check script' }).click();
      const versions = page.getByRole('dialog', { name: /Earlier versions of/ });
      await versions.getByRole('button', { name: 'Bring back' }).first().click();
      await until(async () => (await main.call('GET', '/admin/scripts')).every(({ active }) => !active), 'The earlier version does not come back switched off.');
      await list.getByRole('button', { name: 'Delete Check script' }).click();
      await page.getByRole('button', { name: 'Delete script' }).click();
      await until(async () => !(await main.call('GET', '/admin/scripts')).length, 'The script is still there.');
    });
  },

  async features() {
    const { page } = main;
    const isOn = async (key) => (await main.call('GET', '/admin/features')).groups.flatMap(({ features }) => features).find((feature) => feature.key === key).on;
    await run('a simple function is switched at once', async () => {
      await openTab('features');
      await page.locator('[data-feature=share_button]').getByRole('switch').click();
      await until(async () => !(await isOn('share_button')), 'The switch does nothing.');
    });
    await run('an important one asks and says what happens', async () => {
      const toggle = page.locator('[data-feature=reviews]').getByRole('switch');
      await toggle.click();
      const question = page.getByRole('dialog', { name: /Switch off “Reviews and stars”/ });
      expect(/Nothing is deleted/.test(await question.innerText()), 'The question does not say what happens.');
      await question.getByRole('button', { name: 'Go back' }).click();
      expect(await isOn('reviews'), 'It was switched off without a yes.');
      await toggle.click();
      await question.getByRole('button', { name: 'Switch it off' }).click();
      await until(async () => !(await isOn('reviews')), 'The switch does nothing.');
    });
    await run('a change is undone from the history', async () => {
      await page.getByRole('button', { name: 'What was changed' }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Undo' }).first().click();
      await until(() => isOn('reviews'), 'Undo does nothing.');
      await page.keyboard.press('Escape');
    });
    await run('searching and filtering', async () => {
      await page.getByRole('textbox', { name: 'Find a function' }).fill('wishlist');
      await until(async () => (await page.locator('[data-feature]').count()) < 4, 'The search does nothing.');
      expect(await page.locator('[data-feature=wishlist]').isVisible(), 'The wishlist is not found.');
      await page.getByRole('button', { name: 'Clear the search' }).click();
      await page.getByRole('button', { name: /^Off \d/ }).or(page.getByRole('radio', { name: /^Off \d/ })).first().click();
      await until(() => page.locator('[data-feature=share_button]').isVisible(), 'The function that is off is not listed.');
      await page.getByRole('button', { name: /^All \d/ }).or(page.getByRole('radio', { name: /^All \d/ })).first().click();
    });
    await run('a single category is hidden and shown', async () => {
      const all = async () => (await main.call('GET', '/admin/categories')).flatMap((category) => [category, ...category.children]);
      // One that the menu shows cannot be hidden: the first that can.
      let free;
      for (const category of await all()) {
        const put = (is_active) => main.call('PUT', `/admin/categories/${category.id}`, { is_active });
        if (!category.children.length && (await put(false).then(() => put(true), () => false))) {
          free = category;
          break;
        }
      }
      const read = async () => (await all()).find(({ id }) => id === free.id).is_active;
      const toggle = page.getByRole('tabpanel').getByRole('switch', { name: free.name, exact: true });
      await toggle.click();
      await until(async () => !(await read()), 'The switch does nothing.');
      await toggle.click();
      await until(read, 'The category does not come back.');
      return free.name;
    });
    await run('the team can look at the closed shop', async () => {
      // The shop that runs here is open; what matters is the pass and the new window.
      await main.context.route('**/admin/shop-look', (route) => (route.request().postDataJSON().pass ? route.fulfill({ json: { ok: true } }) : route.abort()));
      await main.call('PUT', '/admin/features', { changes: { shop_open: { on: false } }, confirm: ['shop_open'] });
      try {
        await page.reload();
        const [tab] = await Promise.all([main.context.waitForEvent('page'), page.getByRole('button', { name: 'Look at the shop' }).click()]);
        await tab.waitForURL(`${BASE}/`, { waitUntil: 'commit' });
        await tab.close();
        await page.getByRole('button', { name: 'Open the shop again' }).click();
        await until(() => isOn('shop_open'), 'The shop stays closed.');
      } finally {
        await main.call('PUT', '/admin/features', { changes: { shop_open: { on: true } } });
      }
    });
  },

  async versions() {
    const { page } = main;
    const live = async () => (await main.call('GET', '/site?design=2')).design.header.logo_height;
    await run('publishing shows the draft in the shop', async () => {
      await openTab('header');
      const field = number(await openCard('Logo'), /Height of the logo/);
      const next = Number(await field.inputValue()) === 52 ? '54' : '52';
      await fill(field, next);
      await saved();
      await page.getByRole('button', { name: 'Publish', exact: true }).first().click();
      const dialog = page.getByRole('dialog', { name: /Publish/ });
      await dialog.getByRole('button', { name: /Publish/ }).click();
      await until(async () => `${await live()}` === next, 'The shop does not show the change.', 20000);
      return `${next} px`;
    });
    await run('an earlier version comes back into the draft', async () => {
      await openTab('advanced');
      const list = card('Earlier versions');
      await until(async () => (await list.getByRole('button', { name: 'Bring back' }).count()) > 1, 'The new version is not in the list.');
      const before = (await draft()).header.logo_height;
      await list.getByRole('button', { name: 'Bring back' }).last().click();
      const yes = page.getByRole('dialog').getByRole('button', { name: /Bring|Yes/ });
      if (await yes.count()) await yes.first().click();
      await until(async () => (await draft()).header.logo_height !== before, 'The draft is still the same.');
      await undo();
      await until(async () => (await draft()).header.logo_height === before, 'Undo does not bring the draft back.');
    });
    await run('an earlier version with a dead link says so', async () => {
      const slug = 'check-globes';
      const { id } = await main.call('POST', '/admin/categories', { name: 'Check globes', slug, is_active: true });
      const publish = async (edit) => {
        const { doc, revision } = await main.call('GET', '/admin/design');
        edit(doc.header.menu);
        const next = await main.call('PUT', '/admin/design', { doc, revision });
        await main.call('POST', '/admin/design/publish', { revision: next.revision, note: null });
      };
      await publish((menu) => menu.items.push({ id: 'check', label: 'Globes', url: `/category/${slug}`, kind: 'category', slug }));
      await publish((menu) => menu.items.pop());
      await main.call('DELETE', `/admin/categories/${id}`);
      await page.goto(`${BASE}/admin/appearance/advanced`);
      const list = card('Earlier versions');
      await until(async () => (await list.getByRole('button', { name: 'Bring back' }).count()) > 1, 'The new version is not in the list.', 40000);
      await list.getByRole('button', { name: 'Bring back' }).nth(1).click();
      const window = page.getByRole('dialog', { name: 'One link leads nowhere' });
      const yes = page.getByRole('dialog').getByRole('button', { name: /Bring|Yes/ });
      await window.or(yes).first().waitFor();
      if (await yes.count()) await yes.first().click();
      await window.getByText(`“${slug}” was deleted or is hidden`).waitFor();
      if (shots) await page.screenshot({ path: join(shots, 'dead-link.png') });
      await window.getByRole('button', { name: 'I will look at them later' }).click();
      await window.waitFor({ state: 'hidden' });
      await undo();
      await until(async () => (await draft()).header.menu.items.every((item) => item.slug !== slug), 'Undo does not bring the draft back.');
    });
    await run('the design goes into a file and comes back', async () => {
      const [file] = await Promise.all([page.waitForEvent('download'), card('Export and import').getByRole('button', { name: 'Download the draft' }).click()]);
      const path = await file.path();
      const before = JSON.stringify(await draft());
      expect(JSON.parse(readFileSync(path, 'utf8')), 'The file is empty.');
      await card('Export and import').locator('input[type=file]').setInputFiles({ name: 'design.json', mimeType: 'application/json', buffer: readFileSync(path) });
      await page.getByRole('button', { name: 'Use it as my draft' }).click();
      await page.getByText('The design is in your draft.').waitFor();
      expect(JSON.stringify(await draft()) === before, 'The design is not the same after the round trip.');
    });
    await run('one part goes back to the original', async () => {
      await card('Back to the original design').getByRole('button', { name: 'Theme' }).click();
      await page.getByRole('dialog', { name: 'Back to the original design' }).getByRole('button', { name: 'Put back' }).click();
      await until(async () => (await draft()).theme.colors.brand.toLowerCase() === '#6d28d9', 'The theme is not the original one.');
    });
  },

  async roles() {
    await run('somebody of the catalogue may look, but not change', async () => {
      const other = await windowFor('catalog@gimt.store', secret('SEED_ADMIN_PASSWORD'));
      try {
        await openTab('header', other);
        await other.page.getByText('View only').first().waitFor();
        expect(!(await other.page.locator('a[href="/admin/appearance/features"]').count()), 'The switches are offered.');
        expect(await other.page.getByRole('slider', { name: /Height of the logo/ }).isDisabled(), 'The fields can be changed.');
        const refused = await other.context.request.put(`${api.url}/api/v1/admin/features`, { data: { changes: { blog: { on: false } } }, headers: HEADERS });
        expect(refused.status() === 403, `The API answers ${refused.status()}.`);
      } finally {
        await other.context.close();
      }
    });
  },

  laptop: () => size(1280, 800),
  tablet: () => size(1024, 768),
  phone: () => size(390, 844),
};

try {
  browser = await launch();
  main = await windowFor('admin@gimt.store', secret('SEED_ADMIN_PASSWORD'));
  // A session that the shop knows as well means that --api leads to its database: nothing may be changed there.
  expect((await main.context.request.get(`${BASE}/api/v1/admin/me`)).status() === 401, 'This API works on the database of the shop. Leave --api out.');
  // An API that was used before may have something left.
  for (const { id } of await main.call('GET', '/admin/scripts')) await main.call('DELETE', `/admin/scripts/${id}`);
  await main.call('PUT', '/admin/features', { changes: { share_button: { on: true } } });
  await main.call('POST', '/admin/design/reset', { part: 'all', revision: (await main.call('GET', '/admin/design')).revision });
  for (const [name, part] of Object.entries(PARTS)) if (!wanted.length || wanted.includes(name)) await part();
} finally {
  await browser?.close();
  api.stop();
}
const seen = [...new Set(problems)];
if (seen.length) console.log(`\nProblems on the pages:\n  ${seen.join('\n  ')}`);
console.log(failed || seen.length ? `\n${failed} failed, ${seen.length} problems` : '\nEverything works.');
process.exit(failed || seen.length ? 1 : 0);
