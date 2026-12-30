import { Plug, Search, Zap } from 'lucide-react';
import type { ReactNode } from 'react';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { Button } from '@/components/ui/button';
import type { SeoOverview } from '@/types/seo';

interface Missing {
  name: string;
  icon: ReactNode;
  text: string;
  href: string;
  action: string;
}

/** Connections that would fill more of the page. */
export function missingOf({ search_console, google, vitals, pagespeed }: SeoOverview): Missing[] {
  return [
    !search_console.is_connected && {
      name: 'Google Search Console',
      icon: <Search />,
      text: google ? 'The connection is off, so the numbers of Google on this page stay as they are.' : 'Clicks and search words, the places of your most important words, and the pages Google has in its index. Free of charge.',
      href: '/admin/seo/search',
      action: 'Connect',
    },
    !vitals &&
      !pagespeed.has_key && {
        name: 'Speed on the phones of visitors',
        icon: <Zap />,
        text: 'Google measures it in the Chrome browser of real visitors. A free key brings the numbers here.',
        href: '/admin/seo/speed',
        action: 'Enter the key',
      },
  ].filter((entry) => !!entry);
}

/** All missing connections in one place, so that the cards of the page do not repeat the same request. */
export const ConnectCard = ({ missing, className }: { missing: Missing[]; className?: string }) => (
  <ChartCard title="Connect to see more" icon={<Plug />} flush className={className}>
    <ul className="@container grid flex-1 content-start divide-y divide-line border-t border-line">
      {missing.map(({ name, icon, text, href, action }) => (
        <li key={name} className="flex flex-wrap items-center gap-x-3 gap-y-2.5 px-5 py-4">
          <span aria-hidden className="flex size-9.5 shrink-0 items-center justify-center self-start rounded-xl bg-brand-50 text-brand-700 [&_svg]:size-4.75">
            {icon}
          </span>
          <span className="min-w-0 flex-1 basis-52">
            <span className="block text-[14px] leading-snug font-semibold text-ink-950">{name}</span>
            <span className="mt-0.5 block text-[13px] leading-snug text-ink-600">{text}</span>
          </span>
          <Button size="sm" variant="outline" href={href} aria-label={`${action}: ${name}`} className="@max-md:ml-12.5">
            {action}
          </Button>
        </li>
      ))}
    </ul>
  </ChartCard>
);
