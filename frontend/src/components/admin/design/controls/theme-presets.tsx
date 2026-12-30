'use client';

import { Check } from 'lucide-react';
import { isSame } from '@/lib/admin/design/paths';
import { cn } from '@/lib/cn';
import { fontBySlug } from '@/lib/design/fonts';
import type { ThemeDesign } from '@/types/design';
import { buttonStyle } from '../../appearance/mini-shop';
import { useControls } from './context';
import { FontText } from './font-picker';

export interface ThemePresetsProps {
  value: ThemeDesign;
  /** The present theme with the colours, buttons and fonts of the chosen look. */
  onApply: (theme: ThemeDesign) => void;
}

const PARTS = ['colors', 'button', 'fonts'] as const;
const isLook = (a: ThemeDesign, b: ThemeDesign) => PARTS.every((part) => isSame(a[part], b[part]));

/** Ready looks as small pages. Layout, product cards and animation stay as they are. */
export function ThemePresets({ value, onApply }: ThemePresetsProps) {
  const { schema, disabled } = useControls();
  return (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] gap-3">
      {schema.theme_presets.map(({ key, label, theme }) => {
        const { colors, button, fonts } = theme;
        const on = isLook(theme, value);
        return (
          <li key={key}>
            <button type="button" data-preset={key} aria-pressed={on} disabled={disabled} onClick={() => onApply({ ...value, colors, button, fonts })} className={cn('block w-full overflow-hidden rounded-xl border text-left transition disabled:cursor-not-allowed', on ? 'border-brand-600 ring-1 ring-brand-600' : 'border-line enabled:hover:-translate-y-0.5 enabled:hover:border-brand-400 enabled:hover:shadow-lift')}>
              <span aria-hidden className="block h-1.5" style={{ backgroundColor: colors.brand }} />
              <span aria-hidden className="block px-3.5 pt-3 pb-3.5" style={{ backgroundColor: colors.soft }}>
                <FontText font={fonts.heading} style={{ color: colors.heading, fontWeight: fonts.heading_weight }} className="block truncate text-lg leading-tight">Books that help</FontText>
                <FontText font={fonts.body} style={{ color: colors.text }} className="mt-1 block truncate text-xs">Every class, every exam</FontText>
                <span className="mt-2.5 flex items-center gap-1.5">
                  <FontText font={fonts.body} style={buttonStyle(theme, colors.surface)} className="px-2.5 py-1 text-[11px] leading-none font-semibold">Shop Now</FontText>
                  <span className="ml-auto flex gap-1">
                    {(['brand', 'accent', 'sale', 'success'] as const).map((name) => <span key={name} className="size-3.5 rounded-full inset-ring inset-ring-ink-900/10" style={{ backgroundColor: colors[name] }} />)}
                  </span>
                </span>
              </span>
              <span className="flex items-center gap-2 border-t border-line bg-surface px-3.5 py-2">
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-semibold text-ink-900">{label}</span>
                  <span className="block truncate text-xs text-ink-500">{[...new Set([fonts.heading, fonts.body])].map((slug) => fontBySlug(slug)?.name).join(' + ')}</span>
                </span>
                {on && <span className="flex shrink-0 items-center gap-1 text-xs font-semibold text-brand-700"><Check size={15} aria-hidden /> In use</span>}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
