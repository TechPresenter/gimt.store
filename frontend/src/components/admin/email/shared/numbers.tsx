'use client';

import { StatCard, StatRow } from '@/components/admin/kit/stat-card';
import { inr, number, percent, plural } from '@/lib/format';
import type { MailLink, MailNumbers } from '@/types/email';

/** "42%" of the mails that arrived; a dash while there are none. */
export const rate = (part: number, whole: number) => (whole ? percent((part / whole) * 100, part / whole < 0.1 ? 1 : 0) : '–');

/** The four numbers every mail is judged by. */
export function MailCards({ mails, sentNote }: { mails: MailNumbers; sentNote?: string }) {
  return (
    <StatRow>
      <StatCard label="Delivered" value={number(mails.delivered)} note={mails.failed ? `${number(mails.failed)} could not be delivered` : (sentNote ?? `of ${plural(mails.queued, 'mail')} written`)} />
      <StatCard label="Opened" value={rate(mails.opened, mails.delivered)} note={`about ${plural(mails.opened, 'reader')}`} />
      <StatCard label="Clicked" value={rate(mails.clicked, mails.delivered)} note={`${plural(mails.clicked, 'person', 'people')} · ${number(mails.unsubscribed)} unsubscribed`} />
      <StatCard label="Sales from mails" value={inr(mails.revenue)} note={plural(mails.orders, 'order')} />
    </StatRow>
  );
}

export const OPENED_HINT = 'Opened is an estimate: some mail programs load pictures for the reader, others never do. Clicks and sales are exact.';

/** Most clicked links, without the address of the shop itself. */
export function LinkList({ links }: { links: MailLink[] }) {
  const most = Math.max(...links.map((link) => link.clicks), 1);
  return (
    <ol className="grid gap-2.5">
      {links.map((link) => (
        <li key={`${link.step_id} ${link.url}`} className="text-sm">
          <span className="flex justify-between gap-3">
            <span className="min-w-0 truncate text-ink-900" title={link.url}>{link.url.replace(/^https?:\/\/[^/]+(?=\/.)/, '').replace(/^https?:\/\//, '')}</span>
            <span className="shrink-0 font-semibold text-ink-900">{plural(link.clicks, 'click')}</span>
          </span>
          <span aria-hidden className="mt-1 block h-1.5 rounded-full bg-brand-50"><span className="block h-full rounded-full bg-brand-600" style={{ width: `${(link.clicks / most) * 100}%` }} /></span>
        </li>
      ))}
    </ol>
  );
}
