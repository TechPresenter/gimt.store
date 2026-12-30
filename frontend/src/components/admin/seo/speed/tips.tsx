'use client';

import { Wrench } from 'lucide-react';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { InsightList, type Insight } from '@/components/admin/kit/insight-list';
import { useAdmin } from '@/lib/admin/session';
import type { SeoFieldNumber, SeoMetric } from '@/types/seo';
import { METRICS, valueText } from './metrics';

type Vital = SeoFieldNumber['name'];

const HELP: Record<Vital, { text: string; href?: string; action?: string }> = {
  lcp: { text: 'Mostly a large picture at the top of the page. Show fewer slides in the banner and choose lighter pictures.', href: '/admin/seo/speed', action: 'See the tests' },
  inp: { text: 'Mostly programs of other companies: chat windows, statistics, advertising. Switch off what you do not need.' },
  cls: { text: 'Pictures, notices or advertisements that arrive late push the text down. The list of pages below shows where; a developer can reserve the space.' },
  fcp: { text: 'Mostly a slow answer of the server, or files that have to arrive before anything is shown. The tests name them.', href: '/admin/seo/speed', action: 'See the tests' },
  ttfb: { text: 'Mostly the hosting: a larger plan or a server closer to your customers helps every page. The site audit names the slowest pages.', href: '/admin/seo/audit', action: 'Site audit' },
};
const ORDER: SeoFieldNumber['rating'][] = ['poor', 'middling'];

/** What usually helps with the values that are not good, the worst first. */
export function Tips({ numbers }: { numbers: SeoFieldNumber[] }) {
  const canSet = useAdmin().can('settings');
  const items: Insight[] = ORDER.flatMap((rating) =>
    numbers
      .filter((number) => number.rating === rating)
      .map(({ name, p75 }) => ({
        key: name,
        tone: rating === 'poor' ? 'bad' : 'warn',
        title: `${METRICS[name as SeoMetric].label}: ${valueText(name, p75)}`,
        ...HELP[name],
        ...(name === 'inp' && canSet && { href: '/admin/settings/seo', action: 'Integrations' }),
      })),
  );
  return (
    <ChartCard title="What usually helps" icon={<Wrench />} description={items.length ? 'The worst value first' : undefined} flush>
      <InsightList label="What usually helps" items={items.length ? items : [{ tone: 'good', title: 'Nothing has to be done', text: 'Three out of four visits had good values everywhere. Look here again after a larger change of the shop.' }]} />
    </ChartCard>
  );
}
