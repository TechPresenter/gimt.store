'use client';

import { ExternalLink, FileSearch, Wrench } from 'lucide-react';
import { SlideOver } from '@/components/admin/kit/slide-over';
import { TonePill } from '@/components/admin/kit/status-pill';
import { Button } from '@/components/ui/button';
import { dateTime } from '@/lib/format';
import type { SeoIndexing, SeoIndexPage } from '@/types/seo';
import { Facts } from '../../ops/shared';
import { ShopLink } from '../shared';
import { groupOf, KINDS, stateOf } from './names';

/** Only the path, when Google names a page of the same website. */
function nameOf(address: string | null, own: string | null): string | null {
  if (!address || !own || !URL.canParse(address) || !URL.canParse(own)) return address;
  const [google, shop] = [new URL(address), new URL(own)];
  return google.host === shop.host ? google.pathname + google.search : address;
}

interface PagePanelProps {
  open: boolean;
  onClose: () => void;
  page: SeoIndexPage;
  states: SeoIndexing['states'];
  isAsking: boolean;
  /** Missing when nobody may ask, or nothing is connected. */
  onAsk?: () => void;
}

/** What Google says about one page, and what to do about it. */
export function PagePanel({ open, onClose, page, states, isAsking, onAsk }: PagePanelProps) {
  const state = stateOf(states, page.state);
  const other = page.google_canonical !== page.own_canonical ? nameOf(page.google_canonical, page.own_canonical) : null;
  return (
    <SlideOver
      open={open}
      onClose={onClose}
      title={page.name || page.path}
      description={<ShopLink path={page.path} />}
      footer={
        <div className="flex flex-wrap items-center justify-end gap-3">
          {page.link && (
            <Button variant="outline" href={page.link} target="_blank" iconRight={<ExternalLink size={15} />}>
              Search Console
            </Button>
          )}
          {onAsk && (
            <Button icon={<FileSearch size={16} />} loading={isAsking} onClick={onAsk}>
              Ask Google now
            </Button>
          )}
        </div>
      }
    >
      <div aria-live="polite" className="grid gap-4.5">
        {state && (
          <div className="grid justify-items-start gap-2.5">
            <TonePill tone={groupOf(state).tone}>{state.title}</TonePill>
            <p className="text-sm text-ink-900">{state.meaning}</p>
            {state.fix && (
              <p className="flex gap-2 text-sm text-ink-900">
                <Wrench size={16} aria-hidden className="mt-0.5 shrink-0 text-brand-600" /> {state.fix}
              </p>
            )}
            {state.href && (
              <Button size="sm" variant="outline" href={state.href}>
                Open the page that helps
              </Button>
            )}
          </div>
        )}
        <Facts
          className="border-t border-line pt-4.5"
          rows={[
            ['Google says', page.coverage],
            ['Page Google shows instead', other],
            ['Page last changed in the shop', page.changed_at && dateTime(page.changed_at)],
            ['Last visit of Google', page.crawled_at ? dateTime(page.crawled_at) : page.checked_at && 'never'],
            ['Checked', page.checked_at ? dateTime(page.checked_at) : 'not yet'],
            ['Kind of page', KINDS[page.kind] ?? page.kind],
          ]}
        />
        {page.state !== 'indexed' && page.link && <p className="text-[13px] text-ink-600">If you have solved the problem, open the page in Search Console and choose “Request indexing” there. Google then visits it sooner.</p>}
      </div>
    </SlideOver>
  );
}
