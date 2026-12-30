'use client';

import { CalendarClock, Maximize2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { RichTextEditor } from '@/components/admin/kit/rich-text-editor';
import { MediaImage } from '@/components/ui/media-image';
import { Button, IconButton } from '@/components/ui/button';
import { Switch } from '@/components/ui/choice';
import { Field } from '@/components/ui/field';
import { Modal } from '@/components/ui/overlay';
import { fetchAll } from '@/lib/admin/csv';
import { addDays, today } from '@/lib/admin/dates';
import { useAdmin } from '@/lib/admin/session';
import { cn } from '@/lib/cn';
import { indianTime } from '@/lib/design/paint';
import type { AdminCoupon } from '@/types/admin';
import type { Entrance, FieldSchema, LinkButton, LocalTime } from '@/types/design';
import { useControls } from './context';
import { LinkPicker } from './link-picker';
import { isLook, isTint, LOOKS, TINTS } from './looks';
import { BOX, Flyout, InlineField, NumberBox, Segmented, SelectBox, Slider } from './parts';
import { SearchList } from './search-list';
import { TextField } from './text-field';

type Option = NonNullable<FieldSchema['options']>[number];

interface Common {
  label: string;
  help?: string;
  error?: string;
  required?: boolean;
}

// ── Switch and slider ───────────────────────────────────────
export function ToggleField({ label, help, error, value, onChange }: Common & { value: boolean; onChange: (value: boolean) => void }) {
  const { disabled } = useControls();
  return (
    <InlineField label={label} help={help} error={error}>
      <Switch hideLabel label={label} checked={value} onChange={onChange} disabled={disabled} className="gap-0!" />
    </InlineField>
  );
}

interface RangeFieldProps extends Common {
  value: number | null;
  onChange: (value: number | null) => void;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  nullable?: boolean;
}

export function RangeField({ label, help, error, value, onChange, nullable, ...limits }: RangeFieldProps) {
  const { disabled } = useControls();
  const { min, max, step, unit } = limits;
  return (
    <div className="min-w-0">
      <InlineField label={label}>
        {nullable && value !== null && !disabled && <IconButton size="sm" label={`${label}: as designed again`} icon={<X size={15} />} onClick={() => onChange(null)} />}
        <NumberBox {...limits} label={label} value={value} onChange={onChange} nullable={nullable} placeholder="Auto" disabled={disabled} className={unit && unit.length > 2 ? 'w-22' : 'w-18'} />
      </InlineField>
      <Slider label={label} min={min} max={max} step={step} value={value ?? min} idle={value === null} valueText={value === null ? 'As designed' : `${value} ${unit ?? ''}`} onChange={onChange} disabled={disabled} />
      {error && <p role="alert" className="text-[13px] font-medium text-rose">{error}</p>}
      {help && <p className="mt-0.5 text-[13px] text-ink-500">{help}</p>}
    </div>
  );
}

// ── Choices ─────────────────────────────────────────────────
interface SelectFieldProps extends Common {
  name: string;
  options: Option[];
  value: string | number | null;
  onChange: (value: string | number | null) => void;
  nullable?: boolean;
}
/** Longest label that fits next to 1, 2 or 3 others in the inspector. */
const SHORT = [0, 40, 21, 13, 9, 3, 3];
const AS_DESIGNED = '';

/** Side by side when the options are short, a list otherwise; colours, looks and animations are shown instead of named. */
export function SelectField({ name, options, value, onChange, nullable, ...field }: SelectFieldProps) {
  const { disabled } = useControls();
  const { label } = field;
  const all: Option[] = nullable ? [{ value: AS_DESIGNED, label: name === 'entrance' ? 'As in theme' : 'Design' }, ...options] : options;
  const choose = (next: string | number) => onChange(nullable && next === AS_DESIGNED ? null : next);
  const shared = { label, value: value ?? (nullable ? AS_DESIGNED : null), onChange: choose, disabled };

  const content = options.every((option) => isLook(option.value)) ? (
    <LookChoice {...shared} />
  ) : options.every((option) => isTint(option.value)) ? (
    <TintChoice {...shared} options={options} />
  ) : options.some((option) => option.value === 'slide-left') ? (
    <EntranceChoice {...shared} options={all} />
  ) : all.length < SHORT.length && all.every((option) => option.label.length <= (SHORT[all.length] ?? 0)) ? (
    <Segmented {...shared} options={all} />
  ) : (
    <Listed {...shared} options={all} />
  );
  return (
    <Field label={label} hint={field.help} error={field.error} required={field.required}>
      {content}
    </Field>
  );
}

interface ChoiceProps {
  label: string;
  value: string | number | null;
  onChange: (value: string | number) => void;
  disabled: boolean;
}

const Listed = ({ label, value, onChange, disabled, options }: ChoiceProps & { options: Option[] }) => (
  <SelectBox aria-label={label} value={String(value ?? '')} disabled={disabled} onChange={(e) => onChange(options.find((option) => String(option.value) === e.target.value)?.value ?? e.target.value)}>
    {options.map((option) => (
      <option key={option.value} value={option.value}>
        {option.label}
      </option>
    ))}
  </SelectBox>
);

const LookChoice = ({ label, value, onChange, disabled }: ChoiceProps) => (
  <div role="radiogroup" aria-label={label} className="grid grid-cols-3 gap-1.5">
    {Object.entries(LOOKS).map(([look, { name, css, image }]) => (
      <button key={look} type="button" role="radio" aria-checked={look === value} disabled={disabled} onClick={() => onChange(look)} style={{ background: css }} className={cn('relative h-15 overflow-hidden rounded-lg text-left outline-offset-2 transition', look === value ? 'ring-2 ring-brand-600 ring-offset-1' : 'enabled:hover:brightness-110')}>
        <MediaImage src={image} alt="" width={96} height={72} className="absolute right-0 bottom-0 h-13 w-auto object-contain" />
        <span className="absolute inset-0 bg-linear-to-t from-black/45 to-transparent" />
        <span className="absolute bottom-1 left-1.5 text-xs font-semibold text-white">{name}</span>
      </button>
    ))}
  </div>
);

const TintChoice = ({ label, value, onChange, disabled, options }: ChoiceProps & { options: Option[] }) => (
  <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
    {options.map((option) => {
      const [soft, strong] = isTint(option.value) ? TINTS[option.value] : ['', ''];
      const on = option.value === value;
      return (
        <button key={option.value} type="button" role="radio" aria-checked={on} aria-label={option.label} title={option.label} disabled={disabled} onClick={() => onChange(option.value)} style={{ backgroundColor: soft }} className={cn('flex size-9 items-center justify-center rounded-lg outline-offset-2', on ? 'ring-2 ring-brand-600 ring-offset-1' : 'inset-ring inset-ring-ink-900/10')}>
          <span className="size-4 rounded-full" style={{ backgroundColor: strong }} />
        </button>
      );
    })}
  </div>
);

const ENTRANCES: Partial<Record<Entrance, Keyframe>> = {
  fade: { opacity: 0 }, rise: { opacity: 0, transform: 'translateY(12px)' }, zoom: { opacity: 0, transform: 'scale(.4)' }, 'slide-left': { opacity: 0, transform: 'translateX(20px)' }, 'slide-right': { opacity: 0, transform: 'translateX(-20px)' },
};

/** Every animation plays in its button when somebody points at it or chooses it. */
function EntranceChoice({ label, value, onChange, disabled, options }: ChoiceProps & { options: Option[] }) {
  const root = useRef<HTMLDivElement>(null);
  const play = (option: Option) => {
    const from = ENTRANCES[option.value as Entrance];
    if (!from || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    root.current?.querySelector(`[data-sample="${option.value}"]`)?.animate([from, { opacity: 1, transform: 'none' }], { duration: 550, easing: 'cubic-bezier(.2,.7,.2,1)' });
  };
  const short = (text: string) => text.replace(' from the ', ' from ').replace('Slide in', 'Slide');
  return (
    <div ref={root} role="radiogroup" aria-label={label} className="grid grid-cols-3 gap-1.5">
      {options.map((option) => {
        const on = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={disabled}
            onPointerEnter={() => play(option)}
            onFocus={() => play(option)}
            onClick={() => {
              onChange(option.value);
              play(option);
            }}
            className={cn('flex min-w-0 flex-col items-center gap-1.5 overflow-hidden rounded-lg border px-1 pt-2.5 pb-1.5 transition-colors', on ? 'border-brand-600 bg-brand-50 ring-1 ring-brand-600' : 'border-line bg-surface enabled:hover:border-brand-400')}
          >
            <span data-sample={option.value} aria-hidden className={cn('h-4 w-8 rounded', option.value in ENTRANCES ? 'bg-brand-500' : 'border border-dashed border-brand-400')} />
            <span className="text-center text-xs leading-tight font-medium text-ink-900">{short(option.label)}</span>
          </button>
        );
      })}
    </div>
  );
}

// ── Date and time ───────────────────────────────────────────
const spoken = new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });

function away(time: LocalTime): string {
  const hours = Math.round((indianTime(time).getTime() - Date.now()) / 3_600_000);
  const amount = Math.abs(hours) < 48 ? `${Math.abs(hours)} ${Math.abs(hours) === 1 ? 'hour' : 'hours'}` : `${Math.round(Math.abs(hours) / 24)} days`;
  return hours === 0 ? 'now' : hours > 0 ? `in ${amount}` : `${amount} ago`;
}

interface DateFieldProps extends Common {
  value: LocalTime | null;
  onChange: (value: LocalTime | null) => void;
  nullable?: boolean;
  /** Something begins at this time, instead of ending. */
  isStart?: boolean;
}
const QUICK = {
  start: [['Tomorrow', 1], ['In 3 days', 3], ['In a week', 7], ['In a month', 30]],
  end: [['Tonight', 0], ['In 3 days', 3], ['In a week', 7], ['In a month', 30]],
} as const;

export function DateField({ value, onChange, nullable, isStart, ...field }: DateFieldProps) {
  const { disabled } = useControls();
  const time = value || null;
  // A start is the beginning of a day, an end its last minute.
  const quick = QUICK[isStart ? 'start' : 'end'].map(([name, days]) => [name, `${addDays(today(), days)}T${isStart ? '00:00' : '23:59'}`] as const);
  return (
    <Field label={field.label} hint={field.help} error={field.error} required={field.required}>
      <span className="flex items-center gap-1">
        <input type="datetime-local" aria-label={field.label} value={time ?? ''} disabled={disabled} onChange={(e) => (e.target.value || nullable) && onChange(e.target.value || null)} className={cn(BOX, 'h-9 min-w-0 flex-1 px-2.5')} />
        {nullable && time && !disabled && <IconButton size="sm" label={`${field.label}: remove date`} icon={<X size={15} />} onClick={() => onChange(null)} />}
      </span>
      {time && !Number.isNaN(indianTime(time).getTime()) && (
        <p className="mt-1.5 flex items-start gap-1.5 text-xs text-ink-600">
          <CalendarClock size={14} aria-hidden className="mt-px shrink-0 text-brand-600" />
          {spoken.format(indianTime(time))}, Indian time ({away(time)})
        </p>
      )}
      {!disabled && !time && (
        <div className="mt-1.5 flex flex-wrap gap-1">
          {quick.map(([name, at]) => (
            <button key={name} type="button" onClick={() => onChange(at)} className="h-7 rounded-md bg-brand-50 px-2 text-xs font-medium text-brand-700 hover:bg-brand-100">
              {name}
            </button>
          ))}
        </div>
      )}
    </Field>
  );
}

// ── Button with a link ──────────────────────────────────────
interface ButtonFieldProps extends Common {
  value: LinkButton | null;
  onChange: (value: LinkButton | null) => void;
  nullable?: boolean;
  path: string;
  errors: Record<string, string>;
}

export function ButtonField({ label, help, error, value, onChange, nullable, path, errors }: ButtonFieldProps) {
  const { disabled } = useControls();
  // Switching a button off and on again brings its texts back.
  const last = useRef<LinkButton>({ label: 'Shop Now', url: '/shop' });
  function toggle(on: boolean) {
    if (value) last.current = value;
    onChange(on ? last.current : null);
  }
  return (
    <div className="min-w-0">
      <InlineField label={label} help={value ? undefined : help} error={value ? undefined : error}>
        {nullable && <Switch hideLabel label={label} checked={!!value} disabled={disabled} onChange={toggle} className="gap-0!" />}
      </InlineField>
      {value && (
        <div className="mt-1.5 grid grid-cols-1 gap-3 rounded-xl border border-line bg-soft/60 p-3">
          <div data-path={`${path}.label`}>
            <TextField label="Text" value={value.label} max={40} required translatable error={errors[`${path}.label`]} onChange={(text) => onChange({ ...value, label: text })} />
          </div>
          <div data-path={`${path}.url`}>
            <Field label="Leads to" required error={errors[`${path}.url`]}>
              <LinkPicker label={`${label}, link`} value={value.url || null} onChange={(url) => onChange({ ...value, url: url ?? '' })} />
            </Field>
          </div>
          {help && <p className="text-[13px] text-ink-500">{help}</p>}
        </div>
      )}
    </div>
  );
}

// ── Rich text ───────────────────────────────────────────────
export function HtmlField({ value, onChange, ...field }: Common & { value: string; onChange: (value: string) => void }) {
  const { disabled } = useControls();
  const [isLarge, setLarge] = useState(false);
  const editor = (minHeight: string) => <RichTextEditor value={value} onChange={(html) => onChange(html ?? '')} folder="pages" label={field.label} minHeight={minHeight} disabled={disabled} />;
  return (
    <>
      <Field
        label={field.label}
        hint={field.help}
        error={field.error}
        required={field.required}
        aside={
          <button type="button" onClick={() => setLarge(true)} className="flex h-6 items-center gap-1 self-center rounded-md px-1.5 text-xs font-semibold text-brand-700 hover:bg-brand-50">
            <Maximize2 size={13} aria-hidden /> Large window
          </button>
        }
      >
        {isLarge ? <p className="rounded-lg border border-dashed border-line px-3 py-6 text-center text-[13px] text-ink-500">You are writing in the large window.</p> : editor('12rem')}
      </Field>
      <Modal open={isLarge} onClose={() => setLarge(false)} title={field.label} size="xl" footer={<div className="flex justify-end"><Button onClick={() => setLarge(false)}>Done</Button></div>}>
        {editor('50vh')}
      </Modal>
    </>
  );
}

// ── Coupon ──────────────────────────────────────────────────
const stateOf = (coupon: AdminCoupon): string | null => {
  if (!coupon.is_active) return 'This coupon is switched off.';
  if (coupon.ends_at && Date.parse(coupon.ends_at) < Date.now()) return 'This coupon has expired.';
  return coupon.starts_at && Date.parse(coupon.starts_at) > Date.now() ? 'This coupon has not started yet.' : null;
};

export function CouponField({ value, onChange, ...field }: Common & { value: string | null; onChange: (value: string | null) => void }) {
  const { disabled } = useControls();
  const { can } = useAdmin();
  const mayList = can('offers');
  const [query, setQuery] = useState('');
  const [coupons, setCoupons] = useState<AdminCoupon[] | null>(null);
  const [isWanted, setWanted] = useState(false);
  const isNeeded = mayList && (isWanted || !!value);

  useEffect(() => {
    if (!isNeeded) return;
    let isCurrent = true;
    fetchAll<AdminCoupon>('/coupons', {})
      .then((list) => isCurrent && setCoupons(list))
      // Without the list the code can still be seen and removed.
      .catch(() => isCurrent && setCoupons(null));
    return () => {
      isCurrent = false;
    };
  }, [isNeeded]);

  const chosen = coupons?.find((coupon) => coupon.code === value);
  const problem = value && coupons ? (chosen ? stateOf(chosen) : 'No coupon has this code. Create it under Offers, Coupons.') : null;
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const found = (coupons ?? []).filter((coupon) => words.every((word) => `${coupon.code} ${coupon.title}`.toLowerCase().includes(word)));

  if (!mayList) return <TextField {...field} value={value ?? ''} max={40} onChange={(text) => onChange(text.toUpperCase() || null)} />;
  return (
    <Field label={field.label} hint={field.help} error={field.error} required={field.required}>
      <span className="flex items-center gap-1" onPointerEnter={() => setWanted(true)} onFocus={() => setWanted(true)}>
        <Flyout
          label={field.label}
          current={value ?? 'none'}
          disabled={disabled}
          panelClass="w-80"
          triggerClass={cn(BOX, 'flex min-h-9 min-w-0 flex-1 items-center gap-2 px-2.5 py-1 text-left')}
          trigger={value ? <span className="min-w-0"><span className="block font-semibold tracking-wide">{value}</span>{chosen && <span className="block truncate text-xs text-ink-500">{chosen.title}</span>}</span> : <span className="text-ink-500">No coupon</span>}
        >
          {(close) => (
            <SearchList
              label={field.label}
              query={query}
              onQuery={setQuery}
              placeholder="Search your coupons"
              empty={coupons ? 'No coupon found. Create coupons under Offers, Coupons.' : 'Loading…'}
              entries={found.map((coupon) => ({
                key: coupon.code,
                chosen: coupon.code === value,
                content: (
                  <span className={cn('block', stateOf(coupon) && 'opacity-60')}>
                    <span className="font-semibold tracking-wide">{coupon.code}</span>
                    <span className="block text-xs text-ink-500">{stateOf(coupon) ?? coupon.title}</span>
                  </span>
                ),
              }))}
              onPick={(code) => {
                onChange(code);
                close();
              }}
            />
          )}
        </Flyout>
        {value && !disabled && <IconButton size="sm" label={`${field.label}: remove`} icon={<X size={15} />} onClick={() => onChange(null)} />}
      </span>
      {problem && <p className="mt-1 text-xs text-amber-ink">{problem}</p>}
    </Field>
  );
}
