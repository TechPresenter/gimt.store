'use client';

import { ArrowLeft, EllipsisVertical, Monitor, Moon, Redo2, Send, Smartphone, Sun, Undo2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { Segmented } from '@/components/admin/design/controls/parts';
import { useConfirm } from '@/components/admin/kit/confirm';
import { useToast } from '@/components/providers/toast';
import { Alert } from '@/components/ui/alert';
import { Button, IconButton } from '@/components/ui/button';
import { Dropdown, type MenuItem } from '@/components/ui/dropdown';
import { Skeleton } from '@/components/ui/skeleton';
import { TabList, TabPanel, Tabs } from '@/components/ui/tabs';
import { allBlocks, blocksFor, copyBlock, createBlock, insertBlock, locate, moveBlock, removeBlock, siblingsAt, updateBlock, variablesFor, type Place } from '@/lib/admin/email/design';
import { isSame, useHistory } from '@/lib/admin/email/history';
import { useEmailSchema } from '@/lib/admin/email/schema';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { useUnsavedWarning, UNSAVED } from '@/lib/admin/use-unsaved-warning';
import { ApiError, errorMessage } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import type { BlockSchema, BrandLook, EmailOverview, MailBlock, MailDesign, MailUse } from '@/types/email';
import { MailFormProvider } from '../form/context';
import { MailCanvas, type Dragged } from './canvas';
import { DEVICES, type Device } from './frame';
import { BlockInspector, EmptyMail, MailInspector } from './inspector';
import { BlockLibrary } from './library';
import { PersonPicker, type Person } from './person-picker';
import { MailStructure } from './structure';
import { TestDialog } from './test-dialog';
import { usePreview } from './use-preview';

interface MailStudioProps {
  title: string;
  /** Small line below the title: when this mail is sent. */
  note?: string;
  use: MailUse;
  design: MailDesign;
  readOnly?: boolean;
  /** Mistakes the server has found, by path from "design". */
  errors?: Record<string, string>;
  save: { label: string; done: string; run: (design: MailDesign) => Promise<unknown>; closes?: boolean };
  onClose: () => void;
  menu?: (MenuItem | null)[];
  backLabel: string;
}

const MAX_BLOCKS = 60;
type Key = Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'shiftKey' | 'target' | 'preventDefault'>;

const EDITABLE = 'input, textarea, select, [contenteditable=true]';
const isTyping = (target: EventTarget | null) => target instanceof Element && target.closest(EDITABLE) !== null;

/** The mail builder. It covers the whole window; the page it was opened from stays below. */
export function MailStudio({ title, note, use, design: start, readOnly = false, errors: startErrors, save, onClose, menu, backLabel }: MailStudioProps) {
  const schema = useEmailSchema();
  const confirm = useConfirm();
  const toast = useToast();
  const { value: design, set, undo, redo, canUndo, canRedo } = useHistory(start);
  const [saved, setSaved] = useState(start);
  const [errors, setErrors] = useState<Record<string, string>>(startErrors ?? {});
  const [saving, setSaving] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [panel, setPanel] = useState('blocks');
  const [device, setDevice] = useState<Device>('desktop');
  const [dark, setDark] = useState(false);
  const [view, setView] = useState<'mail' | 'text'>('mail');
  const [person, setPerson] = useState<Person | null>(null);
  const [dragged, setDragged] = useState<Dragged | null>(null);
  const [isTesting, setTesting] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);

  const look = useAdminData<BrandLook>('/email/brand').data;
  const overview = useAdminData<EmailOverview>('/email/overview').data;
  const { preview, error, isLoading, retry } = usePreview({ design, use, email: person?.email, marks: true });
  const variables = useMemo(() => variablesFor(schema, use), [schema, use]);
  const palette = useMemo(() => (look ? [...new Set([look.accent, look.heading, look.text, look.soft, look.band_from, look.band_to])] : []), [look]);
  const library = blocksFor(schema, use);
  const dirty = !isSame(design, saved);
  const current = locate(design, selected);
  const currentSchema = schema.blocks.find((block) => block.key === current?.block.type);
  const warnings = preview?.warnings ?? [];
  const marked = new Set([
    ...warnings.flatMap((warning) => warning.block ?? []),
    ...Object.keys(errors).flatMap((path) => blockAt(design, path)?.id ?? []),
  ]);
  useUnsavedWarning(dirty && !readOnly);

  useEffect(() => {
    const el = dialog.current;
    if (el && !el.open) el.showModal();
    // The page below must not scroll, nor show its scrollbar beside the builder.
    const page = document.documentElement.style;
    page.overflow = 'hidden';
    page.scrollbarGutter = 'auto';
    return () => {
      page.overflow = '';
      page.scrollbarGutter = '';
      el?.close();
    };
  }, []);

  // ── Changes ───────────────────────────────────────────────
  function place(block: MailBlock, at: Place) {
    if (allBlocks(design).length >= MAX_BLOCKS) return toast.error(`A mail holds ${MAX_BLOCKS} blocks at most.`);
    set((now) => insertBlock(now, block, at));
    setSelected(block.id);
  }
  function add(block: BlockSchema) {
    // Below the selected block, in its column if the new one fits there; else at the end, but above the footer.
    const footer = design.blocks.findIndex((item) => item.type === 'footer');
    const end = { parent: null, column: 0, index: footer < 0 ? design.blocks.length : footer };
    const inside = current?.place.parent && !block.nested ? locate(design, current.place.parent)?.place : current?.place;
    const isEmptyColumns = current?.block.type === 'columns' && block.nested && current.block.columns?.findIndex((column) => !column.length);
    if (typeof isEmptyColumns === 'number' && isEmptyColumns >= 0) return place(createBlock(block), { parent: current?.block.id ?? null, column: isEmptyColumns, index: 0 });
    place(createBlock(block), inside && current?.block.type !== 'footer' ? { ...inside, index: inside.index + 1 } : end);
  }
  function drop(item: Dragged, at: Place) {
    if (item.kind === 'new') return place(createBlock(item.schema), at);
    set((now) => moveBlock(now, item.block.id, at));
    setSelected(item.block.id);
  }
  function step(id: string, by: -1 | 1) {
    const at = locate(design, id)?.place;
    if (!at) return;
    const { index } = at;
    if (index + by < 0 || index + by >= siblingsAt(design, at).length) return;
    set((now) => moveBlock(now, id, { ...at, index: by > 0 ? index + 2 : index - 1 }));
  }
  function duplicate(id: string) {
    const found = locate(design, id);
    if (found) place(copyBlock(found.block), { ...found.place, index: found.place.index + 1 });
  }
  function remove(id: string) {
    const block = locate(design, id)?.block;
    if (!block || schema.blocks.find((item) => item.key === block.type)?.locked) return;
    set((now) => removeBlock(now, id));
    setSelected(null);
    toast.info('Block deleted. The arrow at the top or Ctrl+Z brings it back.');
  }

  // ── Saving and leaving ────────────────────────────────────
  async function run() {
    if (saving || readOnly) return;
    setSaving(true);
    try {
      await save.run(design);
      setSaved(design);
      setErrors({});
      if (save.done) toast.success(save.done);
      if (save.closes) onClose();
    } catch (failure) {
      const fields = failure instanceof ApiError ? failure.fields : {};
      setErrors(fields);
      const first = Object.keys(fields)[0];
      if (first) setSelected(blockAt(design, first)?.id ?? null);
      toast.error(Object.values(fields)[0] ?? errorMessage(failure));
    } finally {
      setSaving(false);
    }
  }
  async function leave() {
    if (dirty && !readOnly && !(await confirm({ ...UNSAVED, text: 'Your changes to this mail have not been saved.' }))) return;
    onClose();
  }

  function onKeyDown(e: Key) {
    const isCommand = e.ctrlKey || e.metaKey;
    const key = e.key.toLowerCase();
    if (isCommand && key === 's') {
      e.preventDefault();
      void run();
    } else if (isCommand && (key === 'z' || key === 'y') && !(e.target instanceof HTMLElement && e.target.isContentEditable)) {
      e.preventDefault();
      if (key === 'y' || e.shiftKey) redo();
      else undo();
    } else if (!isTyping(e.target) && selected && !readOnly && (key === 'delete' || key === 'backspace')) {
      e.preventDefault();
      remove(selected);
    } else if (key === 'escape') setSelected(null);
  }

  const focusFirst = () => dialog.current?.querySelector<HTMLElement>(`[data-first] :is(textarea, input, [contenteditable=true])`)?.focus();
  const hint = current ? `A click puts it below “${currentSchema?.label}”.` : 'A click puts it at the end.';

  return (
    <dialog
      ref={dialog}
      aria-label={`Mail: ${title}`}
      onCancel={(e) => e.preventDefault()}
      onKeyDown={(e: ReactKeyboardEvent) => !(e.target instanceof Element && e.target.closest('dialog') !== dialog.current) && onKeyDown(e.nativeEvent)}
      className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none flex-col bg-panel p-0 text-ink-600 open:flex"
    >
      <MailFormProvider variables={variables} disabled={readOnly} canMakeCoupons={use.type === 'flow' && variables.some((variable) => variable.group === 'coupon')} palette={palette}>
        <header className="flex min-h-14 shrink-0 flex-wrap items-center gap-x-2 gap-y-1 border-b border-line bg-surface px-2 py-1.5 sm:px-3">
          <IconButton label={backLabel} icon={<ArrowLeft size={19} />} onClick={() => void leave()} />
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[15px] leading-tight font-semibold text-ink-900">{title}</h1>
            <p className="truncate text-xs text-ink-500">{readOnly ? 'You can look at this mail, but not change it.' : dirty ? 'Changes not saved yet' : (note ?? 'Saved')}</p>
          </div>
          {!readOnly && (
            <div className="flex max-lg:hidden">
              <IconButton label="Undo (Ctrl+Z)" icon={<Undo2 size={18} />} disabled={!canUndo} onClick={undo} />
              <IconButton label="Redo (Ctrl+Y)" icon={<Redo2 size={18} />} disabled={!canRedo} onClick={redo} />
            </div>
          )}
          <Segmented label="Show the mail as on a" value={device} onChange={setDevice} options={[{ value: 'desktop', label: 'Computer', icon: <Monitor size={17} /> }, { value: 'phone', label: 'Phone', icon: <Smartphone size={17} /> }]} />
          <Segmented label="Show" value={view} onChange={setView} options={[{ value: 'mail', label: 'Mail' }, { value: 'text', label: 'Plain text' }]} className="max-xl:hidden" />
          <IconButton label={dark ? 'Show in light mode' : 'Show as in dark mode'} aria-pressed={dark} icon={dark ? <Sun size={18} /> : <Moon size={18} />} onClick={() => setDark(!dark)} />
          <span className="max-lg:hidden"><PersonPicker value={person} onChange={setPerson} /></span>
          {!readOnly && <Button size="sm" variant="outline" icon={<Send size={15} />} onClick={() => setTesting(true)}><span className="max-sm:sr-only">Send test</span></Button>}
          {/* Changes are only possible on a wide screen; a tablet that is turned in between can still save them. */}
          {!readOnly && <Button size="sm" className={cn(!dirty && 'max-lg:hidden')} loading={saving} disabled={!dirty && !save.closes} onClick={() => void run()}>{save.label}</Button>}
          {menu && <Dropdown align="end" label="More" trigger={<EllipsisVertical size={18} />} triggerClass="flex size-9 items-center justify-center rounded-lg text-ink-900 hover:bg-brand-50" items={menu} />}
        </header>

        <div className="flex min-h-0 flex-1">
          {!readOnly && (
            <aside aria-label="Blocks" className="flex w-72 shrink-0 flex-col border-r border-line bg-surface max-lg:hidden">
              <Tabs defaultValue="blocks" value={panel} onChange={setPanel} className="flex min-h-0 flex-1 flex-col">
                <TabList label="Left panel" look="underline" className="shrink-0 px-4" tabs={[{ value: 'blocks', label: 'Add blocks' }, { value: 'structure', label: 'Order of the mail' }]} />
                <TabPanel value="blocks" className="min-h-0 flex-1"><BlockLibrary blocks={library} onAdd={add} onDrag={setDragged} hint={hint} /></TabPanel>
                <TabPanel value="structure" className="min-h-0 flex-1"><MailStructure design={design} schemas={schema.blocks} selected={selected} onSelect={setSelected} onChange={set} marked={marked} readOnly={readOnly} /></TabPanel>
              </Tabs>
            </aside>
          )}

          <main className="min-w-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4 sm:px-6" onClick={(e) => e.target === e.currentTarget && setSelected(null)}>
            {!readOnly && <Alert className="mb-4 lg:hidden">To change this mail, open it on a computer or turn your tablet sideways. Here you can look at it and send yourself a test.</Alert>}
            <button type="button" onClick={() => setSelected(null)} style={{ maxWidth: DEVICES[device] }} className="mx-auto mb-3 block w-full rounded-xl border border-line bg-surface px-4 py-2.5 text-left hover:border-brand-300">
              <span className="block truncate text-[15px] font-semibold text-ink-900">{preview?.subject ?? (design.subject || 'Subject')}</span>
              <span className="mt-0.5 flex justify-between gap-3 text-[13px] text-ink-500">
                <span className="truncate">{overview ? `${overview.sender.name} <${overview.sender.email}>` : ''}</span>
                <span role="status" className={cn('shrink-0 transition-opacity', isLoading ? 'opacity-100' : 'opacity-0')}>{isLoading && 'Updating…'}</span>
              </span>
            </button>
            {error && <Alert tone="error" className="mx-auto mb-3 max-w-2xl" action={<Button size="sm" variant="outline" onClick={retry}>Try again</Button>}>{error}</Alert>}
            {person && preview?.uses_example && <Alert className="mx-auto mb-3 max-w-2xl">{person.name ?? person.email} has nothing yet that fits this occasion, so parts of the mail show example data.</Alert>}
            {!design.blocks.length && (
              <div onDragOver={(e) => dragged && e.preventDefault()} onDrop={() => dragged && drop(dragged, { parent: null, column: 0, index: 0 })} className="mb-4">
                <EmptyMail onAdd={() => { const heading = schema.blocks.find((block) => block.key === 'heading'); if (heading) add(heading); }} />
              </div>
            )}
            {!preview ? (
              !error && <Skeleton className="mx-auto h-[70vh] max-w-2xl rounded-2xl" />
            ) : view === 'text' ? (
              <pre style={{ maxWidth: DEVICES[device] }} className="mx-auto rounded-xl border border-line bg-surface p-5 font-mono text-[13px] leading-6 break-words whitespace-pre-wrap text-ink-900">{preview.text}</pre>
            ) : (
              <MailCanvas
                key={device}
                html={preview.html}
                design={design}
                width={DEVICES[device]}
                dark={dark}
                schemas={schema.blocks}
                selected={selected}
                onSelect={setSelected}
                onOpen={focusFirst}
                dragged={dragged}
                onDrag={setDragged}
                onDrop={drop}
                onMove={step}
                onCopy={duplicate}
                onRemove={remove}
                onKeyDown={onKeyDown}
                readOnly={readOnly}
              />
            )}
          </main>

          <aside aria-label="Settings" className="flex w-[340px] shrink-0 flex-col border-l border-line bg-surface max-lg:hidden">
            {current && currentSchema ? (
              <BlockInspector
                key={current.block.id}
                design={design}
                block={current.block}
                schema={currentSchema}
                isNested={current.place.parent !== null}
                errors={errors}
                warnings={warnings}
                onChange={(change, key) => set((now) => updateBlock(now, current.block.id, change), `${current.block.id} ${key}`)}
                onClose={() => setSelected(null)}
                onCopy={() => duplicate(current.block.id)}
                onRemove={() => remove(current.block.id)}
              />
            ) : (
              <MailInspector design={design} use={use} errors={errors} preview={preview} sender={overview?.sender.name ?? 'Your shop'} onSelect={setSelected} onChange={(key, value) => set((now) => ({ ...now, [key]: value }), key)} />
            )}
          </aside>
        </div>
        <TestDialog open={isTesting} onClose={() => setTesting(false)} mail={{ design, use, email: person?.email }} />
      </MailFormProvider>
    </dialog>
  );
}

/** The block a path of the server points at. */
function blockAt(design: MailDesign, path: string): MailBlock | undefined {
  const [, index, column, inner] = /^design\.blocks\.(\d+)(?:\.columns\.(\d+)\.(\d+))?/.exec(path) ?? [];
  const block = design.blocks[Number(index ?? -1)];
  return column === undefined ? block : block?.columns?.[Number(column)]?.[Number(inner)];
}
