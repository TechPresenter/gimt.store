import { Bot, Compass, CornerDownRight, Gauge, Map as MapIcon, Search, Send } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { TonePill } from '@/components/admin/kit/status-pill';
import { timeAgo } from '@/lib/admin/dates';
import { number, plural } from '@/lib/format';
import type { SeoOverview } from '@/types/seo';

interface Tool {
  name: string;
  icon: ReactNode;
  href: string;
  text: string;
  state: string;
  tone: 'mint' | 'rose' | 'amber' | 'gray' | 'blue';
}

function toolsOf({ sitemap_pages, robots, redirects, indexnow, search_console, pagespeed }: SeoOverview): Tool[] {
  return [
    { name: 'Sitemap', icon: <MapIcon />, href: '/admin/seo/files/sitemap', text: `${plural(sitemap_pages, 'page')} for search engines`, ...(sitemap_pages ? { state: 'Ready', tone: 'mint' } : { state: 'Empty', tone: 'rose' }) },
    {
      name: 'robots.txt',
      icon: <Bot />,
      href: '/admin/seo/files/robots',
      text: [robots.rules && plural(robots.rules, 'own rule'), robots.blocked_bots && `${plural(robots.blocked_bots, 'robot')} kept out`].filter(Boolean).join(', ') || 'Standard rules',
      ...(robots.is_open ? { state: 'Open for Google', tone: 'mint' } : { state: 'Blocks Google', tone: 'rose' }),
    },
    { name: 'Google Search Console', icon: <Search />, href: '/admin/seo/search', text: search_console.site ?? 'Clicks and search words', ...(search_console.is_connected ? { state: 'Connected', tone: 'mint' } : { state: 'Not connected', tone: 'gray' }) },
    {
      name: 'Speed test',
      icon: <Gauge />,
      href: '/admin/seo/speed',
      text: pagespeed.last ? `Homepage on a phone, ${timeAgo(pagespeed.last.at)}` : 'Not measured yet',
      ...(pagespeed.last ? { state: `${pagespeed.last.score} of 100`, tone: pagespeed.last.score >= 90 ? 'mint' : pagespeed.last.score >= 50 ? 'amber' : 'rose' } : { state: 'No result', tone: 'gray' }),
    },
    {
      name: 'IndexNow',
      icon: <Send />,
      href: '/admin/seo/indexnow',
      text: indexnow.is_on ? `${plural(indexnow.sent_30d, 'page')} sent in 30 days` : 'Tells Bing about new pages',
      ...(indexnow.failed_30d ? { state: `${number(indexnow.failed_30d)} failed`, tone: 'rose' } : indexnow.is_on ? { state: 'On', tone: 'mint' } : { state: indexnow.has_key ? 'Waiting for the domain' : 'Off', tone: 'gray' }),
    },
    { name: 'Redirects', icon: <CornerDownRight />, href: '/admin/seo/redirects/redirects', text: 'Old addresses with a new page', state: number(redirects), tone: 'blue' },
  ];
}

/** State of everything that works in the background. */
export const ToolsCard = ({ data }: { data: SeoOverview }) => (
  <ChartCard title="Tools and files" icon={<Compass />} flush>
    <ul className="grid grid-cols-[minmax(0,1fr)] gap-px overflow-hidden rounded-b-panel border-t border-line bg-line md:grid-cols-2 xl:grid-cols-3">
      {toolsOf(data).map(({ name, icon, href, text, state, tone }) => (
        <li key={name} className="relative flex items-center gap-3 bg-surface px-5 py-3.5 transition-colors hover:bg-soft">
          <span aria-hidden className="flex size-9.5 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700 [&_svg]:size-4.75">
            {icon}
          </span>
          <span className="min-w-0 flex-1">
            <Link href={href} className="text-[14px] leading-snug font-semibold text-ink-950 after:absolute after:inset-0">
              {name}
            </Link>
            <span className="block truncate text-[13px] leading-snug text-ink-600">{text}</span>
          </span>
          <TonePill tone={tone}>{state}</TonePill>
        </li>
      ))}
    </ul>
  </ChartCard>
);
