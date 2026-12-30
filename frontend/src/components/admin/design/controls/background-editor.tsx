'use client';

import { ArrowLeftRight } from 'lucide-react';
import { useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { IconButton } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import { lighter } from '@/lib/design/color';
import { mediaUrl } from '@/lib/media';
import type { Background, Hex } from '@/types/design';
import { ColorPicker } from './color-picker';
import { useControls } from './context';
import { ImageField } from './image-field';
import { CHECKER, InlineField, NumberBox, Segmented, Slider } from './parts';

export interface BackgroundEditorProps {
  value: Background | null;
  onChange(value: Background | null): void;
  label: string;
  /** null is allowed and means: as designed. */
  nullable?: boolean;
  disabled?: boolean;
}

const NONE: Background = { type: 'none', color: null, from: null, to: null, angle: 135, image: null, overlay: null, overlay_opacity: 0 };
const FOLLOWS = 'Follows theme';

const GRADIENTS: [name: string, from: Hex, to: Hex, angle: number][] = [
  ['Violet night', '#241a78', '#5b14d6', 100], ['Orchid', '#6a3fc9', '#c14fd6', 120], ['Sunrise', '#f97316', '#facc15', 100], ['Coral', '#e11d48', '#fb7185', 120],
  ['Ocean', '#1e3a8a', '#3b82f6', 110], ['Lagoon', '#0f766e', '#38bdf8', 120], ['Forest', '#14532d', '#22a35a', 120], ['Slate', '#1f2937', '#4b5563', 120],
  ['Lilac mist', '#f3eefe', '#fdf2f8', 135], ['Morning', '#fff7d6', '#ffe9a3', 135], ['Mint', '#ecfdf5', '#d1fae5', 135], ['Sky', '#eff6ff', '#dbeafe', 135],
];

const OPTIONS = [
  { value: 'none', label: 'None' },
  { value: 'color', label: 'Colour' },
  { value: 'gradient', label: 'Gradient' },
  { value: 'image', label: 'Picture' },
] as const;

/** Nothing, one colour, two colours running into each other, or a picture with a colour over it. */
export function BackgroundEditor({ value, onChange, label, nullable, disabled }: BackgroundEditorProps) {
  const controls = useControls();
  const off = disabled ?? controls.disabled;
  const brand = controls.palette[0] ?? '#6d28d9';
  const now = value ?? NONE;
  const set = (change: Partial<Background>) => onChange({ ...now, ...change });

  function choose(type: Background['type'] | 'design') {
    if (type === 'design') return onChange(null);
    // Without a designed colour behind it, an empty one would show nothing.
    if (value || type === 'none' || type === 'image') return set({ type });
    set(type === 'color' ? { type, color: brand } : { type, from: brand, to: lighter(brand, 0.14) });
  }

  return (
    <div className="grid grid-cols-1 gap-3">
      <Segmented<Background['type'] | 'design'>
        label={label}
        disabled={off}
        value={value?.type ?? 'design'}
        onChange={choose}
        options={nullable ? [{ value: 'design', label: 'Design' }, ...OPTIONS.filter((option) => option.value !== 'none' || value?.type === 'none')] : OPTIONS}
      />
      {now.type === 'color' && value && (
        <InlineField label="Colour">
          <ColorPicker label={`${label}, colour`} value={now.color} onChange={(color) => set({ color })} nullable={!nullable} emptyLabel={FOLLOWS} alpha disabled={off} />
        </InlineField>
      )}
      {now.type === 'gradient' && value && <Gradient label={label} value={now} set={set} followsTheme={!nullable} disabled={off} />}
      {now.type === 'image' && value && (
        <>
          <ImageField label={`${label}, picture`} value={now.image} onChange={(image) => set({ image })} nullable cover disabled={off} />
          <InlineField label="Colour over the picture" help="Darken or lighten the picture so that the text on it can be read.">
            <ColorPicker label={`${label}, colour over the picture`} value={now.overlay} onChange={(overlay) => set({ overlay, ...(overlay && !now.overlay_opacity && { overlay_opacity: 50 }), ...(!overlay && { overlay_opacity: 0 }) })} nullable emptyLabel="None" disabled={off} />
          </InlineField>
          {now.overlay && (
            <div>
              <div className="flex items-center justify-between gap-3">
                <span aria-hidden className="text-[13px] font-semibold text-ink-900">Strength</span>
                <NumberBox label="Strength of the colour" unit="%" min={0} max={100} value={now.overlay_opacity} onChange={(strength) => set({ overlay_opacity: strength ?? 0 })} disabled={off} className="w-18" />
              </div>
              <Slider label="Strength of the colour" valueText={`${now.overlay_opacity} %`} min={0} max={100} value={now.overlay_opacity} onChange={(overlay_opacity) => set({ overlay_opacity })} disabled={off} />
            </div>
          )}
          {now.image && now.overlay && (
            <div aria-hidden className="relative h-20 overflow-hidden rounded-lg bg-cover bg-center" style={{ backgroundImage: `url("${mediaUrl(now.image, 640)}")` }}>
              <span className="absolute inset-0" style={{ backgroundColor: now.overlay, opacity: now.overlay_opacity / 100 }} />
              <span className="absolute inset-x-3 bottom-2.5 text-sm font-bold text-white">Text on your picture</span>
            </div>
          )}
        </>
      )}
    </div>
  );
}

interface GradientProps {
  label: string;
  value: Background;
  set: (change: Partial<Background>) => void;
  followsTheme: boolean;
  disabled: boolean;
}

function Gradient({ label, value: { from, to, angle }, set, followsTheme, disabled }: GradientProps) {
  const { palette } = useControls();
  const [brand = '#6d28d9', accent = '#ffda45'] = palette;
  const shown = from && to ? `linear-gradient(${angle}deg,${from},${to})` : undefined;
  const mine: typeof GRADIENTS = [['Your main colour', lighter(brand, -0.14), lighter(brand, 0.06), 110], ['Your colours', brand, accent, 110]];
  return (
    <>
      <div className={cn('relative isolate flex h-16 items-end justify-between gap-1.5 rounded-lg p-1.5 inset-ring inset-ring-ink-900/10', CHECKER)}>
        <span aria-hidden className="absolute inset-0 -z-10 rounded-lg" style={{ background: shown ?? `linear-gradient(${angle}deg,${from ?? lighter(brand, 0.42)},${to ?? lighter(brand, 0.36)})` }} />
        <ColorPicker label={`${label}, first colour`} value={from} onChange={(next) => set({ from: next })} nullable={followsTheme} emptyLabel="Theme" compact alpha disabled={disabled} />
        <ColorPicker label={`${label}, second colour`} value={to} onChange={(next) => set({ to: next })} nullable={followsTheme} emptyLabel="Theme" compact alpha disabled={disabled} />
      </div>
      <div className="flex items-center gap-3">
        <span aria-hidden className="flex-1 text-[13px] font-semibold text-ink-900">Direction</span>
        <Dial label={`${label}, direction`} value={angle} onChange={(next) => set({ angle: next })} disabled={disabled} />
        <NumberBox label={`${label}, direction in degrees`} unit="°" min={0} max={360} value={angle} onChange={(next) => set({ angle: next ?? 0 })} disabled={disabled} className="w-18" />
        <IconButton size="sm" variant="outline" label="Swap the two colours" icon={<ArrowLeftRight size={15} />} disabled={disabled} onClick={() => set({ from: to, to: from })} />
      </div>
      {!disabled && (
        <ul aria-label="Ready gradients" className="grid grid-cols-7 gap-1.5">
          {[...mine, ...GRADIENTS].map(([name, first, second, turn]) => (
            <li key={name}>
              <button type="button" title={name} aria-label={name} aria-pressed={from === first && to === second} onClick={() => set({ from: first, to: second, angle: turn })} style={{ background: `linear-gradient(${turn}deg,${first},${second})` }} className={cn('block h-8 w-full rounded-md inset-ring inset-ring-ink-900/15 transition-transform hover:scale-105', from === first && to === second && 'ring-2 ring-brand-600 ring-offset-1')} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/** Round knob for a direction: 0° points up, 90° to the right. */
function Dial({ label, value, onChange, disabled }: { label: string; value: number; onChange: (value: number) => void; disabled: boolean }) {
  const knob = useRef<HTMLDivElement>(null);
  function point(e: PointerEvent) {
    const rect = knob.current?.getBoundingClientRect();
    if (!rect || disabled) return;
    const degrees = (Math.atan2(e.clientX - rect.left - rect.width / 2, rect.top + rect.height / 2 - e.clientY) * 180) / Math.PI;
    onChange((Math.round(degrees / 5) * 5 + 360) % 360);
  }
  function onKeyDown(e: KeyboardEvent) {
    const by = { ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5 }[e.key];
    if (!by || disabled) return;
    e.preventDefault();
    onChange((value + by + 360) % 360);
  }
  return (
    <div
      ref={knob}
      role="slider"
      tabIndex={disabled ? -1 : 0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={360}
      aria-valuenow={value}
      aria-valuetext={`${value} degrees`}
      aria-disabled={disabled}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        point(e);
      }}
      onPointerMove={(e) => e.buttons > 0 && point(e)}
      onKeyDown={onKeyDown}
      className={cn('relative size-9 touch-none rounded-full border border-line bg-surface shadow-card', disabled ? 'opacity-60' : 'cursor-grab')}
    >
      <span aria-hidden className="absolute inset-0" style={{ rotate: `${value}deg` }}>
        <span className="absolute top-1 left-1/2 size-2 -translate-x-1/2 rounded-full bg-brand-600" />
      </span>
    </div>
  );
}
