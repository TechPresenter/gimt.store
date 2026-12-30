'use client';

import { DoorOpen, Waypoints } from 'lucide-react';
import { useState, type CSSProperties } from 'react';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { useIsPhone } from '@/components/admin/kit/data-table';
import { RankList } from '@/components/admin/kit/rank-list';
import { EmptyState } from '@/components/ui/empty-state';
import { Select } from '@/components/ui/input';
import { cn } from '@/lib/cn';
import { number, percent } from '@/lib/format';
import type { AnalyticsBehaviour, PageKind } from '@/types/analytics';
import { KINDS } from '../shared/names';

type Step = AnalyticsBehaviour['paths'][number];
type Place = PageKind | '';

const HEIGHT = 400;
const GAP = 8;
/** Room for a line of text, also when few people pass. */
const LOWEST = 34;

const nameOf = (place: Place) => (place ? KINDS[place].label : 'Left the shop');
const iconOf = (place: Place) => (place ? KINDS[place].Icon : DoorOpen);
const sum = (steps: Step[]) => steps.reduce((all, step) => all + step.count, 0);

/** Kinds of pages on one side, those with most steps first. */
function sideOf(paths: Step[], side: 'from' | 'to') {
  return [...new Set(paths.map((step) => step[side]))].map((place) => ({ place, steps: paths.filter((step) => step[side] === place), count: sum(paths.filter((step) => step[side] === place)) })).sort((a, b) => b.count - a.count);
}
type Side = ReturnType<typeof sideOf>;

/** Boxes below each other. The height of the ribbons is true to the numbers; a box is higher where its name needs the room. */
function boxesOf(side: Side, scale: number) {
  let top = 0;
  return side.map((one) => {
    const height = Math.max(LOWEST, one.count * scale);
    const box = { ...one, top, height, start: top + (height - one.count * scale) / 2 };
    top += height + GAP;
    return box;
  });
}

/** From which kind of page people go to which. */
export function Ways({ paths }: { paths: Step[] }) {
  const isPhone = useIsPhone();
  const from = sideOf(paths, 'from');
  const [wanted, setWanted] = useState<Place | null>(null);
  const chosen = from.find((one) => one.place === wanted) ?? from[0];
  return (
    <ChartCard title="Ways through the shop" help="Choose a kind of page on the left to see where people go from there. Several pages of the same kind in a row count each time." icon={<Waypoints />}>
      {!chosen ? (
        <EmptyState compact icon={<Waypoints />} title="No ways in this period" text="As soon as visitors open more than one page, you see here where they go." />
      ) : isPhone ? (
        <WayList from={from} chosen={chosen} onChoose={setWanted} />
      ) : (
        <WayMap paths={paths} from={from} chosen={chosen} onChoose={setWanted} />
      )}
    </ChartCard>
  );
}

interface ViewProps {
  from: Side;
  chosen: Side[number];
  onChoose: (place: Place) => void;
}

function WayList({ from, chosen, onChoose }: ViewProps) {
  return (
    <>
      <Select aria-label="From this kind of page" value={chosen.place} options={from.map(({ place, count }) => ({ value: place, label: `From: ${nameOf(place)} (${number(count)})` }))} onChange={(e) => onChoose(e.target.value as Place)} className="mb-3" />
      <RankList
        label={`Next page after ${nameOf(chosen.place)}`}
        format={number}
        rows={[...chosen.steps]
          .sort((a, b) => b.count - a.count)
          .map((step) => {
            const Icon = iconOf(step.to);
            return { name: nameOf(step.to), value: step.count, note: percent(step.share), icon: <Icon aria-hidden /> };
          })}
      />
    </>
  );
}

function WayMap({ paths, from, chosen, onChoose }: ViewProps & { paths: Step[] }) {
  const to = sideOf(paths, 'to');
  // The side with more boxes needs more room beside the ribbons.
  const scale = Math.max(0, HEIGHT - Math.max(from.length, to.length) * (GAP + LOWEST / 2)) / sum(paths);
  const [left, right] = [boxesOf(from, scale), boxesOf(to, scale)];
  const height = Math.max(...[left, right].map((side) => side.at(-1)!.top + side.at(-1)!.height));

  // Ribbons leave and arrive in the order of the boxes on the other side, so that they cross as little as possible.
  const leaving = new Map(left.map((box) => [box.place, box.start]));
  const arriving = new Map(right.map((box) => [box.place, box.start]));
  const ribbons = left.flatMap((box) =>
    right.flatMap((goal) => {
      const step = box.steps.find((one) => one.to === goal.place);
      if (!step) return [];
      const [y1, y2, thick] = [leaving.get(box.place)!, arriving.get(goal.place)!, step.count * scale];
      leaving.set(box.place, y1 + thick);
      arriving.set(goal.place, y2 + thick);
      return [{ step, d: `M0 ${y1}C50 ${y1} 50 ${y2} 100 ${y2}V${y2 + thick}C50 ${y2 + thick} 50 ${y1 + thick} 0 ${y1 + thick}Z` }];
    }),
  );
  ribbons.sort((a, b) => Number(a.step.from === chosen.place) - Number(b.step.from === chosen.place));

  const place = (box: { top: number; height: number }): CSSProperties => ({ top: box.top, height: box.height });
  const look = 'absolute inset-x-0 flex items-center gap-2.5 rounded-lg px-3 text-left text-[13.5px] leading-tight transition-colors [&_svg]:size-4.25 [&_svg]:shrink-0';
  return (
    <div className="grid grid-cols-[minmax(0,14rem)_minmax(5rem,1fr)_minmax(0,16rem)]">
      <div role="group" aria-label="From this kind of page" className="relative" style={{ height }}>
        {left.map((box) => {
          const Icon = iconOf(box.place);
          const on = box.place === chosen.place;
          return (
            <button key={box.place} type="button" aria-pressed={on} onClick={() => onChoose(box.place)} onMouseEnter={() => onChoose(box.place)} style={place(box)} className={cn(look, on ? 'bg-brand-600 font-semibold text-on-brand' : 'bg-soft text-ink-900 hover:bg-brand-50')}>
              <Icon aria-hidden />
              <span className="min-w-0 flex-1 truncate">{nameOf(box.place)}</span>
              <span className="tabular-nums">{number(box.count)}</span>
            </button>
          );
        })}
      </div>
      <svg aria-hidden viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" className="w-full" style={{ height }}>
        {ribbons.map(({ step, d }) => (
          <path key={`${step.from}-${step.to}`} d={d} className="transition-opacity duration-200" style={step.from === chosen.place ? { fill: 'var(--chart-1)', opacity: 0.5 } : { fill: 'var(--color-ink-500)', opacity: 0.1 }} />
        ))}
      </svg>
      <ul aria-label={`Next page after ${nameOf(chosen.place)}`} aria-live="polite" className="relative" style={{ height }}>
        {right.map((box) => {
          const Icon = iconOf(box.place);
          const step = chosen.steps.find((one) => one.to === box.place);
          return (
            <li key={box.place} style={place(box)} className={cn(look, step ? 'bg-brand-50 text-ink-950' : 'bg-soft text-ink-500')}>
              <Icon aria-hidden />
              <span className="min-w-0 flex-1 truncate">{nameOf(box.place)}</span>
              {step ? (
                <span className="tabular-nums">
                  <b className="font-semibold">{percent(step.share)}</b> <span className="text-[12.5px] text-ink-600">{number(step.count)}</span>
                </span>
              ) : (
                <span aria-hidden>–</span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
