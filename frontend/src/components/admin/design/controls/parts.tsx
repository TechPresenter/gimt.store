'use client';

import { ChevronDown, CircleAlert } from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState, type ComponentProps, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { placePanel } from '@/components/ui/popover';
import { useFieldProps } from '@/components/ui/field';
import { cn } from '@/lib/cn';

/** Look of text boxes and picker buttons in the narrow inspector. 16 px on phones stops iOS from zooming in. */
export const BOX =
  'rounded-lg border border-line bg-surface text-base text-ink-900 transition-colors placeholder:text-ink-500/75 hover:border-brand-300 focus:border-brand-500 focus:outline-2 focus:outline-offset-0 focus:outline-brand-500/25 disabled:cursor-not-allowed disabled:bg-soft disabled:text-ink-500 aria-invalid:border-rose md:text-[13px]';

/** Grey squares that show through transparent colours and pictures. */
export const CHECKER = 'bg-[repeating-conic-gradient(#e4e4ec_0_25%,#fff_0_50%)] bg-size-[12px_12px]';

interface InlineFieldProps {
  label: string;
  help?: string;
  error?: string;
  required?: boolean;
  children: ReactNode;
}

/** Label on the left, a small control on the right: for colours and switches. The control carries its own accessible name. */
export function InlineField({ label, help, error, required, children }: InlineFieldProps) {
  return (
    <div className="min-w-0">
      <div className="flex min-h-9 items-center justify-between gap-3">
        <span aria-hidden className="min-w-0 text-[13px] font-semibold text-ink-900">
          {label}
          {required && <span className="ml-0.5 text-rose">*</span>}
        </span>
        <span className="flex shrink-0 items-center gap-1">{children}</span>
      </div>
      {error && (
        <p role="alert" className="mt-1 flex items-start gap-1.5 text-[13px] font-medium text-rose">
          <CircleAlert size={15} aria-hidden className="mt-0.5 shrink-0" /> {error}
        </p>
      )}
      {help && <p className="mt-0.5 text-[13px] text-ink-500">{help}</p>}
    </div>
  );
}

interface FlyoutProps {
  /** Name of the button and of the panel. */
  label: string;
  /** What is chosen now, read after the label. */
  current?: string;
  trigger: ReactNode;
  triggerClass?: string;
  panelClass?: string;
  disabled?: boolean;
  /** Rendered only while open. */
  children: (close: () => void) => ReactNode;
}

/** Button with a floating panel. Unlike the kit's Popover it follows its button inside scrolling panels. */
export function Flyout({ label, current, trigger, triggerClass, panelClass, disabled, children }: FlyoutProps) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const field = useFieldProps({});

  const close = useCallback(() => {
    panel.current?.hidePopover();
    button.current?.focus();
  }, []);

  useEffect(() => {
    const el = panel.current;
    if (!open || !el) return;
    const place = () => {
      const anchor = button.current?.getBoundingClientRect();
      if (!anchor || !button.current) return;
      // The button was scrolled out of its panel.
      if (anchor.bottom < 0 || anchor.top > innerHeight) el.hidePopover();
      else placePanel(el, button.current, anchor.right > innerWidth / 2 ? 'bottom-end' : 'bottom-start');
    };
    const onScroll = (e: Event) => !el.contains(e.target as Node) && place();
    place();
    const resize = new ResizeObserver(place);
    resize.observe(el);
    window.addEventListener('scroll', onScroll, { passive: true, capture: true });
    window.addEventListener('resize', place);
    return () => {
      resize.disconnect();
      window.removeEventListener('scroll', onScroll, { capture: true });
      window.removeEventListener('resize', place);
    };
  }, [open]);

  return (
    <>
      <button ref={button} type="button" id={field.id} aria-describedby={field['aria-describedby']} aria-invalid={field['aria-invalid']} popoverTarget={id} aria-haspopup="dialog" aria-expanded={open} aria-label={current ? `${label}: ${current}` : label} disabled={disabled} className={triggerClass}>
        {trigger}
      </button>
      <div
        ref={panel}
        id={id}
        popover="auto"
        role="dialog"
        aria-label={label}
        onToggle={(e) => e.target === e.currentTarget && setOpen(e.newState === 'open')}
        // Escape closes the panel only, not the dialog or selection around it.
        onKeyDown={(e) => e.key === 'Escape' && e.stopPropagation()}
        className={cn('fixed m-0 max-w-[calc(100vw-1rem)] rounded-xl border border-line bg-surface p-3 text-ink-600 shadow-pop open:animate-fade-up', panelClass)}
      >
        {open && children(close)}
      </div>
    </>
  );
}

/** Native list of choices in the look of the inspector. */
export const SelectBox = ({ children, ...props }: Omit<ComponentProps<'select'>, 'className'>) => (
  <span className="relative block">
    <select {...useFieldProps({})} {...props} className={cn(BOX, 'h-9 w-full cursor-pointer appearance-none truncate pr-8 pl-2.5')}>
      {children}
    </select>
    <ChevronDown size={15} aria-hidden className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-ink-500" />
  </span>
);

interface SegmentedProps<V extends string | number> {
  label: string;
  options: readonly { value: V; label: string; icon?: ReactNode }[];
  value: V | null;
  onChange: (value: V) => void;
  disabled?: boolean;
  className?: string;
}

/** One choice of a few short ones, side by side. Options with an icon show only the icon. */
export function Segmented<V extends string | number>({ label, options, value, onChange, disabled, className }: SegmentedProps<V>) {
  const root = useRef<HTMLDivElement>(null);
  const at = options.findIndex((option) => option.value === value);
  function onKeyDown(e: KeyboardEvent) {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    const next = step && options[(Math.max(at, 0) + step + options.length) % options.length];
    if (!next || disabled) return;
    e.preventDefault();
    onChange(next.value);
    root.current?.querySelectorAll<HTMLElement>('[role=radio]')[options.indexOf(next)]?.focus();
  }
  return (
    <div ref={root} role="radiogroup" aria-label={label} onKeyDown={onKeyDown} className={cn('flex gap-0.5 rounded-lg bg-brand-50 p-0.5', className)}>
      {options.map((option, i) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={i === at}
          aria-label={option.icon ? option.label : undefined}
          title={option.icon ? option.label : undefined}
          tabIndex={i === Math.max(at, 0) ? 0 : -1}
          disabled={disabled}
          onClick={() => onChange(option.value)}
          className={cn('flex min-h-8 min-w-8 flex-auto items-center justify-center rounded-md px-2 text-center text-[13px] leading-tight font-medium transition-colors disabled:cursor-not-allowed', i === at ? 'bg-surface text-brand-700 shadow-card' : 'text-ink-600 enabled:hover:text-brand-700')}
        >
          {option.icon ?? option.label}
        </button>
      ))}
    </div>
  );
}

const SLIDER =
  'h-5 w-full cursor-pointer appearance-none rounded-full bg-transparent disabled:cursor-not-allowed disabled:opacity-60 ' +
  '[&::-webkit-slider-runnable-track]:h-(--track-h) [&::-webkit-slider-runnable-track]:rounded-full [&::-webkit-slider-runnable-track]:bg-(image:--track) ' +
  '[&::-webkit-slider-thumb]:mt-[calc((var(--track-h)-1rem)/2)] [&::-webkit-slider-thumb]:size-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-3 [&::-webkit-slider-thumb]:border-white [&::-webkit-slider-thumb]:bg-(--thumb) [&::-webkit-slider-thumb]:shadow-[0_0_0_1px_rgb(16_17_46/.25),0_1px_4px_rgb(16_17_46/.3)] ' +
  '[&::-moz-range-track]:h-(--track-h) [&::-moz-range-track]:rounded-full [&::-moz-range-track]:bg-(image:--track) ' +
  '[&::-moz-range-thumb]:size-2.5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-3 [&::-moz-range-thumb]:border-white [&::-moz-range-thumb]:bg-(--thumb) [&::-moz-range-thumb]:shadow-[0_0_0_1px_rgb(16_17_46/.25)]';

interface SliderProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  step?: number;
  /** CSS background of the track; the filled part in the brand colour by default. */
  track?: string;
  thumb?: string;
  /** Nothing chosen yet. */
  idle?: boolean;
  valueText?: string;
  disabled?: boolean;
}

export function Slider({ label, value, onChange, min, max, step = 1, track, thumb = 'var(--color-brand-600)', idle, valueText, disabled }: SliderProps) {
  const at = ((value - min) / (max - min || 1)) * 100;
  const fill = idle ? 'linear-gradient(var(--color-line),var(--color-line))' : `linear-gradient(90deg,var(--color-brand-500),var(--color-brand-600) ${at}%,var(--color-line) ${at}%)`;
  return (
    <input
      type="range"
      aria-label={label}
      aria-valuetext={valueText}
      min={min}
      max={max}
      step={step}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(Number(e.target.value))}
      style={{ '--track': track ?? fill, '--track-h': track ? '0.625rem' : '0.375rem', '--thumb': idle ? '#c9c8d6' : thumb } as CSSProperties}
      className={SLIDER}
    />
  );
}

interface NumberBoxProps {
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  nullable?: boolean;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
}

/** Small number field. Values outside the limits are moved to the nearest allowed one when the field is left; arrow keys count. */
export function NumberBox({ label, value, onChange, min, max, step = 1, unit, nullable, placeholder, disabled, className }: NumberBoxProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const settle = (number: number) => {
    const snapped = Math.min(max, Math.max(min, Math.round(number / step) * step));
    return Math.round(snapped * 100) / 100;
  };
  const read = (text: string) => (/\d/.test(text) ? Number(text.replace(',', '.')) : null);

  return (
    <span className={cn('relative inline-flex', className)}>
      <input
        {...useFieldProps({})}
        type="text"
        inputMode={min < 0 ? 'text' : 'decimal'}
        autoComplete="off"
        aria-label={unit ? `${label}, ${unit}` : label}
        value={draft ?? (value === null ? '' : String(value))}
        placeholder={placeholder}
        disabled={disabled}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => {
          const text = e.target.value.replace(/[^\d.,-]/g, '');
          setDraft(text);
          const number = read(text);
          if (number !== null && number === settle(number)) onChange(number);
        }}
        onBlur={() => {
          if (draft === null) return;
          const number = read(draft);
          setDraft(null);
          if (number !== null && !Number.isNaN(number)) onChange(settle(number));
          else if (nullable) onChange(null);
        }}
        onKeyDown={(e) => {
          const by = { ArrowUp: step, ArrowDown: -step }[e.key];
          if (!by) return;
          e.preventDefault();
          setDraft(null);
          onChange(settle((value ?? min) + by * (e.shiftKey ? 10 : 1)));
        }}
        className={cn(BOX, 'h-8 w-full pl-2 text-right tabular-nums', unit ? (unit.length > 2 ? 'pr-11' : 'pr-7') : 'pr-2')}
      />
      {unit && <span aria-hidden className="pointer-events-none absolute inset-y-0 right-2 flex items-center text-xs text-ink-500">{unit}</span>}
    </span>
  );
}
