'use client';

import { Switch } from '@/components/ui/choice';
import { DASHBOARD_CARDS, dashboardRows, SHARE, type CardWidth, type DashboardCard } from '@/lib/admin/look/dashboard';
import { Segmented } from '../design/controls/parts';
import { SortableList } from '../kit/sortable-list';

const WIDTHS: { value: CardWidth; label: string }[] = [
  { value: 'third', label: 'Third' },
  { value: 'half', label: 'Half' },
  { value: 'two_thirds', label: 'Two thirds' },
  { value: 'full', label: 'Full' },
];

/** Order, width and visibility of the dashboard's cards. */
export function DashboardCards({ value, onChange }: { value: DashboardCard[]; onChange: (cards: DashboardCard[]) => void }) {
  const known = value.filter(({ key }) => key in DASHBOARD_CARDS);
  const change = (key: string, by: Partial<DashboardCard>) => onChange(value.map((card) => (card.key === key ? { ...card, ...by } : card)));
  const labelOf = ({ key }: DashboardCard) => DASHBOARD_CARDS[key]?.label ?? key;
  return (
    <div className="grid gap-3">
      <Plan rows={dashboardRows(known)} labelOf={labelOf} />
      <SortableList
        label="Cards of the dashboard"
        items={known}
        itemKey={({ key }) => key}
        itemLabel={labelOf}
        onChange={onChange}
        className="grid gap-2"
        itemClass="rounded-xl border border-line bg-surface p-2.5"
      >
        {(card, _, handle) => (
          <>
            <div className="flex items-center gap-2">
              <Switch label={labelOf(card)} hint={DASHBOARD_CARDS[card.key]?.text} checked={card.show} onChange={(show) => change(card.key, { show })} className="min-w-0 flex-1" />
              {handle}
            </div>
            {card.show && <Segmented label={`Width of ${labelOf(card)}`} value={card.width} options={WIDTHS} onChange={(width) => change(card.key, { width })} className="mt-2.5" />}
          </>
        )}
      </SortableList>
    </div>
  );
}

/** The arrangement in small, as on a wide screen. */
const Plan = ({ rows, labelOf }: { rows: DashboardCard[][]; labelOf: (card: DashboardCard) => string }) => (
  <div aria-hidden className="grid gap-1 rounded-xl bg-soft p-2">
    {rows.map((row) => (
      <div key={row[0]?.key} className="flex gap-1">
        {row.map((card) => (
          <span key={card.key} style={{ flexGrow: SHARE[card.width] }} className="min-w-0 basis-0 truncate rounded-md border border-line bg-surface px-1.5 py-1.5 text-center text-[11px] font-medium text-ink-600">
            {labelOf(card)}
          </span>
        ))}
      </div>
    ))}
    {!rows.length && <p className="py-2 text-center text-[13px] text-ink-500">Every card is switched off.</p>}
  </div>
);
