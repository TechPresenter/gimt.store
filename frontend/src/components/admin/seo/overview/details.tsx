import { CircleCheck, Link2, SearchX, Unlink, Waypoints, Zap } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { StatCard } from '@/components/admin/kit/stat-card';
import { TonePill } from '@/components/admin/kit/status-pill';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { cn } from '@/lib/cn';
import { number, percent, plural } from '@/lib/format';
import type { SeoOverview } from '@/types/seo';
import { FIELD_RATING, METRICS, RATINGS, valueText } from '../speed/metrics';
import { ShareBar, STATE_COLORS } from './share-bar';

export const Vitals = ({ vitals }: { vitals: SeoOverview['vitals'] }) => (
  <ChartCard
    title="Core Web Vitals"
    icon={<Zap />}
    description={vitals ? 'On the phones of visitors' : undefined}
    help="What real visitors measured in the last 28 days. Three out of four visits were at least as good as the number shown. Google uses these three for its ranking."
    viewAll={vitals ? '/admin/seo/speed' : undefined}
  >
    {!vitals?.metrics.length ? (
      <EmptyState compact icon={<Zap />} title="Google has no numbers yet" text="They need enough visitors who use Chrome. Until then the speed tests show how fast the pages are." action={<Button variant="outline" href="/admin/seo/speed">Open Speed</Button>} className="my-auto" />
    ) : (
      <ul className="grid flex-1 content-around gap-4">
        {vitals.metrics.map(({ name, p75, rating, good, middling, poor }) => (
          <li key={name}>
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <span className="text-[13.5px] font-semibold text-ink-900">{METRICS[name].label}</span>
              <span className="flex items-center gap-2">
                <b className="text-[15px] font-semibold text-ink-950 tabular-nums">{valueText(name, p75)}</b>
                <TonePill tone={RATINGS[FIELD_RATING[rating]].tone}>{RATINGS[FIELD_RATING[rating]].label}</TonePill>
              </span>
            </div>
            <ShareBar
              label={METRICS[name].label}
              legend={false}
              parts={[
                { key: 'good', label: 'Good', value: good, color: STATE_COLORS.good },
                { key: 'middling', label: 'Could be better', value: middling, color: STATE_COLORS.fair },
                { key: 'poor', label: 'Poor', value: poor, color: STATE_COLORS.poor },
              ]}
              format={(value) => percent(value)}
              className="mt-2"
            />
            <p className="mt-1.5 text-xs text-ink-600">
              {percent(good)} good · {percent(middling)} could be better · {percent(poor)} poor
            </p>
          </li>
        ))}
      </ul>
    )}
  </ChartCard>
);

export const Backlinks = ({ backlinks }: { backlinks: SeoOverview['backlinks'] }) => (
  <ChartCard title="Links to the shop" icon={<Waypoints />} viewAll={backlinks ? '/admin/seo/backlinks' : undefined} flush={!!backlinks}>
    {!backlinks ? (
      <EmptyState compact icon={<Waypoints />} title="No links are known yet" text="Search engines trust a shop more when others link to it. Bring in the list from Search Console to see who does." action={<Button variant="outline" href="/admin/seo/backlinks">Open Backlinks</Button>} className="my-auto" />
    ) : (
      <div className="grid flex-1 grid-cols-2 overflow-hidden rounded-b-panel border-t border-line">
        <StatCard label="Links" value={number(backlinks.links)} />
        <StatCard label="Websites" value={number(backlinks.websites)} help="Ten links on one website count less than one link on each of ten websites." />
        <StatCard label="New in 30 days" value={number(backlinks.new_30d)} />
        <StatCard label="Lost in 30 days" value={number(backlinks.lost_30d)} />
      </div>
    )}
  </ChartCard>
);

export const Broken = ({ broken, misses }: Pick<SeoOverview, 'broken' | 'misses'>) => (
  <ChartCard title="Dead ends" icon={<Unlink />} help="Links and addresses that lead to no page of the shop. A redirect brings the visitors to a page that fits." flush>
    <ul className="grid flex-1 divide-y divide-line border-t border-line">
      <DeadEnd icon={<Link2 />} title="Links inside the shop" text={broken.links === null ? 'Known after the first site audit' : broken.links ? 'Found by the last site audit' : 'All of them work'} count={broken.links} href="/admin/seo/audit/pages?problem=broken_link" />
      <DeadEnd icon={<Waypoints />} title="Links on other websites" text={broken.backlinks ? 'To pages that no longer exist' : 'None is known'} count={broken.backlinks} href={broken.backlinks ? '/admin/seo/backlinks/links?state=missing' : '/admin/seo/backlinks'} />
      <DeadEnd icon={<SearchX />} title="Addresses visitors opened" text={misses.addresses ? `Opened ${plural(misses.hits, 'time')} in vain` : 'Nobody met a dead end'} count={misses.addresses} href="/admin/seo/redirects" />
    </ul>
  </ChartCard>
);

const DeadEnd = ({ icon, title, text, count, href }: { icon: ReactNode; title: string; text: string; count: number | null; href: string }) => (
  <li className="relative flex items-center gap-3 px-5 py-3.5 transition-colors hover:bg-soft">
    <span aria-hidden className={cn('flex size-9.5 shrink-0 items-center justify-center rounded-xl [&_svg]:size-4.75', count ? 'bg-rose-soft text-rose-ink' : count === 0 ? 'bg-mint-soft text-mint-ink' : 'bg-tile-7 text-ink-600')}>
      {count === 0 ? <CircleCheck /> : icon}
    </span>
    <span className="min-w-0 flex-1">
      <Link href={href} className="text-[14px] leading-snug font-semibold text-ink-950 after:absolute after:inset-0">
        {title}
      </Link>
      <span className="block text-[13px] leading-snug text-ink-600">{text}</span>
    </span>
    <b className="text-xl leading-tight font-bold text-ink-950 tabular-nums">{count === null ? '–' : number(count)}</b>
  </li>
);
