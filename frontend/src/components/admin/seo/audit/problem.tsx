'use client';

import { ChevronDown, Wrench } from 'lucide-react';
import type { ReactNode } from 'react';
import { TonePill } from '@/components/admin/kit/status-pill';
import { Button } from '@/components/ui/button';
import { plural } from '@/lib/format';
import type { SeoProblemCount } from '@/types/seo';
import { SeverityPill } from '../shared';

/** Where the shop owner can solve a kind of problem. Others need the page itself or a developer. */
const PLACES: Record<string, { href: string; label: string }> = {
  robots_missing: { href: '/admin/seo/files/robots', label: 'Open robots.txt' },
  blocked_by_robots: { href: '/admin/seo/files/robots', label: 'Open robots.txt' },
  home_hidden: { href: '/admin/seo/meta?type=route', label: 'Open the meta editor' },
  noindex_in_sitemap: { href: '/admin/seo/meta?state=hidden', label: 'See hidden pages' },
  redirect_loop: { href: '/admin/seo/redirects/redirects', label: 'Open redirects' },
  redirect_chain: { href: '/admin/seo/redirects/redirects', label: 'Open redirects' },
  redirect_in_sitemap: { href: '/admin/seo/redirects/redirects', label: 'Open redirects' },
  page_missing: { href: '/admin/seo/redirects/redirects', label: 'Add a redirect' },
  broken_link: { href: '/admin/seo/redirects/redirects', label: 'Add a redirect' },
  orphan: { href: '/admin/seo/links', label: 'See suggestions' },
  deep: { href: '/admin/seo/links', label: 'See suggestions' },
  image_alt: { href: '/admin/seo/links/images', label: 'Write the texts' },
  slow: { href: '/admin/seo/speed', label: 'Open Speed' },
  slowish: { href: '/admin/seo/speed', label: 'Open Speed' },
  jsonld_error: { href: '/admin/seo/files', label: 'Open structured data' },
  jsonld_advice: { href: '/admin/seo/files', label: 'Open structured data' },
};
const EDITOR = { href: '/admin/seo/meta', label: 'Open the meta editor' };

/** Problems of the whole site have no pages to show. */
export const hasPages = ({ code }: SeoProblemCount) => !['robots_missing', 'sitemap_missing', 'no_https'].includes(code);

const placeOf = (code: string) => PLACES[code] ?? (/^(title|description|og)_/.test(code) ? EDITOR : undefined);

interface ProblemCardProps {
  problem: SeoProblemCount;
  /** Link to the pages, or the pages themselves. */
  children?: ReactNode;
}

/** One kind of problem: closed it says what and how often, open why it matters and what to do. */
export function ProblemCard({ problem: { code, severity, title, count, new: added, fixed, why, fix }, children }: ProblemCardProps) {
  const place = placeOf(code);
  return (
    <details className="group border-b border-line last:border-0">
      <summary className="flex min-h-13 relative cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 py-2.5 pr-11 pl-4 hover:bg-soft [&::-webkit-details-marker]:hidden">
        <SeverityPill severity={severity} />
        <span className="min-w-0 flex-1 font-semibold text-ink-900 max-sm:order-last max-sm:basis-full">{title}</span>
        {fixed > 0 && <TonePill tone="mint">{fixed} solved</TonePill>}
        {added > 0 && <TonePill tone="rose">{added} new</TonePill>}
        <span className="text-sm whitespace-nowrap text-ink-600 max-sm:ml-auto">{count ? plural(count, 'place') : 'solved'}</span>
        <ChevronDown size={18} aria-hidden className="absolute right-4 text-ink-500 transition-transform group-open:rotate-180" />
      </summary>
      <div className="grid gap-3 px-4 pt-1 pb-4 text-sm">
        <p>{why}</p>
        <p className="flex gap-2 text-ink-900">
          <Wrench size={16} aria-hidden className="mt-0.5 shrink-0 text-brand-600" /> <span>{fix}</span>
        </p>
        {count > 0 && (
          <div className="flex flex-wrap items-center gap-2.5">
            {place && (
              <Button size="sm" href={place.href}>
                {place.label}
              </Button>
            )}
            {children}
          </div>
        )}
      </div>
    </details>
  );
}
