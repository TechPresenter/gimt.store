'use client';

import { BookmarkPlus, CalendarHeart, Check, Download, Ellipsis, Palette, Pencil, Save, Trash2, Upload, WandSparkles } from 'lucide-react';
import { useRef, useState, type SyntheticEvent } from 'react';
import { useToast } from '@/components/providers/toast';
import { Button } from '@/components/ui/button';
import { Dropdown } from '@/components/ui/dropdown';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/overlay';
import { Skeleton } from '@/components/ui/skeleton';
import { adminApi } from '@/lib/admin/api';
import { themeFrom } from '@/lib/admin/appearance/palette';
import { isSame } from '@/lib/admin/design/paths';
import { useEditor, useEditorState } from '@/lib/admin/design/use-editor';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { errorMessage } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { fontBySlug } from '@/lib/design/fonts';
import { dateTime } from '@/lib/format';
import type { SavedTheme, ThemeDesign, ThemePreset } from '@/types/design';
import { ColorPicker } from '../../design/controls';
import { Segmented } from '../../design/controls/parts';
import { useConfirm } from '../../kit/confirm';
import { Loaded } from '../../kit/states';
import { Block, Blocks, WIDE } from '../block';
import { MiniShop } from '../mini-shop';
import { download, readJson } from '../transfer';
import { useBars } from '../use-bars';

type Apply = (label: string, theme: ThemeDesign) => void;

export function ThemesTab() {
  const { control, apply } = useApply();
  return (
    <Blocks>
      {control && <div className={cn(WIDE, 'rounded-2xl border border-line bg-surface p-3.5 shadow-card')}>{control}</div>}
      <Gallery apply={apply} />
      <FromOneColour apply={apply} />
      <Seasonal apply={apply} />
      <OwnLooks apply={apply} />
    </Blocks>
  );
}

/** What a ready look sets. Layout, movement, and what product cards show, are choices of their own. */
const LOOK = ['colors', 'button', 'fonts'] as const;
const withLook = (theme: ThemeDesign, look: ThemeDesign): ThemeDesign => ({ ...theme, colors: look.colors, button: look.button, fonts: look.fonts });
const hasLook = (theme: ThemeDesign, look: ThemeDesign) => LOOK.every((part) => isSame(theme[part], look[part]));

function useApply() {
  const editor = useEditor();
  const toast = useToast();
  const { control, dress } = useBars();
  const apply: Apply = (label, theme) => {
    editor.apply(dress({ ...editor.state.doc, theme }), { label: `Look “${label}”` });
    toast.success(`“${label}” is in your draft. Visitors see it when you publish.`, { label: 'Undo', onClick: () => editor.undo() });
  };
  return { control, apply };
}

const GROUPS = [
  { value: 'all', label: 'All' },
  { value: 'classic', label: 'Classic' },
  { value: 'bold', label: 'Bold' },
  { value: 'calm', label: 'Calm' },
] as const;

function Gallery({ apply }: { apply: Apply }) {
  const { schema } = useEditor();
  const [group, setGroup] = useState<(typeof GROUPS)[number]['value']>('all');
  const looks = schema.theme_presets.filter((preset) => preset.group !== 'season');
  return (
    <Block id="looks" Icon={Palette} title="Ready looks" text="Colours, fonts and buttons that go well together" className={WIDE}>
      <Segmented label="Kind of look" options={GROUPS} value={group} onChange={setGroup} className="mb-3" />
      <Looks looks={looks.filter((preset) => group === 'all' || preset.group === group)} apply={apply} />
    </Block>
  );
}

function Seasonal({ apply }: { apply: Apply }) {
  const { schema } = useEditor();
  const looks = schema.theme_presets.filter((preset) => preset.group === 'season');
  if (!looks.length) return null;
  return (
    <Block id="season" Icon={CalendarHeart} title="Looks for the season" text="For a festival or a busy time. Save your present look first: then it is back with one click." className={WIDE}>
      <Looks looks={looks} apply={apply} />
    </Block>
  );
}

function Looks({ looks, apply }: { looks: ThemePreset[]; apply: Apply }) {
  const editor = useEditor();
  const theme = useEditorState((state) => state.doc.theme);
  return (
    <ul className="grid grid-cols-2 gap-3 @xl:grid-cols-3 @3xl:grid-cols-4">
      {looks.map(({ key, label, theme: look }) => (
        <li key={key}>
          <LookCard label={label} look={look} isOn={hasLook(theme, look)} disabled={!editor.canEdit} onApply={() => apply(label, withLook(editor.state.doc.theme, look))} />
        </li>
      ))}
    </ul>
  );
}

function LookCard({ label, look, isOn, disabled, onApply }: { label: string; look: ThemeDesign; isOn: boolean; disabled: boolean; onApply: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={isOn}
      disabled={disabled}
      onClick={onApply}
      className={cn('block w-full overflow-hidden rounded-xl border text-left transition disabled:cursor-not-allowed', isOn ? 'border-brand-600 ring-2 ring-brand-600' : 'border-line enabled:hover:-translate-y-0.5 enabled:hover:border-brand-400 enabled:hover:shadow-lift')}
    >
      <MiniShop theme={look} />
      <span className="flex items-center gap-1.5 border-t border-line bg-surface px-2.5 py-2">
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block truncate text-[13px] font-semibold text-ink-900">{label}</span>
          <span className="mt-0.5 block truncate text-xs text-ink-500">{[...new Set([look.fonts.heading, look.fonts.body])].map((slug) => fontBySlug(slug)?.name).join(' + ')}</span>
        </span>
        {isOn && (
          <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-brand-600 text-on-brand">
            <Check size={13} strokeWidth={3} aria-label="In use" />
          </span>
        )}
      </span>
    </button>
  );
}

// ── A look from one colour ──────────────────────────────────
const STARTS = ['#6d28d9', '#1d4ed8', '#0f766e', '#15803d', '#b45309', '#c2410c', '#be123c', '#a21caf', '#334155'];

function FromOneColour({ apply }: { apply: Apply }) {
  const editor = useEditor();
  const theme = useEditorState((state) => state.doc.theme);
  const [color, setColor] = useState(theme.colors.brand);
  const made = themeFrom(color, theme);
  return (
    <Block Icon={WandSparkles} title="A look from one colour" text="Choose the colour of your brand: all others are worked out from it and easy to read">
      <div className="flex flex-wrap items-center gap-2">
        {STARTS.map((start) => (
          <button key={start} type="button" aria-label={`Start from ${start}`} aria-pressed={start === color} onClick={() => setColor(start)} style={{ backgroundColor: start }} className={cn('size-8 rounded-full inset-ring inset-ring-ink-900/15 outline-offset-2', start === color && 'ring-2 ring-brand-600 ring-offset-2 ring-offset-surface')} />
        ))}
        <ColorPicker label="Your colour" value={color} onChange={(next) => next && setColor(next)} />
      </div>
      <MiniShop theme={made} className="mt-4 rounded-xl border border-line" />
      <Button full icon={<Check size={17} />} disabled={!editor.canEdit} onClick={() => apply('My colour', made)} className="mt-4">
        Use this look
      </Button>
    </Block>
  );
}

// ── Own looks ───────────────────────────────────────────────
type Own = SavedTheme<ThemeDesign>;
const PATH = '/design/themes';

function OwnLooks({ apply }: { apply: Apply }) {
  const editor = useEditor();
  const toast = useToast();
  const list = useAdminData<Own[]>(PATH);
  const file = useRef<HTMLInputElement>(null);
  const [naming, setNaming] = useState<{ of?: Own } | null>(null);

  async function onImport(picked: File) {
    try {
      const look = await readJson<{ name?: string; theme?: ThemeDesign }>(picked);
      await adminApi.post(PATH, { name: (look.name ?? picked.name.replace(/\.json$/i, '')).slice(0, 60), theme: look.theme });
      toast.success('The look is in your list.');
      list.reload();
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }
  return (
    <Block
      id="own"
      Icon={BookmarkPlus}
      title="Your own looks"
      text="Keep the present look, or bring one from another shop"
      className={WIDE}
      action={
        editor.canEdit && (
          <>
            <input ref={file} type="file" accept=".json,application/json" hidden onChange={(e) => {
              const picked = e.target.files?.[0];
              e.target.value = '';
              if (picked) void onImport(picked);
            }} />
            <Button size="sm" variant="ghost" icon={<Upload size={16} />} onClick={() => file.current?.click()}>
              Import
            </Button>
            <Button size="sm" variant="outline" icon={<Save size={16} />} onClick={() => setNaming({})}>
              Save this look
            </Button>
          </>
        )
      }
    >
      <Loaded of={list} skeleton={<Skeleton className="h-40 rounded-xl" />}>
        {(looks) =>
          looks.length ? (
            <ul className="grid grid-cols-2 gap-3 @xl:grid-cols-3 @3xl:grid-cols-4">
              {looks.map((look) => (
                <li key={look.id}>
                  <OwnLook look={look} apply={apply} onRename={() => setNaming({ of: look })} onRemoved={list.reload} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-xl border-2 border-dashed border-brand-200 px-4 py-7 text-center text-[13px] text-ink-500">None yet. “Save this look” keeps colours, fonts, buttons, cards and movement as they are now.</p>
          )
        }
      </Loaded>
      <Modal open={naming !== null} onClose={() => setNaming(null)} size="sm" title={naming?.of ? 'Rename this look' : 'Save this look'}>
        <NameForm
          start={naming?.of?.name ?? ''}
          onSave={async (name) => {
            if (naming?.of) await adminApi.patch(`${PATH}/${naming.of.id}`, { name });
            else await adminApi.post(PATH, { name, theme: editor.state.doc.theme });
            toast.success(naming?.of ? 'The look has its new name.' : `“${name}” is saved.`);
            setNaming(null);
            list.reload();
          }}
        />
      </Modal>
    </Block>
  );
}

function OwnLook({ look, apply, onRename, onRemoved }: { look: Own; apply: Apply; onRename: () => void; onRemoved: () => void }) {
  const editor = useEditor();
  const confirm = useConfirm();
  const theme = useEditorState((state) => state.doc.theme);

  async function onDelete() {
    if (await confirm({ title: `Delete “${look.name}”?`, text: 'The look disappears from this list for everybody. The design of the shop does not change.', confirmLabel: 'Delete look', danger: true, run: () => adminApi.del(`${PATH}/${look.id}`) })) onRemoved();
  }
  return (
    <div className="relative">
      <LookCard label={look.name} look={look.theme} isOn={isSame(look.theme, theme)} disabled={!editor.canEdit} onApply={() => apply(look.name, look.theme)} />
      <Dropdown
        label={`More for ${look.name}`}
        align="end"
        trigger={<Ellipsis size={17} aria-hidden />}
        triggerClass="absolute top-3 right-1.5 flex size-8 items-center justify-center rounded-lg bg-surface/95 text-ink-900 shadow-card hover:text-brand-700"
        header={<p className="text-xs">{[look.created_by, dateTime(look.created_at)].filter(Boolean).join(', ')}</p>}
        items={[
          ...(editor.canEdit ? [{ label: 'Rename', icon: <Pencil size={16} />, onSelect: onRename }] : []),
          { label: 'Export', icon: <Download size={16} />, onSelect: () => download(`look-${look.name}`, { name: look.name, theme: look.theme }) },
          ...(editor.canEdit ? [null, { label: 'Delete', icon: <Trash2 size={16} />, danger: true, onSelect: () => void onDelete() }] : []),
        ]}
      />
    </div>
  );
}

function NameForm({ start, onSave }: { start: string; onSave: (name: string) => Promise<void> }) {
  const [name, setName] = useState(start);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: SyntheticEvent) {
    event.preventDefault();
    if (!name.trim()) return setError('Give it a name you will recognise.');
    setBusy(true);
    try {
      await onSave(name.trim());
    } catch (cause) {
      setError(errorMessage(cause));
      setBusy(false);
    }
  }
  return (
    <form onSubmit={onSubmit}>
      <Field label="Name" error={error}>
        <Input data-autofocus value={name} maxLength={60} placeholder="For example: Summer 2027" onChange={(e) => setName(e.target.value)} />
      </Field>
      <Button type="submit" full loading={busy} className="mt-5">
        Save
      </Button>
    </form>
  );
}
