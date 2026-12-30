'use client';

import { CornerDownRight, Files, Globe, Link2, ListChecks, MessageSquareQuote, PieChart, Plus, Sparkles, TrendingUp, Waypoints } from 'lucide-react';
import type { ReactNode } from 'react';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { DonutChart } from '@/components/admin/kit/charts';
import { ConnectPrompt } from '@/components/admin/kit/connect-prompt';
import { RankList } from '@/components/admin/kit/rank-list';
import { StatCard, StatRow } from '@/components/admin/kit/stat-card';
import { TrendChart } from '@/components/admin/kit/trend-chart';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { shortDate } from '@/lib/admin/dates';
import { number, percent, plural } from '@/lib/format';
import { toQuery } from '@/lib/query';
import type { SeoBacklinks, SeoLinkCount, SeoLinkKind } from '@/types/seo';
import { readable, useCanEditSeo } from '../shared';
import { MissingCard } from './missing';
import { BASE, KINDS } from './names';

export function Overview({ data, onChange }: { data: SeoBacklinks; onChange: () => void }) {
  if (!data.links && !data.lost) return <NoLinks />;
  const checked = data.live + data.unreachable;
  return (
    <>
      <StatRow>
        <StatCard label="Links" value={number(data.links)} icon={<Link2 />} note={data.waiting ? `${number(data.waiting)} not checked yet` : data.unreachable ? `${number(data.unreachable)} could not be checked` : `${number(checked)} checked`} />
        <StatCard label="Websites that link" value={number(data.websites)} icon={<Globe />} help="Ten links on one website count less than one link on each of ten websites." note={data.websites ? `${(data.links / data.websites).toFixed(1)} links each` : 'None at the moment'} />
        <StatCard label="New in 30 days" value={number(data.new_30d)} icon={<TrendingUp />} help="Seen for the first time in the last 30 days: the date in the imported file, or the day on which the link came onto this list." note={`${number(data.lost_30d)} lost in the same time`} />
        <StatCard label="Links that count" value={data.follow_share === null ? '–' : percent(data.follow_share)} icon={<ListChecks />} help="Links without a note such as “nofollow”. Only of links that were seen on the other website by a check." note={data.follow_share === null ? 'Known after the first check' : 'as a recommendation'} />
      </StatRow>
      <MissingCard count={data.missing} onChange={onChange} />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Development series={data.series} />
        <Kinds kinds={data.kinds} share={data.follow_share} />
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <Top title="Best websites" icon={<Globe />} rows={data.top_websites} filter="domain" />
        <Top title="Most linked pages" icon={<Files />} rows={data.pages} filter="target" empty="Known as soon as a file names them or the links are checked." />
        <Top title="Words of the links" icon={<MessageSquareQuote />} rows={data.words} filter="q" empty="Known as soon as a file names them or the links are checked." className="lg:max-xl:col-span-2" />
      </div>
    </>
  );
}

const Development = ({ series }: { series: SeoBacklinks['series'] }) => (
  <ChartCard title="New and lost links" icon={<TrendingUp />} description="By week, the last six months">
    {series.some((week) => week.new || week.lost) ? (
      <TrendChart
        label="New and lost links by week"
        across="Week"
        series={[
          { key: 'new', label: 'New' },
          { key: 'lost', label: 'Lost' },
        ]}
        data={series.map((week) => ({ label: shortDate(week.week).split(',')[0]!, title: `Week of ${shortDate(week.week)}`, values: { new: week.new, lost: week.lost } }))}
      />
    ) : (
      <EmptyState compact icon={<TrendingUp />} title="Nothing changed in the last six months" text="New and lost links appear here week by week." className="my-auto" />
    )}
  </ChartCard>
);

function Kinds({ kinds, share }: { kinds: SeoLinkCount[]; share: number | null }) {
  const all = kinds.reduce((sum, { links }) => sum + links, 0);
  return (
    <ChartCard title="Which links count" icon={<PieChart />} help="Websites can mark a link as advertising, as written by a visitor, or as “nofollow”. Search engines do not count these as a recommendation, but they still bring visitors.">
      {all ? (
        <DonutChart label="Kinds of links" slices={kinds.map(({ name, links }) => ({ name: KINDS[name as SeoLinkKind].replace(/ \(.*/, ''), value: links, percent: (100 * links) / all }))} center={share === null ? '–' : percent(share)} centerNote="count" format={(value) => plural(value, 'link')} />
      ) : (
        <EmptyState compact icon={<PieChart />} title="Not known yet" text="The check of a link shows how the other website marks it." className="my-auto" />
      )}
    </ChartCard>
  );
}

interface TopProps {
  title: string;
  icon: ReactNode;
  rows: SeoLinkCount[];
  /** Name of the filter in the list of links. */
  filter: 'domain' | 'target' | 'q';
  empty?: string;
  className?: string;
}

const Top = ({ title, icon, rows, filter, empty, className }: TopProps) => (
  <ChartCard title={title} icon={icon} className={className}>
    {rows.length ? (
      <RankList
        label={title}
        format={number}
        rows={rows.map(({ name, links, websites }) => ({
          key: name,
          name: filter === 'target' ? readable(name) : name,
          value: links,
          detail: filter === 'domain' ? null : `on ${plural(websites, 'website')}`,
          href: `${BASE}/links${toQuery({ [filter]: name })}`,
        }))}
      />
    ) : (
      <EmptyState compact icon={icon} title="Not known yet" text={empty} className="my-auto" />
    )}
  </ChartCard>
);

function NoLinks() {
  const canEdit = useCanEditSeo();
  return (
    <ConnectPrompt
      icon={<Waypoints />}
      title="No links are known yet"
      text="When another website links to the shop, search engines read it as a recommendation, and visitors come along the link. Collect the links here to see who recommends you."
      gains={[
        { icon: <Globe />, title: 'Who links to you', text: 'Websites, pages and the words of the links, sorted by how often.' },
        { icon: <Sparkles />, title: 'What changes', text: 'New links, and links that were taken off. Each one is looked at about every two weeks.' },
        { icon: <CornerDownRight />, title: 'What is broken', text: 'Links to pages that no longer exist, repaired with one click.' },
      ]}
      steps={['Export the list of links from Google Search Console. It takes two minutes.', 'Import the file here and look at the preview before anything is saved.', 'Links that bring visitors join the list by themselves.']}
      action={
        canEdit && (
          <Button icon={<Plus size={17} />} href={`${BASE}/add`}>
            Bring links in
          </Button>
        )
      }
    />
  );
}
