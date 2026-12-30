'use client';

import { CopyCheck, Monitor, Smartphone, Tablet, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { IconButton } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { cn } from '@/lib/cn';
import type { FieldSchema } from '@/types/design';
import { useControls } from './context';
import { NumberBox, Segmented, SelectBox, Slider } from './parts';
import { joinPath } from './schema';

export type Device = 'desktop' | 'tablet' | 'phone';
export const DEVICES: readonly { key: Device; name: string; plural: string; Icon: LucideIcon }[] = [
  { key: 'desktop', name: 'Computer', plural: 'Computers', Icon: Monitor },
  { key: 'tablet', name: 'Tablet', plural: 'Tablets', Icon: Tablet },
  { key: 'phone', name: 'Phone', plural: 'Phones', Icon: Smartphone },
];

// ── Which devices ───────────────────────────────────────────
const NONE = 'none';
const isSet = (value: string | number) => value === 'all' || value === NONE || String(value).split('_').every((part) => DEVICES.some(({ key }) => key === part));
/** "Show on: computers, tablets, phones" as a choice of combinations. */
export const isDeviceChoice = (options: { value: string | number }[]) => options.length > 2 && options.every(({ value }) => isSet(value)) && options.some(({ value }) => value === 'tablet_phone');

const devicesOf = (value: string): Device[] => DEVICES.map(({ key }) => key).filter((key) => value === 'all' || value.split('_').includes(key));
const setOf = (devices: Device[]) => (devices.length === DEVICES.length ? 'all' : devices.length ? devices.join('_') : NONE);

interface DeviceChoiceProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** Combinations that are possible; all of them without it. */
  options?: { value: string | number }[];
  disabled?: boolean;
  /** Only the pictures, for rows of a list. */
  compact?: boolean;
}

/** One button for each device: pressed means visible there. The last one stays pressed where "nowhere" is not possible. */
export function DeviceChoice({ label, value, onChange, options, disabled, compact }: DeviceChoiceProps) {
  const allowed = options?.map((option) => String(option.value));
  const on = devicesOf(value);
  const shown = DEVICES.filter(({ key }) => !allowed || allowed.some((set) => devicesOf(set).includes(key)));
  return (
    <div role="group" aria-label={label} className={cn('flex', compact ? 'gap-0.5' : 'gap-1.5')}>
      {shown.map(({ key, name, plural, Icon }) => {
        const isOn = on.includes(key);
        const next = setOf(DEVICES.map((device) => device.key).filter((device) => (device === key ? !isOn : on.includes(device))));
        const isPossible = allowed ? allowed.includes(next) : next !== NONE;
        const hint = isPossible ? `${isOn ? 'Visible' : 'Hidden'} on ${plural.toLowerCase()}` : 'It has to stay visible somewhere';
        return (
          <button
            key={key}
            type="button"
            aria-pressed={isOn}
            aria-label={plural}
            title={hint}
            disabled={disabled || !isPossible}
            onClick={() => onChange(next)}
            className={cn(
              'flex items-center justify-center font-semibold transition-colors disabled:cursor-not-allowed',
              compact ? 'size-7 rounded-md' : 'h-10 flex-1 gap-1.5 rounded-lg border text-[13px]',
              isOn ? (compact ? 'text-brand-700' : 'border-brand-300 bg-brand-50 text-brand-700') : cn('text-ink-500/60', compact ? 'enabled:hover:text-ink-900' : 'border-dashed border-line enabled:hover:border-brand-300 enabled:hover:text-ink-900'),
            )}
          >
            <span className={cn('relative', !isOn && 'after:absolute after:top-1/2 after:-left-0.5 after:h-0.5 after:w-[calc(100%+4px)] after:-rotate-45 after:rounded after:bg-current')}>
              <Icon size={compact ? 16 : 17} aria-hidden />
            </span>
            {!compact && name}
          </button>
        );
      })}
    </div>
  );
}

// ── One value for each device ───────────────────────────────
interface PerDeviceProps {
  field: FieldSchema;
  value: Record<Device, unknown>;
  path: string;
  onChange: (path: string, next: unknown) => void;
}

/** Computer, tablet and phone below each other, or side by side where there is room. The preview changes to the device that is worked on. */
export function PerDeviceField({ field, value, path, onChange }: PerDeviceProps) {
  const { disabled, showDevice } = useControls();
  const isMixed = DEVICES.some(({ key }) => value[key] !== value.desktop);
  const set = (device: Device, next: unknown) => {
    showDevice?.(device);
    onChange(joinPath(path, device), next);
  };
  return (
    <Field
      label={field.label}
      hint={field.help}
      aside={isMixed && !disabled && isShared(field) && <IconButton size="sm" label={`${field.label}: use the value of computers everywhere`} icon={<CopyCheck size={15} />} onClick={() => onChange(path, { desktop: value.desktop, tablet: value.desktop, phone: value.desktop })} />}
    >
      <div className="@container">
        <div className="grid gap-px overflow-hidden rounded-xl border border-line bg-line @xl:grid-cols-3">
          {DEVICES.map(({ key, name, Icon }) => {
            const inside = field.fields?.find((other) => other.key === key);
            if (!inside) return null;
            return (
              <div key={key} data-path={joinPath(path, key)} className="flex min-w-0 items-center gap-2.5 bg-surface px-3 py-2 @xl:grid @xl:grid-cols-1 @xl:gap-1.5 @xl:py-3">
                <span title={name} className="flex shrink-0 items-center gap-2 text-[13px] font-semibold text-ink-900">
                  <Icon size={18} aria-hidden className="text-brand-600" />
                  <span className="sr-only @xl:not-sr-only">{name}</span>
                </span>
                <OneDevice field={inside} label={`${field.label}, ${name.toLowerCase()}`} value={value[key]} onChange={(next) => set(key, next)} disabled={disabled} />
              </div>
            );
          })}
        </div>
      </div>
    </Field>
  );
}

/** The limits of all three are the same, so one value fits everywhere. */
const isShared = ({ fields = [] }: FieldSchema) => new Set(fields.map(({ min, max }) => `${min} ${max}`)).size === 1;

function OneDevice({ field, label, value, onChange, disabled }: { field: FieldSchema; label: string; value: unknown; onChange: (next: unknown) => void; disabled: boolean }) {
  const { type, min = 0, max = 100, step, unit, options = [] } = field;
  if (type === 'select') {
    const isShort = options.length < 4 && options.every((option) => option.label.length <= 12);
    return isShort ? (
      <Segmented label={label} options={options} value={value as string} onChange={onChange} disabled={disabled} className="min-w-0 flex-1" />
    ) : (
      <span className="block min-w-0 flex-1">
        <SelectBox aria-label={label} value={String(value)} disabled={disabled} onChange={(e) => onChange(options.find((option) => String(option.value) === e.target.value)?.value)}>
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </SelectBox>
      </span>
    );
  }
  const number = value as number;
  return (
    <span className="flex min-w-0 flex-1 items-center gap-2.5">
      <Slider label={label} min={min} max={max} step={step} value={number} valueText={`${number} ${unit ?? ''}`} onChange={onChange} disabled={disabled} />
      <NumberBox label={label} min={min} max={max} step={step} unit={unit} value={number} onChange={(next) => next !== null && onChange(next)} disabled={disabled} className="w-18 shrink-0" />
    </span>
  );
}

// ── Days of the week ────────────────────────────────────────
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export function DaysField({ label, value, onChange, disabled }: { label: string; value: number[]; onChange: (days: number[]) => void; disabled: boolean }): ReactNode {
  return (
    <div role="group" aria-label={label} className="flex gap-1">
      {DAYS.map((day, i) => {
        const isOn = value.includes(i + 1);
        return (
          <button
            key={day}
            type="button"
            aria-pressed={isOn}
            aria-label={day}
            title={day}
            disabled={disabled}
            onClick={() => onChange(isOn ? value.filter((other) => other !== i + 1) : [...value, i + 1].sort((a, b) => a - b))}
            className={cn('h-9 min-w-0 flex-1 rounded-lg text-[13px] font-semibold transition-colors disabled:cursor-not-allowed', isOn ? 'bg-brand-600 text-on-brand' : 'bg-brand-50 text-ink-600 enabled:hover:bg-brand-100')}
          >
            {day.slice(0, 2)}
          </button>
        );
      })}
    </div>
  );
}
