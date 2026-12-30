'use client';

import { Check, LayoutDashboard } from 'lucide-react';
import { useToast } from '@/components/providers/toast';
import { useEditor, useEditorState } from '@/lib/admin/design/use-editor';
import { isSame } from '@/lib/admin/design/paths';
import { cn } from '@/lib/cn';
import type { LayoutDesign } from '@/types/design';
import { Block, Blocks, WIDE } from '../block';
import { SettingsCard } from '../settings-card';

export const LayoutTab = () => (
  <Blocks>
    <Presets />
    <SettingsCard group="width" startsOpen />
    <SettingsCard group="listing" after={<Elsewhere>categories, searches and collections</Elsewhere>} />
    <SettingsCard group="product" after={<Elsewhere>every product page</Elsewhere>} />
    <SettingsCard group="headerLayout" />
  </Blocks>
);

const Elsewhere = ({ children }: { children: string }) => <p className="mt-4 text-[13px] text-ink-500">The preview shows pages without this. After publishing you see it on {children}.</p>;

/** Whole arrangements in one click; every value can be changed afterwards. */
function Presets() {
  const editor = useEditor();
  const toast = useToast();
  const layout = useEditorState((state) => state.doc.theme.layout);
  const presets = editor.schema.layout_presets;
  if (!presets?.length) return null;

  function apply(label: string, next: LayoutDesign) {
    editor.apply({ ...editor.state.doc, theme: { ...editor.state.doc.theme, layout: next } }, { label: `Layout “${label}”` });
    toast.success(`The layout “${label}” is in your draft.`, { label: 'Undo', onClick: () => editor.undo() });
  }
  return (
    <Block id="presets" Icon={LayoutDashboard} title="Ready layouts" text="A good start in one click. You can change every value afterwards." className={WIDE}>
      <ul className="grid grid-cols-2 gap-2.5 @xl:grid-cols-3 @3xl:grid-cols-6">
        {presets.map(({ key, label, description, layout: preset }) => {
          const on = isSame(preset, layout);
          return (
            <li key={key}>
              <button
                type="button"
                aria-pressed={on}
                disabled={!editor.canEdit}
                onClick={() => apply(label, preset)}
                className={cn('flex h-full w-full flex-col overflow-hidden rounded-xl border text-left transition disabled:cursor-not-allowed', on ? 'border-brand-600 ring-1 ring-brand-600' : 'border-line enabled:hover:-translate-y-0.5 enabled:hover:border-brand-400 enabled:hover:shadow-lift')}
              >
                <DrawnLayout layout={preset} />
                <span className="flex-1 px-2.5 py-2">
                  <span className="flex items-center gap-1 text-[13px] font-semibold text-ink-900">
                    {label} {on && <Check size={14} aria-label="In use" className="text-brand-600" />}
                  </span>
                  <span className="mt-0.5 block text-xs leading-snug text-ink-500">{description}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </Block>
  );
}

/** Width, distances, cards in a row, filters and header of a layout as a small page. */
function DrawnLayout({ layout }: { layout: LayoutDesign }) {
  const inner = 120 * Math.min(1, layout.width / 1760);
  const left = (128 - inner) / 2;
  const gap = Math.max(2, (layout.spacing.desktop / 100) * 6);
  const { filters, columns } = layout.listing;
  const hasSide = filters !== 'drawer';
  const cards = columns.desktop;
  const area = inner - (hasSide ? 20 : 0);
  const start = left + (filters === 'left' ? 20 : 0);
  const width = (area - (cards - 1) * 3) / cards;
  const top = layout.header === 'stacked' ? 20 : 14;
  const height = (78 - top - 14 - 2 * gap) / 2;
  return (
    <svg viewBox="0 0 128 78" aria-hidden className="w-full bg-soft">
      <rect width="128" height={layout.header === 'compact' ? 9 : 5} className="fill-brand-600" />
      <rect x={layout.header === 'stacked' ? 54 : left} y={layout.header === 'compact' ? 2.5 : 7} width="20" height="4" rx="1.5" className={layout.header === 'compact' ? 'fill-white' : 'fill-ink-900/75'} />
      {layout.header === 'stacked' && <rect x="34" y="14" width="60" height="2.5" rx="1" className="fill-ink-500/40" />}
      <rect x={left} y={top} width={inner} height="14" rx="2" className="fill-brand-300" />
      {hasSide && <rect x={filters === 'left' ? left : left + inner - 17} y={top + 14 + gap} width="17" height={2 * height + gap - 2} rx="2" className="fill-brand-100" />}
      {[0, 1].flatMap((line) =>
        Array.from({ length: cards }, (_, i) => <rect key={`${line} ${i}`} x={start + i * (width + 3)} y={top + 14 + gap + line * (height + gap / 2)} width={width} height={Math.max(3, height - 2)} rx="1.5" className="fill-surface stroke-line" strokeWidth="0.75" />),
      )}
    </svg>
  );
}
