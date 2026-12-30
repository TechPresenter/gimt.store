'use client';

import { Check } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

/** Small drawings for choices that are about arrangement. A box is [x, y, width, height, colour]. */
type Shade = 'brand' | 'mid' | 'pale' | 'line' | 'dark';
type Box = readonly [x: number, y: number, width: number, height: number, shade?: Shade];
const FILL: Record<Shade, string> = { brand: 'fill-brand-600', mid: 'fill-brand-300', pale: 'fill-brand-100', line: 'fill-ink-500/30', dark: 'fill-ink-900/75' };

const row = (y: number, count: number, x: number, width: number, height: number): Box[] => Array.from({ length: count }, (_, i): Box => [x + i * (width + 4), y, width, height, 'pale']);
const page: Box[] = [[8, 34, 80, 18, 'pale']];

/** By all options of the choice, joined in alphabetical order. */
const SKETCHES: Record<string, Record<string, Box[]>> = {
  'compact designed stacked': {
    designed: [[0, 0, 96, 6, 'brand'], [8, 11, 16, 7, 'dark'], [30, 11, 34, 7, 'line'], [70, 11, 18, 7, 'mid'], [8, 23, 80, 4, 'line'], ...page],
    stacked: [[0, 0, 96, 6, 'brand'], [38, 10, 20, 8, 'dark'], [72, 11, 16, 6, 'mid'], [22, 23, 52, 4, 'line'], ...page],
    compact: [[8, 6, 6, 1.6, 'dark'], [8, 9.5, 6, 1.6, 'dark'], [8, 13, 6, 1.6, 'dark'], [19, 6, 16, 8, 'dark'], [70, 7, 18, 6, 'mid'], [8, 22, 80, 30, 'pale']],
  },
  'drawer left right': {
    left: [[8, 8, 18, 44, 'mid'], ...row(8, 3, 32, 16, 20), ...row(32, 3, 32, 16, 20)],
    right: [[70, 8, 18, 44, 'mid'], ...row(8, 3, 8, 16, 20), ...row(32, 3, 8, 16, 20)],
    drawer: [[8, 7, 20, 7, 'brand'], ...row(19, 4, 8, 17, 15), ...row(38, 4, 8, 17, 15)],
  },
  'grid list': {
    grid: [...row(8, 4, 8, 17, 20), ...row(32, 4, 8, 17, 20)],
    list: [0, 1, 2].flatMap((i): Box[] => [[8, 7 + i * 16, 14, 13, 'mid'], [26, 8 + i * 16, 40, 4, 'line'], [26, 14 + i * 16, 28, 3, 'pale'], [74, 10 + i * 16, 14, 7, 'brand']]),
  },
  'below left': {
    below: [[8, 6, 36, 34, 'pale'], [8, 43, 8, 9, 'mid'], [18, 43, 8, 9, 'mid'], [28, 43, 8, 9, 'mid'], [52, 8, 34, 5, 'dark'], [52, 17, 22, 4, 'line'], [52, 42, 34, 9, 'brand']],
    left: [[8, 6, 8, 10, 'mid'], [8, 18, 8, 10, 'mid'], [8, 30, 8, 10, 'mid'], [19, 6, 27, 45, 'pale'], [52, 8, 34, 5, 'dark'], [52, 17, 22, 4, 'line'], [52, 42, 34, 9, 'brand']],
  },
  'accordion open tabs': {
    tabs: [[8, 8, 20, 7, 'brand'], [31, 8, 20, 7, 'pale'], [54, 8, 20, 7, 'pale'], [8, 20, 80, 3, 'line'], [8, 27, 74, 3, 'line'], [8, 34, 78, 3, 'line'], [8, 41, 50, 3, 'line']],
    accordion: [[8, 6, 80, 8, 'mid'], [12, 18, 70, 3, 'line'], [12, 24, 52, 3, 'line'], [8, 31, 80, 8, 'pale'], [8, 43, 80, 8, 'pale']],
    open: [[8, 6, 26, 5, 'dark'], [8, 14, 80, 3, 'line'], [8, 20, 66, 3, 'line'], [8, 30, 26, 5, 'dark'], [8, 38, 80, 3, 'line'], [8, 44, 60, 3, 'line']],
  },
};

type Options = { value: string | number; label: string }[];
const keyOf = (options: Options) => options.map(({ value }) => String(value)).sort().join(' ');
export const hasSketches = (options: Options) => keyOf(options) in SKETCHES;

export const Sketch = ({ boxes, className }: { boxes: readonly Box[]; className?: string }): ReactNode => (
  <svg viewBox="0 0 96 58" aria-hidden className={className}>
    {boxes.map(([x, y, width, height, shade = 'line'], i) => (
      <rect key={i} x={x} y={y} width={width} height={height} rx={Math.min(2, height / 2)} className={FILL[shade]} />
    ))}
  </svg>
);

interface SketchChoiceProps {
  label: string;
  options: Options;
  value: string;
  onChange: (value: string | number) => void;
  disabled?: boolean;
}

/** Arrangements as small drawings instead of names in a list. */
export function SketchChoice({ label, options, value, onChange, disabled }: SketchChoiceProps) {
  const drawings = SKETCHES[keyOf(options)] ?? {};
  return (
    <div role="radiogroup" aria-label={label} className={cn('grid gap-2', options.length === 2 ? 'grid-cols-2' : 'grid-cols-3')}>
      {options.map((option) => {
        const on = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={disabled}
            onClick={() => onChange(option.value)}
            className={cn('relative overflow-hidden rounded-xl border bg-surface text-left transition disabled:cursor-not-allowed', on ? 'border-brand-600 ring-1 ring-brand-600' : 'border-line enabled:hover:border-brand-400')}
          >
            <Sketch boxes={drawings[option.value] ?? []} className="w-full bg-soft" />
            <span className={cn('block px-2 py-1.5 text-xs leading-tight font-semibold', on ? 'text-brand-700' : 'text-ink-900')}>{option.label}</span>
            {on && (
              <span aria-hidden className="absolute top-1.5 right-1.5 flex size-5 items-center justify-center rounded-full bg-brand-600 text-on-brand">
                <Check size={13} strokeWidth={3} />
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
