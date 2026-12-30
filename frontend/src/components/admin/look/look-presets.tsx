'use client';

import { Check } from 'lucide-react';
import type { CSSProperties } from 'react';
import { cn } from '@/lib/cn';
import { mix } from '@/lib/design/color';
import type { AdminLook } from '@/types/appearance';

const WHITE = '#ffffff';

/** What a ready-made look changes. The logo, the texts of the login page and the order of the dashboard stay. */
export const withPreset = (look: AdminLook, preset: AdminLook): AdminLook => ({ ...preset, logo: look.logo, dashboard: look.dashboard, login: look.login });

const isSame = (a: AdminLook, b: AdminLook) => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());

interface LookPresetsProps {
  presets: { key: string; label: string; look: AdminLook }[];
  value: AdminLook;
  onApply: (look: AdminLook) => void;
}

export function LookPresets({ presets, value, onApply }: LookPresetsProps) {
  return (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] gap-2.5">
      {presets.map(({ key, label, look }) => {
        const next = withPreset(value, look);
        const chosen = isSame(next, value);
        return (
          <li key={key}>
            <button type="button" aria-pressed={chosen} onClick={() => onApply(next)} className={cn('block w-full overflow-hidden rounded-xl border text-left transition', chosen ? 'border-brand-600 ring-1 ring-brand-600' : 'border-line hover:-translate-y-0.5 hover:border-brand-400 hover:shadow-lift')}>
              <Sketch look={look} />
              <span className="flex min-h-9 items-center gap-1.5 border-t border-line px-2.5 text-[13px] font-semibold text-ink-900">
                <span className="min-w-0 flex-1 truncate">{label}</span>
                {chosen && <Check size={15} aria-label="In use" className="shrink-0 text-brand-700" />}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** The panel in a few boxes. */
function Sketch({ look: { brand, accent, page, sidebar, topbar, card, charts } }: { look: AdminLook }) {
  const menu = sidebar.style === 'light' ? WHITE : sidebar.style === 'solid' ? sidebar.from : `linear-gradient(${sidebar.from},${sidebar.to})`;
  const words = sidebar.style === 'light' ? mix(WHITE, brand, 0.35) : mix(sidebar.from, sidebar.text, 0.45);
  const box: CSSProperties = { background: WHITE, borderRadius: Math.max(1, card.radius / 4) };
  return (
    <span aria-hidden className="flex h-20" style={{ background: page }}>
      <span className="flex w-1/4 flex-col gap-1 p-1.5" style={{ background: menu }}>
        <span className="h-1.5 w-full rounded-full" style={{ background: accent }} />
        {[1, 2, 3].map((i) => (
          <span key={i} className="h-1 w-4/5 rounded-full" style={{ background: words }} />
        ))}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="h-2.5" style={{ background: topbar === 'brand' ? accent : topbar === 'glass' ? page : WHITE }} />
        <span className="grid flex-1 grid-cols-3 grid-rows-[1fr_2fr] gap-1 p-1.5">
          {charts.slice(0, 3).map((color, i) => (
            <span key={i} className="flex items-center justify-center" style={box}>
              <span className="size-1.5 rounded-full" style={{ background: color }} />
            </span>
          ))}
          <span className="col-span-3 flex items-end gap-1 px-1.5 pt-1" style={box}>
            {[50, 80, 60, 95, 70].map((height, i) => (
              <span key={i} className="flex-1 rounded-t-[1px]" style={{ height: `${height}%`, background: charts[0] }} />
            ))}
          </span>
        </span>
      </span>
    </span>
  );
}
