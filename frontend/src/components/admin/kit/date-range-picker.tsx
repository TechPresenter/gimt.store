'use client';

import { CalendarDays, Check, ChevronDown } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Popover } from '@/components/ui/popover';
import { pagePill } from '@/components/ui/tabs';
import { addDays, PRESETS, presetOf, rangeText, today, type DateRange, type PresetKey } from '@/lib/admin/dates';
import { cn } from '@/lib/cn';

interface DateRangePickerProps {
  /** null = no limit; only offered when `anyTime` is set. */
  value: DateRange | null;
  /** With the preset that was picked: on the 7th, "This month" and "Last 7 days" are the same days. */
  onChange: (value: DateRange | null, preset?: PresetKey) => void;
  /** The preset, when the parent remembers it. */
  preset?: PresetKey;
  /** Label of an extra "no limit" choice, e.g. "Any time". */
  anyTime?: string;
  /** Most days that own dates may have. */
  longest?: number;
  /** Two lines as on the dashboard, or one line for filter bars. */
  look?: 'large' | 'compact';
  /** Side on which the panel is in line with the button; the end by default. */
  placement?: 'bottom-start' | 'bottom-end';
  className?: string;
}

/** Presets plus a custom range. Dates are whole days in Indian time. */
export function DateRangePicker({ value, onChange, preset: chosen, anyTime, longest, look = 'large', placement = 'bottom-end', className }: DateRangePickerProps) {
  const preset = value && (PRESETS.find(({ key }) => key === chosen) ?? presetOf(value));
  const label = value ? (preset?.label ?? 'Own dates') : (anyTime ?? 'Choose dates');
  const compact = look === 'compact';
  return (
    <Popover
      label="Date range"
      placement={placement}
      panelClass="w-[19rem]"
      triggerClass={cn('flex items-center gap-3 border border-edge bg-surface text-left text-ink-900 transition-colors hover:border-brand-300', compact ? 'h-11 rounded-[10px] px-3.5 text-sm' : 'h-12.5 rounded-xl px-3.5 shadow-card', className)}
      trigger={
        <>
          <CalendarDays size={compact ? 17 : 20} aria-hidden className={cn('shrink-0', compact ? 'text-ink-500' : 'text-accent')} />
          <span className="min-w-0 flex-1">
            <span className={cn('block truncate', compact ? '' : 'text-[14px] leading-tight font-semibold')}>{compact && value && !preset ? rangeText(value) : label}</span>
            {!compact && value && <span className="mt-0.5 block truncate text-[12.5px] leading-tight text-ink-600">{rangeText(value)}</span>}
          </span>
          <ChevronDown size={16} aria-hidden className="shrink-0 text-ink-500" />
        </>
      }
    >
      {(close) => (
        <RangePanel
          value={value}
          anyTime={anyTime}
          longest={longest}
          activeKey={preset?.key}
          onPick={(range, key) => {
            onChange(range, key);
            close();
          }}
        />
      )}
    </Popover>
  );
}

const USUAL: PresetKey[] = ['today', 'yesterday', '7d', '30d', 'month', 'last-month'];
const PILLS = PRESETS.filter(({ key }) => USUAL.includes(key));
const OTHERS = PRESETS.filter(({ key }) => !USUAL.includes(key));

interface DatePillsProps {
  value: DateRange;
  onChange: (value: DateRange, preset?: PresetKey) => void;
  /** The preset, when the parent remembers it. */
  preset?: PresetKey;
  className?: string;
}

/** The usual periods in a row, for pages where the period changes everything. The last one holds all others and own dates. */
export function DatePills({ value, onChange, preset, className }: DatePillsProps) {
  const active = presetOf(value, preset);
  const at = PILLS.findIndex(({ key }) => key === active?.key);
  const listed = at >= 0;
  const row = useRef<HTMLDivElement>(null);
  // On phones the row is wider than the screen.
  useEffect(() => {
    const pill = row.current?.children[listed ? at : PILLS.length] as HTMLElement | undefined;
    if (row.current && pill) row.current.scrollLeft = pill.offsetLeft - (row.current.clientWidth - pill.offsetWidth) / 2;
  }, [at, listed, value.from, value.to]);
  return (
    <div ref={row} role="group" aria-label="Period" className={cn('scrollbar-none relative flex items-center gap-2 overflow-x-auto max-sm:-mx-4 max-sm:px-4 sm:flex-wrap', className)}>
      {PILLS.map(({ key, label, range }, i) => (
        <button key={key} type="button" aria-pressed={i === at} onClick={() => onChange(range(), key)} className={pagePill(i === at)}>
          {label}
        </button>
      ))}
      <Popover
        label="Other dates"
        placement="bottom-start"
        panelClass="w-[19rem]"
        triggerClass={cn(pagePill(!listed), 'gap-2')}
        trigger={
          <>
            <CalendarDays size={15} aria-hidden /> {listed ? 'Own dates' : (active?.label ?? rangeText(value))}
          </>
        }
      >
        {(close) => (
          <RangePanel
            value={value}
            presets={OTHERS}
            activeKey={active?.key}
            onPick={(range, key) => {
              if (range) onChange(range, key);
              close();
            }}
          />
        )}
      </Popover>
    </div>
  );
}

interface RangePanelProps {
  value: DateRange | null;
  presets?: readonly (typeof PRESETS)[number][];
  anyTime?: string;
  longest?: number;
  activeKey?: string;
  onPick: (range: DateRange | null, preset?: PresetKey) => void;
}

function RangePanel({ value, presets = PRESETS, anyTime, longest, activeKey, onPick }: RangePanelProps) {
  const [from, setFrom] = useState(value?.from ?? '');
  const [to, setTo] = useState(value?.to ?? '');
  const isComplete = !!from && !!to;
  const problem = isComplete && (from > to ? 'The first date must be before the last one.' : longest && addDays(from, longest) <= to ? `At most ${longest} days.` : '');
  const choice = (key: string, label: string, active: boolean, range: DateRange | null, preset?: PresetKey) => (
    <button key={key} type="button" aria-pressed={active} onClick={() => onPick(range, preset)} className={cn('flex min-h-9 items-center justify-between gap-2 rounded-lg px-3 text-left text-sm font-medium', active ? 'bg-brand-50 text-brand-700' : 'text-ink-900 hover:bg-soft hover:text-brand-700')}>
      {label}
      {active && <Check size={15} aria-hidden className="shrink-0" />}
    </button>
  );
  return (
    <>
      <div className="grid grid-cols-1 p-2">
        {anyTime && choice('any', anyTime, !value, null)}
        {presets.map((p) => choice(p.key, p.label, p.key === activeKey, p.range(), p.key))}
      </div>
      <form
        className="border-t border-line p-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (isComplete && !problem) onPick({ from, to });
        }}
      >
        <div className="grid grid-cols-2 gap-2.5">
          <Field label="From">
            <Input type="date" value={from} max={today()} onChange={(e) => setFrom(e.target.value)} className="px-2.5!" />
          </Field>
          <Field label="To">
            <Input type="date" value={to} max={today()} onChange={(e) => setTo(e.target.value)} className="px-2.5!" />
          </Field>
        </div>
        {problem && (
          <p role="alert" className="mt-2 text-[13px] font-medium text-rose">
            {problem}
          </p>
        )}
        <Button type="submit" size="sm" full disabled={!isComplete || !!problem} className="mt-3">
          Apply
        </Button>
      </form>
    </>
  );
}
