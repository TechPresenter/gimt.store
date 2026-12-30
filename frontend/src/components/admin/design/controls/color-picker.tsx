'use client';

import { ChevronDown, CircleCheck, Pipette, RotateCcw, TriangleAlert, X } from 'lucide-react';
import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { IconButton } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import { lighter } from '@/lib/design/color';
import { readStored, writeStored } from '@/lib/storage';
import type { Hex } from '@/types/design';
import { hardToRead, READABLE, readableShade, readColor, toHex, toHsva, worstContrast, type Hsva } from './colors';
import { useControls } from './context';
import { BOX, CHECKER, Flyout, Slider } from './parts';

export interface ColorPickerProps {
  value: Hex | null;
  onChange(value: Hex | null): void;
  /** Accessible name. */
  label: string;
  /** May be empty; `emptyLabel` says what applies then. */
  nullable?: boolean;
  emptyLabel?: string;
  /** Leaves out the button that empties it; the panel has one too. */
  compact?: boolean;
  /** As wide as its place, for lists of colours below each other. */
  full?: boolean;
  /** Offers transparency. */
  alpha?: boolean;
  /** Colours it is read on (or that are read on it), for the contrast hint. */
  against?: Hex[];
  disabled?: boolean;
}

const RECENT = 'gimt_admin_colors';
const HUES = 'linear-gradient(90deg,#f00,#ff0 17%,#0f0 33%,#0ff 50%,#00f 67%,#f0f 83%,#f00)';
const same = (a: Hex | null, b: Hex | null) => a?.toLowerCase() === b?.toLowerCase();
/** The sign on the button is for clear problems; the panel tells the exact verdict. */

/** A colour as swatch and number; the panel has a colour field, the theme's colours, recent ones and a hint about readability. */
export function ColorPicker({ value, onChange, label, nullable, emptyLabel = 'As designed', compact, full, alpha, against = [], disabled }: ColorPickerProps) {
  const controls = useControls();
  const off = disabled ?? controls.disabled;
  const warn = hardToRead(value, against);
  return (
    <span className={cn('inline-flex min-w-0 items-center gap-0.5', full && 'w-full')}>
      {nullable && value && !off && !compact && <IconButton size="sm" label={`${label}: ${emptyLabel.toLowerCase()} again`} icon={<X size={15} />} onClick={() => onChange(null)} />}
      <Flyout
        label={label}
        current={value ? value.toUpperCase() : emptyLabel}
        disabled={off}
        panelClass="w-[17.5rem]"
        triggerClass={cn(BOX, 'flex h-9 min-w-0 items-center gap-2 pr-2 pl-1.5', full && 'w-full')}
        trigger={
          <>
            <Swatch color={value} className="size-6" />
            <span data-hex className={cn('text-left text-[13px]', compact || full ? 'min-w-0 truncate' : 'min-w-16', full && 'flex-1', value ? 'font-medium tabular-nums' : 'text-ink-500')}>{value ? value.toUpperCase() : emptyLabel}</span>
            {warn ? <TriangleAlert size={15} aria-label="Hard to read" className="text-amber-ink" /> : <ChevronDown size={15} aria-hidden className="text-ink-500" />}
          </>
        }
      >
        {(close) => (
          <>
            <Panel value={value} onChange={onChange} label={label} alpha={alpha} against={against} palette={controls.palette} />
            {nullable && value && (
              <button
                type="button"
                onClick={() => {
                  onChange(null);
                  close();
                }}
                className="mt-3 flex items-center gap-1.5 text-[13px] font-semibold text-brand-700 hover:underline"
              >
                <RotateCcw size={14} aria-hidden /> {emptyLabel}
              </button>
            )}
          </>
        )}
      </Flyout>
    </span>
  );
}

/** Coloured square; empty colours show a line across. */
const Swatch = ({ color, className }: { color: Hex | null; className?: string }) => (
  <span aria-hidden className={cn('relative block shrink-0 overflow-hidden rounded-md inset-ring inset-ring-ink-900/15', color && color.length > 7 && CHECKER, className)}>
    <span className={cn('absolute inset-0 rounded-md inset-ring inset-ring-ink-900/15', !color && 'bg-[linear-gradient(to_top_right,#fff_46%,#e11d48_46%_54%,#fff_54%)]')} style={color ? { backgroundColor: color } : undefined} />
  </span>
);

interface PanelProps extends Pick<ColorPickerProps, 'value' | 'label' | 'alpha'> {
  onChange: (value: Hex) => void;
  against: Hex[];
  palette: Hex[];
}

interface EyeDropper {
  open: () => Promise<{ sRGBHex: string }>;
}
const eyeDropper = () => (window as { EyeDropper?: new () => EyeDropper }).EyeDropper;

function Panel({ value, onChange, label, alpha, against, palette }: PanelProps) {
  const start = value ?? palette[0] ?? '#6d28d9';
  // Grey and black have no hue of their own, so the sliders keep their positions apart from the colour.
  const [hsva, setHsva] = useState(() => toHsva(start));
  if (value && !same(toHex(hsva), value)) setHsva(toHsva(value));
  const [text, setText] = useState<string | null>(null);
  const [recent] = useState(() => readStored<Hex[]>(RECENT, []).filter((hex) => readColor(hex)));

  function set(change: Partial<Hsva>) {
    const next = { ...hsva, ...change };
    setHsva(next);
    choose(toHex(next));
  }
  function choose(hex: Hex) {
    const next = alpha ? hex : hex.slice(0, 7);
    onChange(next);
    if (!palette.some((color) => same(color, next))) writeStored(RECENT, [next, ...recent.filter((hex) => !same(hex, next))].slice(0, 8));
  }

  const tints = [0.42, 0.3, 0.18, 0.08, -0.08, -0.16, -0.24].map((by) => lighter(palette[0] ?? start, by));
  const EyeDropper = eyeDropper();
  const opaque = toHex({ ...hsva, a: 1 });

  return (
    <div className="grid grid-cols-1 gap-3">
      <Field hsva={hsva} onChange={set} label={label} />
      <div className="grid grid-cols-1 gap-1">
        <Slider label="Hue" min={0} max={359} value={Math.round(hsva.h)} track={HUES} thumb={toHex({ h: hsva.h, s: 1, v: 1, a: 1 })} onChange={(h) => set({ h, ...(hsva.s < 0.02 && { s: 0.7 }), ...(hsva.v < 0.05 && { v: 0.7 }) })} />
        {alpha && <Slider label="Strength" min={0} max={100} value={Math.round(hsva.a * 100)} valueText={`${Math.round(hsva.a * 100)} %`} track={`linear-gradient(90deg,transparent,${opaque}),repeating-conic-gradient(#d9d9e3 0 25%,#fff 0 50%) 0 0/10px 10px`} thumb={opaque} onChange={(a) => set({ a: a / 100 })} />}
      </div>
      <div className="flex items-center gap-2">
        <Swatch color={value} className="size-9" />
        <input
          type="text"
          aria-label={`${label}, colour code`}
          spellCheck={false}
          autoComplete="off"
          maxLength={24}
          value={text ?? (value ?? '').toUpperCase()}
          placeholder="#6D28D9"
          onChange={(e) => {
            setText(e.target.value);
            const hex = readColor(e.target.value);
            if (hex) choose(hex);
          }}
          onBlur={() => setText(null)}
          aria-invalid={(text !== null && !readColor(text)) || undefined}
          className={cn(BOX, 'h-9 min-w-0 flex-1 px-2.5 tabular-nums')}
        />
        {EyeDropper && (
          <IconButton
            variant="outline"
            label="Pick a colour from the screen"
            icon={<Pipette size={17} />}
            className="size-9! rounded-lg!"
            onClick={() => void new EyeDropper().open().then(({ sRGBHex }) => choose(sRGBHex.toLowerCase())).catch(() => undefined)}
          />
        )}
      </div>
      <Swatches title="Your theme" colors={palette} value={value} onPick={choose} />
      <Swatches title="Shades of the main colour" colors={tints} value={value} onPick={choose} />
      {recent.length > 0 && <Swatches title="Used before" colors={recent} value={value} onPick={choose} />}
      {value && against.length > 0 && <Readability value={value} against={against} onFix={choose} />}
    </div>
  );
}

/** Square field: strength of the colour from left to right, brightness from bottom to top. */
function Field({ hsva, onChange, label }: { hsva: Hsva; onChange: (change: Partial<Hsva>) => void; label: string }) {
  const area = useRef<HTMLDivElement>(null);
  function point(e: PointerEvent) {
    const rect = area.current?.getBoundingClientRect();
    if (!rect) return;
    const share = (value: number) => Math.min(1, Math.max(0, value));
    onChange({ s: share((e.clientX - rect.left) / rect.width), v: 1 - share((e.clientY - rect.top) / rect.height) });
  }
  function onKeyDown(e: KeyboardEvent) {
    const by = e.shiftKey ? 0.1 : 0.02;
    const [s, v] = { ArrowRight: [by, 0], ArrowLeft: [-by, 0], ArrowUp: [0, by], ArrowDown: [0, -by] }[e.key] ?? [];
    if (s === undefined || v === undefined) return;
    e.preventDefault();
    onChange({ s: Math.min(1, Math.max(0, hsva.s + s)), v: Math.min(1, Math.max(0, hsva.v + v)) });
  }
  return (
    <div
      ref={area}
      role="slider"
      tabIndex={0}
      aria-label={`${label}, colour field. Arrow keys change strength and brightness`}
      aria-valuenow={Math.round(hsva.s * 100)}
      aria-valuetext={`Strength ${Math.round(hsva.s * 100)} %, brightness ${Math.round(hsva.v * 100)} %`}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        point(e);
      }}
      onPointerMove={(e) => e.buttons > 0 && point(e)}
      onKeyDown={onKeyDown}
      style={{ background: `linear-gradient(to top,#000,transparent),linear-gradient(to right,#fff,transparent),${toHex({ h: hsva.h, s: 1, v: 1, a: 1 })}` }}
      className="relative h-36 cursor-crosshair touch-none rounded-lg outline-offset-2"
    >
      <span aria-hidden className="pointer-events-none absolute size-4 -translate-x-1/2 translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgb(16_17_46/.4)]" style={{ left: `${hsva.s * 100}%`, bottom: `${hsva.v * 100}%`, backgroundColor: toHex({ ...hsva, a: 1 }) }} />
    </div>
  );
}

function Swatches({ title, colors, value, onPick }: { title: string; colors: Hex[]; value: Hex | null; onPick: (hex: Hex) => void }) {
  return (
    <div role="group" aria-label={title}>
      <p className="mb-1.5 text-xs font-semibold text-ink-500">{title}</p>
      <div className="flex flex-wrap gap-1.5">
        {[...new Set(colors.map((color) => color.toLowerCase()))].map((color) => (
          <button key={color} type="button" title={color.toUpperCase()} aria-label={color.toUpperCase()} aria-pressed={same(color, value)} onClick={() => onPick(color)} className={cn('rounded-md outline-offset-2 transition-transform hover:scale-110', same(color, value) && 'ring-2 ring-brand-600 ring-offset-1')}>
            <Swatch color={color} className="size-6" />
          </button>
        ))}
      </div>
    </div>
  );
}

function Readability({ value, against, onFix }: { value: Hex; against: Hex[]; onFix: (hex: Hex) => void }) {
  const ratio = worstContrast(value, against);
  const good = ratio >= READABLE;
  const better = good ? null : readableShade(value, against);
  return (
    <div role="status" className={cn('flex items-start gap-2 rounded-lg px-2.5 py-2 text-[13px]', good ? 'bg-mint-soft/60 text-mint-ink' : 'bg-amber-soft text-amber-ink')}>
      {good ? <CircleCheck size={16} aria-hidden className="mt-0.5 shrink-0" /> : <TriangleAlert size={16} aria-hidden className="mt-0.5 shrink-0" />}
      <span className="min-w-0 flex-1">
        {good ? 'Easy to read here.' : ratio < 3 ? 'Very hard to read here.' : 'A little hard to read here.'}
        {better && (
          <button type="button" onClick={() => onFix(better)} className="mt-1 flex items-center gap-1.5 font-semibold underline underline-offset-2">
            <Swatch color={better} className="size-4" /> Use a readable shade
          </button>
        )}
      </span>
    </div>
  );
}
