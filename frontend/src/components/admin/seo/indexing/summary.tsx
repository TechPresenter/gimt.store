import { ArrowRight, CircleCheck, DatabaseZap, Layers, ListChecks, TrendingUp, Wrench } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { TonePill } from '@/components/admin/kit/status-pill';
import { TrendChart } from '@/components/admin/kit/trend-chart';
import { ViewSwitch } from '@/components/admin/kit/view-switch';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { number, percent, plural } from '@/lib/format';
import type { SeoIndexing, SeoIndexState } from '@/types/seo';
import { ShareBar, STATE_COLORS } from '../overview/share-bar';
import { dayLabels } from '../overview/traffic';
import { GROUPS, groupOf, KINDS } from './names';

export function IndexShare({ data: { is_connected, pages, checked, indexed, states, settings, today } }: { data: SeoIndexing }) {
  const rounds = Math.max(1, Math.ceil(pages / settings.per_day));
  return (
    <ChartCard title="Pages in Google" icon={<DatabaseZap />} description={`${number(checked)} of ${plural(pages, 'page')} checked`} help="Only pages in the index of Google can appear in its results. The shop asks Google about every page of the sitemap, one after the other.">
      <div className="flex flex-1 flex-col justify-between gap-5">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <b className="text-[40px] leading-none font-bold tracking-[-0.03em] text-ink-950 tabular-nums">{percent((100 * indexed) / checked)}</b>
          <span className="text-sm text-ink-600">
            of the checked pages are in the index: <b className="font-semibold text-ink-950">{number(indexed)}</b>
          </span>
        </div>
        <ShareBar label="Pages by state" parts={GROUPS.map((group) => ({ key: group.key, label: group.label, color: group.color, value: states.filter((state) => groupOf(state) === group).reduce((sum, { count }) => sum + count, 0) }))} />
        {is_connected && settings.is_on && (
          <p className="border-t border-line pt-3.5 text-[13px] text-ink-600">
            Today {plural(today.checked, 'page')} checked, {number(today.left)} more possible. Each page has its turn about every {rounds === 1 ? 'day' : `${number(rounds)} days`}.
          </p>
        )}
      </div>
    </ChartCard>
  );
}

const CHARTS = [
  { value: 'pages', label: 'Pages' },
  { value: 'share', label: 'Share' },
] as const;

export function Development({ series }: { series: SeoIndexing['series'] }) {
  const [chart, setChart] = useState<(typeof CHARTS)[number]['value']>('pages');
  return (
    <ChartCard title="Development" icon={<TrendingUp />} description={chart === 'pages' ? 'Pages in the index and pages checked' : 'Share of the checked pages that are in the index'} action={series.length > 1 && <ViewSwitch label="What the chart shows" value={chart} options={CHARTS} onChange={setChart} />}>
      {series.length < 2 ? (
        <EmptyState compact icon={<TrendingUp />} title="The line starts soon" text="Every day with a check adds one point." className="my-auto" />
      ) : chart === 'pages' ? (
        <TrendChart
          key="pages"
          label="Pages in the index and pages checked, per day"
          series={[
            { key: 'indexed', label: 'In the index' },
            { key: 'checked', label: 'Checked' },
          ]}
          data={series.map(({ day, indexed, checked }) => ({ ...dayLabels(day), values: { indexed, checked } }))}
        />
      ) : (
        <TrendChart key="share" label="Share of the checked pages in the index, per day" series={[{ key: 'share', label: 'In the index' }]} data={series.map(({ day, indexed, checked }) => ({ ...dayLabels(day), values: { share: checked ? (100 * indexed) / checked : null } }))} format={(value) => percent(value, 1)} axisFormat={(value) => percent(value)} range={[0, 100]} />
      )}
    </ChartCard>
  );
}

const FIRST = 4;

/** Every reason with its meaning and what to do, the most serious first. */
export function Reasons({ states, onShow }: { states: SeoIndexing['states']; onShow: (state: SeoIndexState) => void }) {
  const [showsAll, setShowsAll] = useState(false);
  const reasons = states.filter(({ severity }) => severity !== null);
  return (
    <ChartCard
      title="Why pages are missing"
      icon={<ListChecks />}
      flush
      footer={
        reasons.length > FIRST && (
          <Button variant="ghost" size="sm" className="-my-1.5 -ml-3" aria-expanded={showsAll} onClick={() => setShowsAll(!showsAll)}>
            {showsAll ? 'Show only the first reasons' : `Show all ${number(reasons.length)} reasons`}
          </Button>
        )
      }
    >
      {reasons.length ? (
        <ul className="divide-y divide-line border-t border-line">
          {(showsAll ? reasons : reasons.slice(0, FIRST)).map((reason) => (
            <li key={reason.state} className="flex flex-wrap items-start justify-between gap-x-5 gap-y-2.5 px-5 py-3.5">
              <div className="min-w-0 flex-1 basis-64">
                <h3 className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-body text-[14.5px] leading-snug font-semibold text-ink-950">
                  {reason.title} <TonePill tone={groupOf(reason).tone}>{plural(reason.count, 'page')}</TonePill>
                </h3>
                <p className="mt-1 text-[13.5px] leading-snug text-ink-600">{reason.meaning}</p>
                <div className="mt-2 flex gap-2 text-[13.5px] leading-snug text-ink-900">
                  <Wrench size={15} aria-hidden className="mt-0.5 shrink-0 text-brand-600" />
                  <p>
                    {reason.fix}{' '}
                    {reason.href && (
                      <Link href={reason.href} aria-label={`Open the page that helps: ${reason.title}`} className="inline-flex items-center gap-0.5 font-semibold whitespace-nowrap text-accent-ink hover:underline">
                        Open <ArrowRight size={14} aria-hidden />
                      </Link>
                    )}
                  </p>
                </div>
              </div>
              <Button size="sm" variant="outline" aria-label={`Show the pages: ${reason.title}`} onClick={() => onShow(reason.state)}>
                Show the pages
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState compact icon={<CircleCheck />} title="No page is missing" text="Every page that was checked is in the index of Google." className="my-auto" />
      )}
    </ChartCard>
  );
}

export const Kinds = ({ kinds, onShow }: { kinds: SeoIndexing['kinds']; onShow: (kind: string) => void }) => (
  <ChartCard title="By kind of page" icon={<Layers />} description="In the index, of the pages checked">
    <ul className="-mx-2 -mt-1 grid content-start gap-0.5">
      {kinds.map(({ kind, checked, indexed }) => (
        <li key={kind}>
          <button type="button" onClick={() => onShow(kind)} aria-label={`${KINDS[kind] ?? kind}: ${number(indexed)} of ${number(checked)} in the index. Show the pages`} className="block w-full rounded-lg px-2 py-2 text-left transition-colors hover:bg-soft">
            <span className="flex items-baseline justify-between gap-3 text-[13.5px]">
              <span className="min-w-0 truncate font-medium text-ink-900">{KINDS[kind] ?? kind}</span>
              <span className="shrink-0 text-[13px] text-ink-600 tabular-nums">
                {checked ? (
                  <>
                    {number(indexed)} of {number(checked)} <b className="ml-1.5 inline-block w-10 text-right font-semibold text-ink-950">{percent((100 * indexed) / checked)}</b>
                  </>
                ) : (
                  'Not checked yet'
                )}
              </span>
            </span>
            <span aria-hidden className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-track">
              <span className="block h-full rounded-full" style={{ width: `${checked ? (100 * indexed) / checked : 0}%`, background: STATE_COLORS.good }} />
            </span>
          </button>
        </li>
      ))}
    </ul>
  </ChartCard>
);
