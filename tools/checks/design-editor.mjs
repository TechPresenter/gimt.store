// The visual editor without a browser: paths, history, sections, autosave and the list of changes.
// node tools/checks/design-editor.mjs
import assert from 'node:assert/strict';
import { createRequire, registerHooks } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const src = new URL('../../frontend/src/', import.meta.url);
const swc = createRequire(src)('next/dist/build/swc');
await swc.loadBindings();
// The sources leave out file extensions and use "@/", as the bundler allows.
registerHooks({
  load(url, context, next) {
    if (!url.endsWith('.ts')) return next(url, context);
    const { code } = swc.transformSync(readFileSync(fileURLToPath(url), 'utf8'), { jsc: { parser: { syntax: 'typescript' }, target: 'es2023' }, module: { type: 'es6' } });
    return { format: 'module', source: code, shortCircuit: true };
  },
  resolve(specifier, context, next) {
    const url = specifier.startsWith('@/') ? new URL(specifier.slice(2), src) : specifier.startsWith('.') ? new URL(specifier, context.parentURL) : null;
    return url && existsSync(fileURLToPath(`${url}.ts`)) ? next(`${url}.ts`, context) : next(specifier, context);
  },
});

const stored = new Map();
globalThis.localStorage = { getItem: (key) => stored.get(key) ?? null, setItem: (key, value) => void stored.set(key, value), removeItem: (key) => void stored.delete(key) };
globalThis.window = new EventTarget();
globalThis.document = Object.assign(new EventTarget(), { visibilityState: 'visible' });

const { getPath, setPath, isSame } = await import(new URL('lib/admin/design/paths.ts', src));
const { Editor } = await import(new URL('lib/admin/design/editor.ts', src));
const { Autosave, readBackup } = await import(new URL('lib/admin/design/autosave.ts', src));
const { describeChanges } = await import(new URL('lib/admin/design/changes.ts', src));
const { freeSlug, locate, slugOf, timing } = await import(new URL('lib/admin/design/document.ts', src));

const doc = JSON.parse(readFileSync(new URL('lib/design/default-doc.json', src), 'utf8'));
const field = (key, type, label, more = {}) => ({ key, type, label, ...more });
const schema = {
  theme: [field('colors', 'group', 'Colours', { fields: [field('brand', 'color', 'Main colour')] })],
  header: [field('sticky', 'toggle', 'Keep the header visible'), field('menu', 'group', 'Menu', { fields: [field('items', 'list', 'Menu entries', { title_key: 'label', fields: [field('label', 'text', 'Name')] })] })],
  footer: [field('copyright', 'text', 'Copyright')],
  footer_columns: Object.fromEntries(['about', 'links', 'categories', 'exams', 'newsletter'].map((type) => [type, { label: type, fields: [field('title', 'text', 'Title')] }])),
  floating: [], offers: [], page: [field('title', 'text', 'Name'), field('slug', 'text', 'Address')],
  popup: { fields: [field('title', 'text', 'Title')], templates: [] },
  section_base: [field('hidden', 'toggle', 'Hide this section')],
  section_style: [field('padding_top', 'range', 'Space above', { unit: 'px' })],
  sections: [
    { type: 'hero', label: 'Big banner slider', repeatable: false, fields: [field('slides', 'list', 'Slides', { title_key: 'title', fields: [field('title', 'text', 'Title')] })] },
    { type: 'spacer', label: 'Space', repeatable: true, fields: [field('height', 'range', 'Height', { unit: 'px' })] },
  ],
};
const state = (more = {}) => ({ doc, revision: 1, has_changes: false, saved_at: null, saved_by: null, published_at: null, schema, ...more });
const spacer = { type: 'spacer', name: null, hidden: false, devices: 'all', starts_at: null, ends_at: null, style: { padding_top: null }, settings: { height: 48, line: false } };
const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

let failed = 0;
async function check(name, run) {
  try {
    await run();
    console.log(`  ok    ${name}`);
  } catch (error) {
    failed++;
    console.log(`  FAIL  ${name}\n        ${String(error.stack ?? error).split('\n').slice(0, 8).join('\n        ')}`);
  }
}

await check('a path changes only what lies on it', () => {
  const next = setPath(doc, 'home.sections.0.settings.slides.0.title', 'New');
  assert.equal(getPath(next, 'home.sections.0.settings.slides.0.title'), 'New');
  assert.notEqual(getPath(doc, 'home.sections.0.settings.slides.0.title'), 'New');
  assert.equal(next.home.sections[1], doc.home.sections[1]);
  assert.equal(next.theme, doc.theme);
  assert.ok(Array.isArray(next.home.sections));
  assert.equal(getPath(doc, 'home.sections.99.settings.title'), undefined);
  assert.ok(isSame({ a: 1, b: [1, { c: null }] }, { b: [1, { c: null }], a: 1 }));
  assert.ok(!isSame({ a: undefined }, { b: undefined }) && !isSame([], {}));
});

await check('undo and redo go back and forth, with the place of the change', () => {
  const editor = new Editor(state(), true);
  editor.select('theme');
  for (let i = 0; i < 20; i++) editor.change('theme', i % 2 ? 'colors.brand' : 'colors.accent', `#0000${String(i).padStart(2, '0')}`, 'Colour');
  assert.equal(editor.state.past.length, 20);
  editor.openPage('offers');
  for (let i = 0; i < 20; i++) editor.undo();
  assert.ok(isSame(editor.state.doc, doc));
  assert.equal(editor.state.target, 'theme');
  for (let i = 0; i < 25; i++) editor.redo();
  assert.equal(editor.state.doc.theme.colors.brand, '#000019');
  assert.equal(editor.state.future.length, 0);
});

await check('typing in one field is one step, the same value none', () => {
  const editor = new Editor(state(), true);
  for (const text of ['N', 'Ne', 'New']) editor.change('section:hero', 'settings.slides.0.title', text, 'Title');
  assert.equal(editor.state.past.length, 1);
  editor.change('section:hero', 'settings.slides.0.title', 'New', 'Title');
  assert.equal(editor.state.past.length, 1);
  editor.undo();
  assert.equal(editor.state.doc, doc);
});

await check('sections are added, copied, moved, hidden and deleted', () => {
  const editor = new Editor(state(), true);
  const count = doc.home.sections.length;
  assert.equal(editor.addSection({ ...spacer, type: 'hero' }), null, 'a second hero');
  const id = editor.addSection(spacer, 1);
  assert.equal(editor.state.doc.home.sections[1].id, id);
  assert.equal(editor.state.target, `section:${id}`);
  editor.copySection(id);
  assert.equal(editor.state.doc.home.sections.length, count + 2);
  assert.notEqual(editor.state.doc.home.sections[2].id, id);
  editor.moveSection(id, 'up');
  assert.equal(editor.state.doc.home.sections[0].id, id);
  editor.moveSection(id, 'up');
  editor.toggleSection(id);
  assert.equal(editor.state.doc.home.sections[0].hidden, true);
  assert.equal(editor.remove(`section:${id}`), 'Space');
  assert.equal(editor.state.doc.home.sections.length, count + 1);
  while (editor.state.past.length) editor.undo();
  assert.equal(editor.state.doc, doc);
});

await check('landing pages get free addresses and unique section ids', () => {
  const editor = new Editor(state(), true);
  const page = { slug: 'sale', title: 'Sale', seo_title: null, seo_description: null, og_image: null, noindex: false, active: true };
  const id = editor.addPage(page, [spacer, spacer]);
  assert.equal(editor.state.page, `page:${id}`);
  editor.copyPage(id);
  const { pages } = editor.state.doc;
  assert.deepEqual(pages.map(({ slug, active }) => [slug, active]), [['sale', true], ['sale-2', false]]);
  assert.equal(new Set(pages.flatMap(({ sections }) => sections.map((section) => section.id))).size, 4);
  assert.equal(freeSlug(editor.state.doc, 'Sale!'), 'sale-3');
  assert.equal(slugOf('  Board Exam 2027: Books & Kits '), 'board-exam-2027-books-kits');
  assert.deepEqual(locate(editor.state.doc, 'pages.1.sections.0.settings.height'), { page: `page:${pages[1].id}`, target: `section:${pages[1].sections[0].id}`, field: 'settings.height' });
  editor.remove(`page:${id}`);
  assert.equal(editor.state.doc.pages.length, 1);
});

await check('schedules are compared in Indian time', () => {
  const at = '2027-01-10T10:00';
  const plan = (starts_at, ends_at, hidden = false) => timing({ hidden, starts_at, ends_at }, at);
  assert.deepEqual([plan(null, null), plan('2027-01-10T10:01', null), plan(null, '2027-01-10T10:00'), plan('2027-01-01T00:00', '2027-02-01T00:00'), plan(null, null, true)], [null, 'planned', 'over', null, 'hidden']);
});

await check('changes are listed in words', () => {
  const editor = new Editor(state(), true);
  editor.change('theme', 'colors.brand', '#123456', 'x');
  editor.change('header', 'sticky', false, 'x');
  editor.change('section:hero', 'settings.slides.0.title', 'Fresh books', 'x');
  editor.change('footer', 'columns.1.title', 'Help', 'x');
  editor.moveSection('hero', 'down');
  editor.addSection(spacer, 3);
  const text = describeChanges(schema, doc, editor.state.doc).map(({ title, lines }) => `${title}: ${lines.map((line) => line.text).join(' | ')}`);
  assert.deepEqual(text.slice(0, 2), ['Theme: Colours › Main colour', 'Header: Keep the header visible: off']);
  assert.match(text[2], /^Footer: Columns › “Help”: Title: “Help”$/);
  assert.equal(text[3], 'Homepage: sections: Added “Space” | New order');
  assert.equal(text[4], 'Homepage: Big banner slider: Slides › “Fresh books”: Title: “Fresh books”');
  assert.deepEqual(describeChanges(schema, doc, doc), []);
});

// ── Autosave against a small server ─────────────────────────
function server() {
  const at = { revision: 1, doc, calls: [], answer: null };
  globalThis.fetch = async (url, { method, body }) => {
    const sent = body && JSON.parse(body);
    at.calls.push([method, sent?.revision]);
    if (at.answer) return at.answer();
    const reply = (status, data) => ({ ok: status < 300, status, headers: new Headers(), json: async () => (status < 300 ? { data } : { error: data }) });
    if (method === 'GET') return reply(200, state({ doc: at.doc, revision: at.revision, saved_by: 'Somebody' }));
    if (sent.revision !== at.revision) return reply(409, { code: 'conflict', message: 'Changed elsewhere' });
    at.revision++;
    at.doc = sent.doc;
    return reply(200, { revision: at.revision, has_changes: true, saved_at: null, saved_by: 'Me', published_at: null, problems: {} });
  };
  return at;
}
const saver = (editor) => {
  const names = [];
  const autosave = new Autosave(editor, 7, (name) => names.push(name));
  return { autosave, stop: autosave.start(), names };
};

await check('the draft is saved after a pause, and again when it changed meanwhile', async () => {
  const api = server();
  const editor = new Editor(state(), true);
  const { autosave, stop } = saver(editor);
  editor.change('header', 'sticky', false, 'x');
  assert.equal(editor.state.save.phase, 'waiting');
  const saving = autosave.save();
  editor.change('header', 'logo_height', 60, 'x');
  assert.equal(await saving, false);
  assert.equal(editor.state.save.phase, 'waiting');
  await tick(1100);
  assert.equal(editor.state.save.phase, 'saved');
  assert.deepEqual(api.calls, [['PUT', 1], ['PUT', 2]]);
  assert.equal(api.doc.header.logo_height, 60);
  stop();
});

await check('without a connection the work is kept in the browser and sent later', async () => {
  const api = server();
  const editor = new Editor(state(), true);
  const { stop } = saver(editor);
  api.answer = () => Promise.reject(new TypeError('offline'));
  editor.change('header', 'sticky', false, 'x');
  await tick(1100);
  assert.equal(editor.state.save.phase, 'offline');
  assert.equal(readBackup(7).doc.header.sticky, false);
  assert.equal(readBackup(8), null);
  api.answer = null;
  window.dispatchEvent(new Event('online'));
  await tick(50);
  assert.equal(editor.state.save.phase, 'saved');
  assert.equal(readBackup(7), null);
  stop();
});

await check('a conflict waits for a decision; both can be kept', async () => {
  for (const keep of ['mine', 'theirs']) {
    const api = server();
    const editor = new Editor(state(), true);
    const { autosave, stop } = saver(editor);
    api.revision = 5;
    api.doc = setPath(doc, 'header.logo_height', 70);
    editor.change('header', 'sticky', false, 'x');
    assert.equal(await autosave.save(), false);
    assert.equal(editor.state.save.phase, 'conflict');
    editor.change('header', 'logo_height', 33, 'x');
    await tick(1100);
    assert.deepEqual(api.calls, [['PUT', 1]], 'nothing is sent during a conflict');
    await autosave.settle(keep);
    assert.equal(editor.state.save.phase, 'saved');
    assert.equal(editor.state.doc.header.logo_height, keep === 'mine' ? 33 : 70);
    assert.equal(api.doc.header.logo_height, keep === 'mine' ? 33 : 70);
    if (keep === 'theirs') {
      editor.undo();
      assert.equal(editor.state.doc.header.logo_height, 33);
    }
    stop();
  }
});

console.log(failed ? `\n${failed} failed` : '\nAll good');
process.exit(failed ? 1 : 0);
