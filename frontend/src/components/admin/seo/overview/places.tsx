import { ArrowDownRight, ArrowUpRight, DatabaseZap, Target, TrendingUp, TriangleAlert } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { RankList, type RankRow } from '@/components/admin/kit/rank-list';
import { TonePill } from '@/components/admin/kit/status-pill';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { shortDate } from '@/lib/admin/dates';
import { number, percent, plural } from '@/lib/format';
import { toQuery } from '@/lib/query';
import type { SeoOverview } from '@/types/seo';
import { Figures } from './figures';
import { ShareBar, STATE_COLORS } from './share-bar';

/** "+2 in a week" beside a number of words. */
const since = (now: number, before: number | undefined) => (before === undefined || now === before ? undefined : `${now > before ? '+' : '−'}${number(Math.abs(now - before))} in a week`);

export const Rankings = ({ rankings }: { rankings: SeoOverview['rankings'] }) => (
  <ChartCard title="Places in Google" icon={<Target />} description={rankings?.until ? `${plural(rankings.words, 'search word')}, the seven days up to ${shortDate(rankings.until)}` : undefined} viewAll={rankings ? '/admin/seo/rankings' : undefined}>
    {!rankings ? (
      <EmptyState compact icon={<Target />} title="No search words are followed yet" text="Choose the words people should find the shop with, and see every day on which place Google shows it." action={<Button href="/admin/seo/rankings">Choose words</Button>} className="my-auto" />
    ) : !rankings.until ? (
      <EmptyState compact icon={<TrendingUp />} title="The first places are on their way" text={`${plural(rankings.words, 'search word')} will be looked up tonight. Google is always two or three days behind.`} className="my-auto" />
    ) : (
      <>
        <Figures
          figures={[
            { label: 'Places 1–3', value: number(rankings.totals.top3), note: since(rankings.totals.top3, rankings.week_before?.top3) },
            { label: 'Places 1–10', value: number(rankings.totals.top10), note: since(rankings.totals.top10, rankings.week_before?.top10), help: 'The first page of Google. Hardly anyone looks at the second one.' },
            { label: 'Places 1–20', value: number(rankings.totals.top20), note: since(rankings.totals.top20, rankings.week_before?.top20) },
          ]}
        />
        <ul aria-label="Changes within a week" className="mt-4 flex flex-wrap gap-2">
          <Change tone="mint" icon={<ArrowUpRight size={14} aria-hidden />} href="/admin/seo/rankings?state=better" text={`${number(rankings.better)} moved up`} />
          <Change tone="rose" icon={<ArrowDownRight size={14} aria-hidden />} href="/admin/seo/rankings?state=worse" text={`${number(rankings.worse)} moved down`} />
          {rankings.warnings > 0 && <Change tone="amber" icon={<TriangleAlert size={14} aria-hidden />} href="/admin/seo/rankings?state=warning" text={`${number(rankings.warnings)} with another page`} />}
        </ul>
        {rankings.near_words.length > 0 && (
          <div className="mt-4 border-t border-line pt-3.5">
            <h3 className="font-body text-[14px] font-semibold text-ink-950">Close to the top</h3>
            <p className="mt-0.5 mb-2 text-[13px] text-ink-500">On places 4 to 20 and searched often. A better title or text helps most here.</p>
            <RankList
              label="Search words close to the top, with how often they were shown"
              rows={rankings.near_words.map(({ id, phrase, position, impressions }) => ({ key: String(id), name: phrase, value: impressions, note: position === null ? '–' : `place ${position.toFixed(1)}`, href: `/admin/seo/rankings${toQuery({ q: phrase })}` }))}
              format={(value) => `shown ${number(value)}×`}
            />
          </div>
        )}
      </>
    )}
  </ChartCard>
);

const Change = ({ tone, icon, href, text }: { tone: 'mint' | 'rose' | 'amber'; icon: ReactNode; href: string; text: string }) => (
  <li>
    <Link href={href} className="group/change block rounded-lg">
      <TonePill tone={tone} className="group-hover/change:underline">
        {icon} {text}
      </TonePill>
    </Link>
  </li>
);

export function Indexing({ indexing }: { indexing: SeoOverview['indexing'] }) {
  if (!indexing?.checked) {
    return (
      <ChartCard title="Pages in Google" icon={<DatabaseZap />}>
        <EmptyState compact icon={<DatabaseZap />} title="No page was checked yet" text="The shop asks Google about some of its pages every night. After a few days you see here which ones Google knows." action={<Button href="/admin/seo/indexing">Open Indexing</Button>} className="my-auto" />
      </ChartCard>
    );
  }
  const { pages, checked, indexed, states } = indexing;
  const out = checked - indexed;
  const reasons: RankRow[] = states.map(({ state, title, count }) => ({ key: state, name: title, value: count, href: `/admin/seo/indexing?state=${state}` }));
  // Only the most serious reasons come along.
  const others = out - states.reduce((sum, { count }) => sum + count, 0);
  if (others > 0) reasons.push({ name: 'Other reasons', value: others, href: '/admin/seo/indexing' });
  return (
    <ChartCard title="Pages in Google" icon={<DatabaseZap />} description={`${number(checked)} of ${plural(pages, 'page')} checked`} viewAll="/admin/seo/indexing">
      <Figures
        figures={[
          { label: 'In the index', value: percent((100 * indexed) / checked), note: 'of the checked pages', help: 'Share of the checked pages. Only pages in the index can appear in the results of Google.' },
          { label: 'Not in the index', value: number(out) },
        ]}
      />
      <ShareBar
        label="Pages in the index of Google"
        className="mt-4"
        parts={[
          { key: 'in', label: 'In the index', value: indexed, color: STATE_COLORS.good },
          { key: 'out', label: 'Not in the index', value: out, color: STATE_COLORS.fair },
          { key: 'open', label: 'Not checked yet', value: Math.max(0, pages - checked), color: STATE_COLORS.open },
        ]}
      />
      {reasons.length > 0 && (
        <div className="mt-4 border-t border-line pt-3.5">
          <h3 className="mb-2 font-body text-[14px] font-semibold text-ink-950">Why pages are missing</h3>
          <RankList label="Why pages are missing" rows={reasons} format={(value) => plural(value, 'page')} color="var(--color-star)" />
        </div>
      )}
    </ChartCard>
  );
}
