'use client';

import { CircleCheck, Palette as PaletteIcon } from 'lucide-react';
import { useMemo } from 'react';
import { useToast } from '@/components/providers/toast';
import { tokensOf } from '@/lib/admin/appearance/tokens';
import { useAskedField } from '@/lib/admin/design/use-asked-field';
import { useEditor, useEditorState } from '@/lib/admin/design/use-editor';
import { cn } from '@/lib/cn';
import { inkOn } from '@/lib/design/color';
import type { Palette } from '@/types/design';
import { ColorPicker } from '../../design/controls';
import { hardToRead, partnersOf, readableShade } from '../../design/controls/colors';
import { FontPairs } from '../../design/controls/font-picker';
import { Block, Blocks, WIDE } from '../block';
import { fieldsOf, GROUPS } from '../cards';
import { HardToRead } from '../hard-to-read';
import { MiniShop } from '../mini-shop';
import { SettingsCard } from '../settings-card';
import { useGroup } from '../use-group';

export function ColorsTab() {
  const fonts = useGroup('fonts');
  return (
    <Blocks>
      <PaletteCard />
      <SettingsCard
        group="fonts"
        startsOpen
        before={
          <div className="mb-5">
            <FontPairs
              onApply={(heading, body) => fonts.change('fonts', { ...fonts.value, heading, body })}
            />
          </div>
        }
      />
      <SettingsCard group="textSizes" startsOpen />
      <Shades />
    </Blocks>
  );
}

/** Every colour of the shop, with a warning where text is hard to read. */
function PaletteCard() {
  const editor = useEditor();
  const toast = useToast();
  const theme = useEditorState((state) => state.doc.theme);
  const asked = useAskedField('theme');
  const fields = useMemo(() => fieldsOf(editor.schema, GROUPS.colors), [editor.schema]);
  const { colors } = theme;

  const problems = fields.flatMap((field) => {
    const key = field.key as keyof Palette;
    const against = partnersOf(key, { ...colors });
    return hardToRead(colors[key], against) ? [{ key, label: field.label, better: readableShade(colors[key], against) }] : [];
  });
  function repair() {
    const { doc } = editor.state;
    const better = Object.fromEntries(problems.flatMap((problem) => (problem.better ? [[problem.key, problem.better]] : [])));
    editor.apply({ ...doc, theme: { ...doc.theme, colors: { ...doc.theme.colors, ...better } } }, { label: 'Colours made easy to read' });
    toast.success('Done: the nearest shades that everybody can read.', { label: 'Undo', onClick: () => editor.undo() });
  }

  return (
    <Block id="colors" Icon={PaletteIcon} title="Colours" text="Each has one job. Change it here and the whole shop follows." className={WIDE}>
      <MiniShop theme={theme} className="rounded-xl border border-line" />

      {problems.length > 0 ? (
        <HardToRead fix="Take the nearest readable shades" onFix={editor.canEdit ? repair : undefined} className="mt-3">
          Hard to read: <strong>{problems.map(({ label }) => label).join(', ')}</strong>
        </HardToRead>
      ) : (
        <p className="mt-3 flex items-center gap-2 text-[13px] text-ink-600">
          <CircleCheck size={16} aria-hidden className="text-mint" /> All texts are easy to read.
        </p>
      )}

      <ul className="mt-2 grid gap-x-8 @3xl:grid-cols-2">
        {fields.map(({ key, label, help }) => {
          const path = `colors.${key}`;
          return (
            <li key={key} data-path={path} className={cn('flex items-center gap-3 border-b border-line py-2 transition-shadow', asked === path && 'rounded-lg ring-4 ring-brand-300/50')}>
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] leading-tight font-semibold text-ink-900">{label}</span>
                {help && <span className="mt-0.5 block text-xs leading-snug text-ink-500">{help}</span>}
              </span>
              <span className="w-34 shrink-0">
                <ColorPicker full label={label} value={colors[key as keyof Palette]} onChange={(next) => next && editor.change('theme', path, next, label)} against={partnersOf(key, { ...colors })} />
              </span>
            </li>
          );
        })}
      </ul>
    </Block>
  );
}

/** The steps the shop derives from the main colour, to copy into own CSS. */
function Shades() {
  const toast = useToast();
  const theme = useEditorState((state) => state.doc.theme);
  const shades = useMemo(() => tokensOf(theme)[0]?.tokens ?? [], [theme]);
  async function copy(name: string) {
    await navigator.clipboard.writeText(`var(${name})`);
    toast.success(`Copied: var(${name})`);
  }
  return (
    <Block Icon={PaletteIcon} title="Shades of your main colour" text="The shop makes them by itself. Click one to copy its name." className={WIDE}>
      <ul className="flex overflow-hidden rounded-xl">
        {shades.map(({ name, value }) => {
          const step = name.replace('--color-brand-', '');
          return (
            <li key={name} className="min-w-0 flex-1">
              <button type="button" title={`Copy var(${name})`} aria-label={`Shade ${step}, copy its name`} onClick={() => void copy(name)} className="group block w-full focus-visible:-outline-offset-3">
                <span style={{ backgroundColor: value, color: inkOn(value) }} className="flex h-13 items-center justify-center text-[10.5px] font-semibold tabular-nums group-hover:underline">
                  {step}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </Block>
  );
}
