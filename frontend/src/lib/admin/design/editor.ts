import type { DesignDoc, DesignSaved, DesignSchema, DesignState, LandingPage, NewSection, Popup, PreviewPage } from '@/types/design';
import {
  addPage, addPopup, copySection, freeSlug, insertSection, isFull, locate, pageOf, pageTarget, pageWith, popupTarget, sectionName, sectionsOf, sectionsPath, sectionTarget, targetId, targetPath, withoutId, withoutItem, type Target,
} from './document';
import { getPath, isSame, joinPath, setPath } from './paths';

const MAX_STEPS = 200;
/** Typing in one field is one step as long as the pauses are shorter than this. */
const MERGE_MS = 1200;

interface View {
  page: PreviewPage;
  target: Target | null;
}
/** The document as it was before a change. */
interface Step extends View {
  doc: DesignDoc;
  label: string;
  merge: string | null;
}

export type SavePhase =
  | 'saved'
  | 'waiting'
  | 'saving'
  /** No connection; tried again by itself. */
  | 'offline'
  /** Some values cannot be stored, see `errors`. */
  | 'refused'
  /** Somebody else has saved since. Nothing is sent until the owner decides. */
  | 'conflict';

export interface SaveState {
  phase: SavePhase;
  revision: number;
  /** The draft differs from the shop. */
  hasChanges: boolean;
  savedAt: string | null;
  savedBy: string | null;
  publishedAt: string | null;
  /** By path of the document: what is missing before publishing, and what the server refuses to store. */
  problems: Record<string, string>;
  errors: Record<string, string>;
  message: string | null;
}

export interface EditorState extends View {
  doc: DesignDoc;
  /** Field the inspector should open and focus; a new object for every request. */
  focus: { path: string } | null;
  /** What the preview outlines and whether it scrolls there; a new object for every request. */
  outline: { target: Target | null; scroll: boolean };
  past: Step[];
  future: Step[];
  save: SaveState;
}

interface Change {
  /** Shown at the undo button: "Title of Big banner slider". */
  label: string;
  /** Changes with the same key in quick succession are one step. */
  merge?: string;
  view?: Partial<View>;
}

const saveStateOf = (state: Omit<DesignSaved, 'problems'>, problems: Record<string, string>): SaveState => ({
  phase: 'saved',
  revision: state.revision,
  hasChanges: state.has_changes,
  savedAt: state.saved_at,
  savedBy: state.saved_by,
  publishedAt: state.published_at,
  problems,
  errors: {},
  message: null,
});

/** The open document with its history, the selection and the state of saving. React reads it through useEditorState(). */
/** One floating button or bar has an outline of its own, although all of them are settings of one part. */
function outlined({ floating }: DesignDoc, target: Target | null, field: string | null): Target | null {
  if (target !== 'floating' || !field) return target;
  if (field.startsWith('sticky.tabs')) return 'floating:tabs';
  const [, kind, at] = /^(items|bars)\.(\d+)/.exec(field) ?? [];
  const entry = kind && floating[kind as 'items' | 'bars'][Number(at)];
  return entry ? `floating:${entry.id}` : target;
}

export class Editor {
  readonly schema: DesignSchema;
  readonly canEdit: boolean;
  private current: EditorState;
  private listeners = new Set<() => void>();
  private changedAt = 0;

  constructor(state: DesignState, canEdit: boolean, view: View = { page: 'home', target: null }) {
    this.schema = state.schema;
    this.canEdit = canEdit;
    const { page, target } = this.valid(state.doc, view);
    this.current = { doc: state.doc, page, target, focus: null, outline: { target, scroll: true }, past: [], future: [], save: saveStateOf(state, {}) };
  }

  get state(): EditorState {
    return this.current;
  }

  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  private set(next: Partial<EditorState>): void {
    const { target } = this.current;
    this.current = { ...this.current, ...next };
    if (this.current.target !== target && !next.outline) this.current.outline = { target: this.current.target, scroll: true };
    this.listeners.forEach((listener) => listener());
  }

  setSave(next: Partial<SaveState>): void {
    this.set({ save: { ...this.current.save, ...next } });
  }

  /** The server has stored the document as it was sent; a document that changed since then still waits. */
  stored(saved: DesignSaved, sent: DesignDoc): void {
    this.set({ save: { ...saveStateOf(saved, saved.problems), phase: this.current.doc === sent ? 'saved' : 'waiting' } });
  }

  // ── Selection ───────────────────────────────────────────

  private valid(doc: DesignDoc, { page, target }: View): View {
    const exists = page === 'home' || page === 'offers' || !!pageOf(doc, page);
    return { page: exists ? page : 'home', target: target && targetPath(doc, target) !== null ? target : null };
  }

  /** Opens a part in the inspector, on its own page, and one of its fields. A click in the preview does not scroll there. */
  select(target: Target | null, field: string | null = null, scroll = true): void {
    const { doc, page } = this.current;
    const own = target?.startsWith('section:') ? pageWith(doc, targetId(target)) : target?.startsWith('page:') ? (target as PreviewPage) : target === 'offers' ? 'offers' : null;
    const view = this.valid(doc, { page: own ?? page, target });
    this.set({ ...view, focus: field ? { path: field } : null, outline: { target: outlined(doc, view.target, field), scroll } });
  }

  /** The target a path of the document belongs to. */
  ownerOf(path: string): Target {
    return locate(this.current.doc, path).target;
  }

  openPage(page: PreviewPage): void {
    if (page !== this.current.page) this.set({ ...this.valid(this.current.doc, { page, target: null }), focus: null });
  }

  // ── Changes ─────────────────────────────────────────────

  apply(doc: DesignDoc, { label, merge, view }: Change): void {
    const { doc: before, page, target, past } = this.current;
    if (doc === before || !this.canEdit) return;
    const now = Date.now();
    const isSameStep = merge !== undefined && past.at(-1)?.merge === merge && now - this.changedAt < MERGE_MS;
    this.changedAt = now;
    this.set({
      doc,
      ...this.valid(doc, { page, target, ...view }),
      past: isSameStep ? past : [...past, { doc: before, page, target, label, merge: merge ?? null }].slice(-MAX_STEPS),
      future: [],
      save: { ...this.current.save, phase: this.current.save.phase === 'conflict' ? 'conflict' : 'waiting' },
    });
  }

  /** One value of a part, `field` being the path below it. */
  change(target: Target, field: string, value: unknown, label: string): void {
    const base = targetPath(this.current.doc, target);
    if (base === null) return;
    const path = joinPath(base, field);
    if (!isSame(getPath(this.current.doc, path), value)) this.apply(setPath(this.current.doc, path, value), { label, merge: `${target} ${field}` });
  }

  /** Hindi for a text, or null to go back to the built-in translation. */
  translate(english: string, hindi: string | null): void {
    const { doc } = this.current;
    const { [english]: old, ...rest } = doc.hi;
    if ((hindi || undefined) !== old) this.apply({ ...doc, hi: hindi ? { ...doc.hi, [english]: hindi } : rest }, { label: `Hindi for “${english.slice(0, 40)}”`, merge: `hi ${english}` });
  }

  undo(): void {
    this.travel('past', 'future');
  }

  redo(): void {
    this.travel('future', 'past');
  }

  private travel(from: 'past' | 'future', to: 'past' | 'future'): void {
    const step = this.current[from].at(-1);
    if (!step) return;
    const { doc, page, target, save } = this.current;
    this.changedAt = 0;
    this.set({
      doc: step.doc,
      ...this.valid(step.doc, from === 'past' ? step : { page: step.page, target: step.target }),
      focus: null,
      [from]: this.current[from].slice(0, -1),
      [to]: [...this.current[to], { doc, page, target, label: step.label, merge: null }],
      save: { ...save, phase: save.phase === 'conflict' ? 'conflict' : 'waiting' },
    });
  }

  /** A draft that came from the server: discarded, reset, restored or changed by somebody else. It can be undone like any change. */
  replace(state: Omit<DesignState, 'schema'>, label: string): void {
    if (!isSame(state.doc, this.current.doc)) this.apply(state.doc, { label });
    this.set({ save: saveStateOf(state, {}) });
  }

  // ── Sections ────────────────────────────────────────────

  /** Null when the page is full or can have only one section of this type. */
  addSection(section: NewSection, index?: number): string | null {
    const { doc, page } = this.current;
    const list = sectionsOf(doc, page);
    const type = this.schema.sections.find((entry) => entry.type === section.type);
    if (sectionsPath(doc, page) === null || isFull('sections', list.length) || (type?.repeatable === false && list.some((other) => other.type === section.type))) return null;
    const added = insertSection(doc, page, index ?? list.length, section);
    this.apply(added.doc, { label: `Added ${sectionName(this.schema, section)}`, view: { target: sectionTarget(added.id) } });
    return added.id;
  }

  copySection(id: string): void {
    const copy = copySection(this.current.doc, id, this.schema);
    if (copy) this.apply(copy.doc, { label: 'Duplicated a section', view: { target: sectionTarget(copy.id) } });
  }

  /** Moves a section to a new place on its page, or by one place with "up" and "down". */
  moveSection(id: string, to: number | 'up' | 'down'): void {
    const { doc, page } = this.current;
    const list = sectionsOf(doc, page);
    const from = list.findIndex((section) => section.id === id);
    const index = to === 'up' ? from - 1 : to === 'down' ? from + 1 : to;
    const section = list[from];
    const path = sectionsPath(doc, page);
    if (!section || !path || index === from || index < 0 || index >= list.length) return;
    this.apply(setPath(doc, path, list.toSpliced(from, 1).toSpliced(index, 0, section)), { label: `Moved ${sectionName(this.schema, section)}`, merge: `move ${id}` });
  }

  toggleSection(id: string): void {
    const section = sectionsOf(this.current.doc, this.current.page).find((entry) => entry.id === id);
    if (section) this.change(sectionTarget(id), 'hidden', !section.hidden, `${section.hidden ? 'Showed' : 'Hid'} ${sectionName(this.schema, section)}`);
  }

  /** Removes a section, popup or landing page. Returns its name. */
  remove(target: Target): string | null {
    const { doc, target: selected } = this.current;
    const path = targetPath(doc, target);
    if (!path) return null;
    const item = getPath(doc, path) as { name?: string | null; title?: string; type?: never };
    const name = target.startsWith('section:') ? sectionName(this.schema, item as never) : item.name || item.title || 'this part';
    this.apply(withoutItem(doc, path), { label: `Deleted ${name}`, view: selected === target ? { target: null } : undefined });
    return name;
  }

  // ── Popups and pages ────────────────────────────────────

  addPopup(popup: Omit<Popup, 'id'>): string | null {
    if (isFull('popups', this.current.doc.popups.length)) return null;
    const { doc, id } = addPopup(this.current.doc, popup);
    this.apply(doc, { label: `Added the popup ${popup.name}`, view: { target: popupTarget(id) } });
    return id;
  }

  copyPopup(id: string): void {
    const popup = this.current.doc.popups.find((entry) => entry.id === id);
    if (popup) this.addPopup({ ...withoutId(popup), name: `${popup.name} (copy)`.slice(0, 60), active: false });
  }

  addPage(page: Omit<LandingPage, 'id' | 'sections'>, sections: NewSection[]): string | null {
    if (isFull('pages', this.current.doc.pages.length)) return null;
    const { doc, id } = addPage(this.current.doc, page, sections);
    this.apply(doc, { label: `Added the page ${page.title}`, view: { page: `page:${id}`, target: pageTarget(id) } });
    return id;
  }

  copyPage(id: string): void {
    const page = this.current.doc.pages.find((entry) => entry.id === id);
    if (!page) return;
    const { sections, ...settings } = withoutId(page);
    this.addPage({ ...settings, title: `${page.title} (copy)`.slice(0, 90), slug: freeSlug(this.current.doc, page.slug), active: false }, sections.map(withoutId) as NewSection[]);
  }
}
