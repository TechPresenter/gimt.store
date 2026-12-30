'use client';

import { Switch } from '@/components/ui/choice';
import { useLook } from '@/lib/admin/look/context';
import type { AdminLook } from '@/types/appearance';
import { Segmented } from '../design/controls/parts';
import { Hint } from '../kit/hint';

export const DENSITIES = [
  { value: 'compact', label: 'Compact' },
  { value: 'designed', label: 'Standard' },
  { value: 'roomy', label: 'Roomy' },
] as const satisfies { value: AdminLook['density']; label: string }[];

/** Choices of one person. They count at once, and on every computer this person signs in on. */
export function MyView() {
  const { look, mine, setMine } = useLook();
  return (
    <div className="grid gap-5">
      <div>
        <div className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-ink-900">
          <span aria-hidden>Spacing</span>
          <Hint label="Spacing" text={`“As set” is the choice for everybody, now ${DENSITIES.find(({ value }) => value === look.density)?.label.toLowerCase()}. Compact shows more on a screen; phones keep the standard.`} />
        </div>
        <Segmented<AdminLook['density'] | 'all'> label="Spacing" value={mine.density ?? 'all'} onChange={(density) => setMine({ density: density === 'all' ? null : density })} options={[{ value: 'all', label: 'As set' }, ...DENSITIES]} />
      </div>
      <Switch label="Only icons in the menu" checked={mine.sidebar_collapsed} onChange={(sidebar_collapsed) => setMine({ sidebar_collapsed })} />
    </div>
  );
}
