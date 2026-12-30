'use client';

import { CopyCheck, MessageCircle } from 'lucide-react';
import { useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react';
import { IconButton } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { cn } from '@/lib/cn';
import type { FieldSchema } from '@/types/design';
import { useControls } from './context';
import { DEVICES, type Device } from './devices';
import { RangeField } from './simple-fields';
import { joinPath } from './schema';

export type Corner = 'top-left' | 'top-right' | 'middle-left' | 'middle-right' | 'bottom-left' | 'bottom-right' | 'bottom-center';
export interface Place {
  corner: Corner;
  x: number;
  y: number;
}

/** Real windows and how large they are drawn. */
const WINDOWS: Record<Device, { width: number; height: number; drawn: number }> = {
  desktop: { width: 1280, height: 760, drawn: 268 },
  tablet: { width: 820, height: 1100, drawn: 136 },
  phone: { width: 390, height: 800, drawn: 96 },
};
export const drawnScale = (device: Device) => WINDOWS[device].drawn / WINDOWS[device].width;

/** Where a place is inside a drawn window. */
export function placeStyle({ corner, x, y }: Place, scale: number): CSSProperties {
  const [vertical, side] = corner.split('-') as ['top' | 'middle' | 'bottom', 'left' | 'right' | 'center'];
  const down = Math.round(y * scale);
  return {
    ...(side === 'center' ? { left: '50%', translate: '-50% 0' } : { [side]: Math.round(x * scale) }),
    ...(vertical === 'middle' ? { top: `calc(50% + ${down}px)`, translate: '0 -50%' } : { [vertical]: down }),
  };
}

/** The nearest corner and the distances for a point of the window. */
export function placeAt(px: number, py: number, device: Device, max: number): Place {
  const { width, height } = WINDOWS[device];
  const side = px < width * 0.36 ? 'left' : px > width * 0.64 ? 'right' : 'center';
  const vertical = side === 'center' ? 'bottom' : py < height * 0.3 ? 'top' : py > height * 0.62 ? 'bottom' : 'middle';
  const limit = (value: number) => Math.round(Math.min(max, Math.max(0, value)) / 4) * 4;
  return {
    corner: `${vertical}-${side}` as Corner,
    x: side === 'center' ? 0 : limit((side === 'left' ? px : width - px) - 28),
    y: limit(vertical === 'top' ? py - 28 : vertical === 'bottom' ? height - py - 28 : py - height / 2),
  };
}

/** A window of the device with a page in it, drawn with a few bars. */
export function DrawnDevice({ device, children, className }: { device: Device; children?: ReactNode; className?: string }) {
  const { width, height, drawn } = WINDOWS[device];
  return (
    <div
      className={cn('relative shrink-0 overflow-hidden bg-surface', device === 'desktop' ? 'rounded-lg border-2 border-ink-900/80' : 'rounded-2xl border-3 border-ink-900/80', className)}
      style={{ width: drawn, height: Math.round((height * drawn) / width), boxSizing: 'content-box' }}
    >
      <span aria-hidden className="absolute inset-x-0 top-0 h-[7%] bg-brand-600" />
      <span aria-hidden className="absolute inset-x-[6%] top-[12%] h-[30%] rounded bg-brand-100" />
      <span aria-hidden className="absolute top-[48%] left-[6%] grid w-[88%] grid-cols-3 gap-[6%] *:h-7 *:rounded *:bg-soft *:ring-1 *:ring-line *:ring-inset">
        <span />
        <span />
        <span />
      </span>
      <span aria-hidden className="absolute bottom-[8%] left-[6%] h-[6%] w-[46%] rounded-full bg-line" />
      {children}
    </div>
  );
}

interface PlaceFieldProps {
  field: FieldSchema;
  value: Record<Device, Place>;
  path: string;
  onChange: (path: string, next: unknown) => void;
}

/** Corner and distances for each device: the drawn button is moved with the mouse, a finger or the arrow keys. */
export function PlaceField({ field, value, path, onChange }: PlaceFieldProps) {
  const { disabled, showDevice } = useControls();
  const [device, setDevice] = useState<Device>('desktop');
  const inside = field.fields?.find(({ key }) => key === device)?.fields ?? [];
  const corners = inside.find(({ key }) => key === 'corner')?.options ?? [];
  const max = inside.find(({ key }) => key === 'x')?.max ?? 200;
  const place = value[device];
  const at = joinPath(path, device);

  function choose(next: Device) {
    setDevice(next);
    showDevice?.(next);
  }
  return (
    <Field label={field.label} hint={field.help} aside={!disabled && <IconButton size="sm" label={`${field.label}: the same on all devices`} icon={<CopyCheck size={15} />} onClick={() => onChange(path, { desktop: place, tablet: place, phone: place })} />}>
      <div className="rounded-xl border border-line bg-soft p-3">
        <div role="tablist" aria-label={`${field.label}: device`} className="mb-3 grid grid-cols-3 gap-1">
          {DEVICES.map(({ key, name, Icon }) => (
            <button key={key} type="button" role="tab" aria-selected={key === device} onClick={() => choose(key)} className={cn('flex h-9 items-center justify-center gap-1.5 rounded-lg text-[13px] font-semibold', key === device ? 'bg-surface text-brand-700 shadow-card' : 'text-ink-600 hover:text-brand-700')}>
              <Icon size={16} aria-hidden /> {name}
            </button>
          ))}
        </div>
        <Stage device={device} place={place} corners={corners} max={max} disabled={disabled} onChange={(next) => onChange(at, next)} />
        <div className="mt-3 grid gap-2">
          {inside
            .filter(({ key }) => key === 'y' || (key === 'x' && place.corner !== 'bottom-center'))
            .map(({ key, label, min = 0, max: most = 200, unit }) => (
              <div key={key} data-path={joinPath(at, key)}>
                <RangeField label={key === 'y' && place.corner.startsWith('middle') ? 'Distance below the middle' : label} min={min} max={most} unit={unit} value={place[key as 'x' | 'y']} onChange={(next) => next !== null && onChange(joinPath(at, key), next)} />
              </div>
            ))}
        </div>
      </div>
    </Field>
  );
}

function Stage({ device, place, corners, max, disabled, onChange }: { device: Device; place: Place; corners: { value: string | number; label: string }[]; max: number; disabled: boolean; onChange: (place: Place) => void }) {
  const stage = useRef<HTMLDivElement>(null);
  const [isHeld, setHeld] = useState(false);
  const scale = drawnScale(device);

  function onMove(event: PointerEvent) {
    const box = stage.current?.getBoundingClientRect();
    if (!isHeld || !box) return;
    const next = placeAt((event.clientX - box.left) / scale, (event.clientY - box.top) / scale, device, max);
    if (next.corner !== place.corner || next.x !== place.x || next.y !== place.y) onChange(next);
  }
  return (
    <div className="flex justify-center">
      <DrawnDevice device={device}>
        <div ref={stage} role="radiogroup" aria-label="Corner" className="absolute inset-0">
          {corners.map(({ value, label }) => {
            const on = value === place.corner;
            const spot = { corner: value as Corner, x: on ? place.x : 24, y: on ? place.y : value.toString().startsWith('middle') ? 0 : 24 };
            return (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={on}
                aria-label={label}
                title={on ? 'Drag it to another place' : label}
                disabled={disabled}
                onClick={() => !on && onChange({ ...place, corner: spot.corner, y: spot.corner.startsWith('middle') ? 0 : place.y || 24, x: place.x || 24 })}
                onPointerDown={(e) => {
                  if (!on) return;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  setHeld(true);
                }}
                onPointerMove={on ? onMove : undefined}
                onPointerUp={() => setHeld(false)}
                onPointerCancel={() => setHeld(false)}
                style={placeStyle(spot, scale)}
                className={cn('absolute flex touch-none items-center justify-center rounded-full outline-offset-2 disabled:cursor-not-allowed', on ? 'z-10 size-7 cursor-grab bg-linear-135 from-brand-500 to-brand-700 text-white shadow-lift active:cursor-grabbing' : 'size-5 border-2 border-dashed border-brand-400 bg-surface/80 hover:border-solid hover:bg-brand-100')}
              >
                {on && <MessageCircle size={14} aria-hidden />}
              </button>
            );
          })}
        </div>
      </DrawnDevice>
    </div>
  );
}
