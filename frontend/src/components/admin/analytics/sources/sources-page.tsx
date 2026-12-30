'use client';

import { Link2, Tags } from 'lucide-react';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { ViewSwitch } from '@/components/admin/kit/view-switch';
import { EmptyState } from '@/components/ui/empty-state';
import type { Dimension, ReportMetric, TrafficRow } from '@/types/analytics';
import { AnalyticsPage, ReportView } from '../shared/frame';
import { TrafficTable } from '../shared/traffic-table';
import { usePart } from '../shared/use-part';
import { useReport, type Traffic } from '../shared/use-traffic';
import { ChannelCard } from './channel-card';
import { LinkBuilder } from './link-builder';

const PARTS = ['source', 'referrer', 'campaign', 'medium', 'term', 'content'] as const satisfies Dimension[];
type Part = (typeof PARTS)[number];

const PART_NAMES: Record<Part, { label: string; text: string }> = {
  source: { label: 'Source', text: 'The name behind a visit: Google, WhatsApp, a website or the source of a campaign link' },
  referrer: { label: 'Website with the link', text: 'The page on another website whose link was clicked' },
  campaign: { label: 'Campaign', text: 'Name of the campaign in links you marked yourself' },
  medium: { label: 'Medium', text: 'Kind of place in campaign links: chat, social, e-mail, print' },
  term: { label: 'Word', text: 'Search word in campaign links (utm_term), mostly from advertisements' },
  content: { label: 'Content', text: 'Which of several links or pictures was clicked (utm_content)' },
};
const METRICS: ReportMetric[] = ['sessions', 'visitors', 'bounce_rate', 'seconds', 'orders', 'conversion_rate', 'revenue'];

export const SourcesPage = () => (
  <AnalyticsPage title="Traffic sources">
    {(traffic) => <Sources traffic={traffic} />}
  </AnalyticsPage>
);

function Sources({ traffic }: { traffic: Traffic }) {
  const channels = useReport<TrafficRow[]>('table', { ...traffic.query, by: 'channel', sort: 'sessions', per_page: 20 });
  const [part, setPart] = usePart(PARTS);
  return (
    <ReportView of={channels} from={traffic.range.from}>
      {(rows) => (
        <>
          <ChannelCard rows={rows} traffic={traffic} />
          <ChartCard
            title="In detail"
            icon={<Link2 />}
            help={PART_NAMES[part].text}
            flush
            action={<ViewSwitch label="Split visits by" value={part} onChange={setPart} options={PARTS.map((value) => ({ value, label: PART_NAMES[value].label }))} />}
          >
            <div className="border-t border-line">
              <TrafficTable
                key={part}
                traffic={traffic}
                by={part}
                metrics={METRICS}
                empty={
                  part === 'source' || part === 'referrer' ? undefined : (
                    <EmptyState compact icon={<Tags />} title="No visit with a campaign link in this period" text="Make a link below and use it where you share the shop. The visits it brings are listed here." />
                  )
                }
              />
            </div>
          </ChartCard>
          <LinkBuilder isPublic={channels.meta?.state.is_public ?? true} />
        </>
      )}
    </ReportView>
  );
}
