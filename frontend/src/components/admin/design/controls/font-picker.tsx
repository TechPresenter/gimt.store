'use client';

import { ChevronDown } from 'lucide-react';
import { useEffect, useState, type CSSProperties } from 'react';
import { cn } from '@/lib/cn';
import { BASE_FONT, fontBySlug, fontFaces, FONTS, fontStack, type FontFamily } from '@/lib/design/fonts';
import { useControls } from './context';
import { BOX, Flyout, Segmented } from './parts';
import { SearchList, type ListEntry } from './search-list';

export interface FontPickerProps {
  /** Slug from public/fonts/catalog.json. */
  value: string;
  onChange(value: string): void;
  label: string;
  role?: 'heading' | 'body';
  disabled?: boolean;
}

const KINDS = { all: 'All', sans: 'Clean', serif: 'Classic', display: 'Playful', hindi: 'Hindi' } as const;
type Kind = keyof typeof KINDS;
const isKind = (font: FontFamily, kind: Kind) => kind === 'all' || (kind === 'hindi' ? font.devanagari : font.category === kind);
const declared = new Set([BASE_FONT]);

/** font-family for a sample. The rules are added to the page once; the browser fetches a file when a text in that font becomes visible. */
function useFont(slug: string): string {
  const font = fontBySlug(slug);
  useEffect(() => {
    if (!font || declared.has(font.slug)) return;
    declared.add(font.slug);
    document.head.append(Object.assign(document.createElement('style'), { textContent: fontFaces(font) }));
  }, [font]);
  return font ? `${fontStack(font)}, sans-serif` : 'inherit';
}

export const FontText = ({ font, className, style, children }: { font: string; className?: string; style?: CSSProperties; children: string }) => (
  <span className={className} style={{ ...style, fontFamily: useFont(font) }}>
    {children}
  </span>
);

/** The families of the shop, each shown in its own letters. */
export function FontPicker({ value, onChange, label, role = 'body', disabled }: FontPickerProps) {
  const controls = useControls();
  const chosen = fontBySlug(value);
  return (
    <Flyout
      label={label}
      current={chosen?.name ?? value}
      disabled={disabled ?? controls.disabled}
      panelClass="w-[21rem]"
      triggerClass={cn(BOX, 'flex h-12 w-full items-center gap-2 px-3 text-left')}
      trigger={
        <>
          <FontText font={value} className={cn('min-w-0 flex-1 truncate text-[17px]', role === 'heading' && 'font-bold')}>
            {chosen?.name ?? value}
          </FontText>
          <ChevronDown size={16} aria-hidden className="shrink-0 text-ink-500" />
        </>
      }
    >
      {(close) => (
        <Panel
          value={value}
          role={role}
          label={label}
          onPick={(slug) => {
            onChange(slug);
            close();
          }}
        />
      )}
    </Flyout>
  );
}

function Panel({ value, role, label, onPick }: { value: string; role: 'heading' | 'body'; label: string; onPick: (slug: string) => void }) {
  const { fonts } = useControls();
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<Kind>('all');
  const partner = fontBySlug(role === 'body' ? fonts.heading : fonts.body);
  const matching = (font: FontFamily) => partner !== undefined && (role === 'body' ? partner.pairs.includes(font.slug) : font.pairs.includes(partner.slug));
  const found = FONTS.filter((font) => isKind(font, kind) && `${font.name} ${font.note}`.toLowerCase().includes(query.trim().toLowerCase()));
  const sorted = [...found.filter(matching), ...found.filter((font) => !matching(font))];

  const entries = sorted.map(
    (font): ListEntry => ({
      key: font.slug,
      chosen: font.slug === value,
      group: matching(font) ? `Goes well with ${partner?.name}` : 'All fonts',
      content: <Sample font={font} role={role} />,
    }),
  );
  return (
    <SearchList label={label} query={query} onQuery={setQuery} entries={entries} onPick={onPick} placeholder="Search fonts" empty="No font with this name." listClass="max-h-80">
      <Segmented label="Kind of font" value={kind} onChange={setKind} options={(Object.keys(KINDS) as Kind[]).map((key) => ({ value: key, label: KINDS[key] }))} className="mt-2" />
    </SearchList>
  );
}

const Sample = ({ font, role }: { font: FontFamily; role: 'heading' | 'body' }) => (
  // Rows outside the visible part are not drawn, so their font files are not fetched.
  <span className="block [contain-intrinsic-size:auto_3.75rem] [content-visibility:auto]">
    <span className="flex items-baseline justify-between gap-2">
      <FontText font={font.slug} className={cn('truncate text-[17px] leading-snug', role === 'heading' && 'font-bold')}>
        {font.name}
      </FontText>
      {font.devanagari && <FontText font={font.slug} className="shrink-0 text-sm text-ink-600">हिन्दी</FontText>}
    </span>
    <FontText font={font.slug} className="block truncate text-[13px] text-ink-600">Books for every exam, 1234567890</FontText>
    <span className="block truncate text-xs text-ink-500">{font.note}</span>
  </span>
);

const LEADS = ['noto-sans', 'plus-jakarta-sans', 'poppins', 'montserrat', 'playfair-display', 'lora', 'merriweather', 'outfit', 'manrope', 'baloo-2', 'fredoka', 'mukta'];

/** Matching heading and text fonts, applied together. */
export function FontPairs({ onApply }: { onApply: (heading: string, body: string) => void }) {
  const { fonts, disabled } = useControls();
  const pairs = LEADS.flatMap((slug) => {
    const lead = fontBySlug(slug);
    const body = lead?.pairs.find((other) => other !== slug) ?? slug;
    return lead ? [{ heading: lead, body }] : [];
  });
  return (
    <div>
      <p className="mb-1.5 text-[13px] font-semibold text-ink-900">Ready pairs</p>
      <ul className="-mx-1 flex snap-x gap-2 overflow-x-auto px-1 pb-2">
        {pairs.map(({ heading, body }) => {
          const on = fonts.heading === heading.slug && fonts.body === body;
          return (
            <li key={heading.slug} className="w-36 shrink-0 snap-start">
              <button type="button" disabled={disabled} aria-pressed={on} onClick={() => onApply(heading.slug, body)} className={cn('block h-full w-full rounded-lg border bg-surface p-2.5 text-left transition-colors', on ? 'border-brand-600 ring-1 ring-brand-600' : 'border-line enabled:hover:border-brand-400')}>
                <FontText font={heading.slug} className="block truncate text-base leading-snug font-bold text-ink-950">Study smart</FontText>
                <FontText font={body} className="mt-0.5 block text-xs leading-snug text-ink-600">Books for every exam</FontText>
                <span className="mt-1.5 block text-[11px] leading-tight text-ink-500">
                  {heading.name} + {fontBySlug(body)?.name}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
