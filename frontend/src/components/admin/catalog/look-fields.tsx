'use client';

import { Check, ChevronDown, X } from 'lucide-react';
import { Popover } from '@/components/ui/popover';
import { ICONS, Icon } from '@/components/ui/icon';
import { MediaImage } from '@/components/ui/media-image';
import { cn } from '@/lib/cn';

interface PickProps {
  value: string | null;
  onChange(value: string | null): void;
  disabled?: boolean;
}

/** One of the line icons the store can draw. */
export function IconInput({ value, onChange, disabled }: PickProps) {
  return (
    <Popover
      label="Choose an icon"
      triggerClass={cn('flex h-11 w-full items-center gap-2.5 rounded-[10px] border border-line bg-surface px-3.5 text-left text-sm text-ink-900 hover:border-brand-300', disabled && 'pointer-events-none bg-soft opacity-60')}
      panelClass="w-80 p-3"
      trigger={
        <>
          {value ? <Icon name={value} className="text-brand-600" /> : null}
          <span className={cn('flex-1', !value && 'text-ink-500')}>{value ? value.replaceAll('-', ' ') : 'Choose an icon'}</span>
          <ChevronDown size={18} aria-hidden className="text-ink-500" />
        </>
      }
    >
      {(close) => (
        <>
          <ul className="grid max-h-60 grid-cols-7 gap-1 overflow-y-auto">
            {Object.keys(ICONS).map((name) => (
              <li key={name}>
                <button
                  type="button"
                  title={name.replaceAll('-', ' ')}
                  aria-label={name.replaceAll('-', ' ')}
                  aria-pressed={name === value}
                  onClick={() => {
                    onChange(name);
                    close();
                  }}
                  className={cn('flex size-9 items-center justify-center rounded-lg', name === value ? 'bg-brand-600 text-on-brand' : 'text-ink-900 hover:bg-brand-50 hover:text-brand-700')}
                >
                  <Icon name={name} />
                </button>
              </li>
            ))}
          </ul>
          {value && (
            <button
              type="button"
              onClick={() => {
                onChange(null);
                close();
              }}
              className="mt-2 flex items-center gap-1.5 text-[13px] font-semibold text-brand-700"
            >
              <X size={15} aria-hidden /> No icon
            </button>
          )}
        </>
      )}
    </Popover>
  );
}

const TINTS: [value: string, name: string][] = [
  ['#EFF2FC', 'Ice blue'], ['#F2E4FB', 'Lilac'], ['#F7EEFC', 'Light lilac'], ['#FAF3F1', 'Blush'], ['#E5F4FA', 'Aqua'],
  ['#E9F5FC', 'Sky'], ['#EEF2F5', 'Grey'], ['#FDF2E4', 'Cream'], ['#DCEBFE', 'Blue'],
];

/** Background colour of a tile, from the palette of the design. */
export function TintInput({ value, onChange, disabled }: PickProps) {
  return (
    <div role="group" aria-label="Tile colour" className="flex flex-wrap gap-2">
      {TINTS.map(([tint, name]) => {
        const on = value?.toUpperCase() === tint;
        return (
          <button
            key={tint}
            type="button"
            title={name}
            aria-label={name}
            aria-pressed={on}
            disabled={disabled}
            onClick={() => onChange(on ? null : tint)}
            style={{ backgroundColor: tint }}
            className={cn('flex size-10 items-center justify-center rounded-lg border text-brand-700', on ? 'border-brand-600 ring-1 ring-brand-600' : 'border-line hover:border-brand-400')}
          >
            {on && <Check size={18} aria-hidden />}
          </button>
        );
      })}
    </div>
  );
}

/** Small tile with the picture or icon of a category, collection or term. */
export function LookTile({ image, icon, tint, slug, size = 40 }: { image?: string | null; icon: string | null; tint: string | null; slug?: string; size?: number }) {
  return (
    <span aria-hidden className="flex shrink-0 items-center justify-center overflow-hidden rounded-lg text-brand-700" style={{ backgroundColor: tint ?? '#F3EEFE', width: size, height: size }}>
      {image ? <MediaImage src={image} alt="" width={size} height={size} className="size-full object-contain" /> : <Icon name={icon} slug={slug} size={Math.round(size * 0.48)} />}
    </span>
  );
}
