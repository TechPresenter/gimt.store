'use client';

import { ExternalLink, Link as LinkIcon, QrCode } from 'lucide-react';
import { useId, useState } from 'react';
import { FIXED } from '@/components/admin/design/controls/links';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { toPath } from '@/components/admin/seo/shared';
import { CopyButton } from '@/components/ui/copy-button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/cn';
import { LinkQr } from './link-qr';

/** Words the statistics know, so that the visits are counted under the right channel. */
const PLACES = [
  { label: 'WhatsApp', source: 'whatsapp', medium: 'chat' },
  { label: 'Instagram', source: 'instagram', medium: 'social' },
  { label: 'Facebook', source: 'facebook', medium: 'social' },
  { label: 'YouTube', source: 'youtube', medium: 'social' },
  { label: 'E-mail', source: 'newsletter', medium: 'email' },
  { label: 'Flyer or poster', source: 'flyer', medium: 'print' },
];
const MEDIUMS = ['chat', 'social', 'email', 'print', 'sms', 'referral', 'cpc'];

/** "Diwali Sale 2027" → "diwali-sale-2027": the same words always look the same in the statistics. */
const tidy = (text: string) => text.trim().toLowerCase().replace(/\s+/g, '-');

function build(page: string, tags: Record<'utm_source' | 'utm_medium' | 'utm_campaign', string>): { link: string } | { problem: string } | null {
  const path = toPath(page);
  if (!path.startsWith('/') || path.startsWith('//')) return { problem: 'Enter a page of your shop, such as /offers' };
  if (!tags.utm_source || !tags.utm_campaign) return null;
  const url = new URL(path, location.origin);
  for (const [name, value] of Object.entries(tags)) if (value) url.searchParams.set(name, value);
  return { link: url.href };
}

/** Marks a link of the shop with a source and a campaign. Works in the browser alone; nothing is saved. */
export function LinkBuilder({ isPublic }: { isPublic: boolean }) {
  const id = useId();
  const [page, setPage] = useState('/');
  const [source, setSource] = useState('');
  const [medium, setMedium] = useState('');
  const [campaign, setCampaign] = useState('');
  const [hasQr, setHasQr] = useState(false);
  const result = build(page, { utm_source: tidy(source), utm_medium: tidy(medium), utm_campaign: tidy(campaign) });
  const link = result && 'link' in result ? result.link : null;
  const problem = result && 'problem' in result ? result.problem : null;

  return (
    <ChartCard title="Link for a campaign" icon={<LinkIcon />} help="Share this link instead of the plain address, and the statistics show how many visits and orders that one message, post or flyer brought.">
      <div role="group" aria-label="Where will you share it?" className="flex flex-wrap items-center gap-2">
        <span className="mr-1 text-[13px] font-semibold text-ink-900">Where will you share it?</span>
        {PLACES.map((place) => {
          const on = place.source === tidy(source) && place.medium === tidy(medium);
          return (
            <button
              key={place.source}
              type="button"
              aria-pressed={on}
              onClick={() => {
                setSource(place.source);
                setMedium(place.medium);
                if (place.medium === 'print') setHasQr(true);
              }}
              className={cn('min-h-9 rounded-full border px-3.5 text-[13px] font-semibold transition-colors', on ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-line text-ink-900 hover:border-brand-300 hover:text-brand-700')}
            >
              {place.label}
            </button>
          );
        })}
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Field label="Page of the shop" error={problem} hint="Paste its address, or choose one" required>
          <Input value={page} onChange={(e) => setPage(e.target.value)} list={`${id}-pages`} placeholder="/offers" spellCheck={false} autoCapitalize="none" />
        </Field>
        <Field label="Source" hint="Who shows the link" required>
          <Input value={source} onChange={(e) => setSource(e.target.value)} placeholder="whatsapp" maxLength={80} spellCheck={false} autoCapitalize="none" />
        </Field>
        <Field label="Medium" hint="Kind of place">
          <Input value={medium} onChange={(e) => setMedium(e.target.value)} list={`${id}-mediums`} placeholder="chat" maxLength={80} spellCheck={false} autoCapitalize="none" />
        </Field>
        <Field label="Name of the campaign" hint="How you will find it in the statistics" required>
          <Input value={campaign} onChange={(e) => setCampaign(e.target.value)} placeholder="diwali-sale" maxLength={80} spellCheck={false} />
        </Field>
      </div>
      <datalist id={`${id}-pages`}>
        {FIXED.map(([path, name]) => (
          <option key={path} value={path}>
            {name}
          </option>
        ))}
      </datalist>
      <datalist id={`${id}-mediums`}>
        {MEDIUMS.map((word) => (
          <option key={word} value={word} />
        ))}
      </datalist>

      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl bg-soft px-4 py-3">
        <output aria-label="Finished link" className={cn('min-w-0 flex-1 basis-60 text-sm break-all', link ? 'font-medium text-ink-950' : 'text-ink-600')}>
          {link ?? 'The finished link appears here once page, source and name are filled in.'}
        </output>
        {link && (
          <span className="flex flex-wrap items-center gap-1">
            <CopyButton text={link} label="Copy link" />
            <button type="button" aria-expanded={hasQr} onClick={() => setHasQr(!hasQr)} className="inline-flex min-h-8 items-center gap-1.5 rounded-lg px-2 text-[13px] font-semibold text-brand-700 hover:bg-brand-50">
              <QrCode size={15} aria-hidden /> {hasQr ? 'Hide QR code' : 'QR code'}
            </button>
            <a href={link} target="_blank" rel="noreferrer" className="inline-flex min-h-8 items-center gap-1.5 rounded-lg px-2 text-[13px] font-semibold text-brand-700 hover:bg-brand-50">
              <ExternalLink size={15} aria-hidden /> Try it<span className="sr-only"> (opens in a new tab)</span>
            </a>
          </span>
        )}
      </div>
      {link && hasQr && <LinkQr link={link} name={tidy(campaign)} />}
      {!isPublic && <p className="mt-2.5 text-[13px] text-ink-600">The shop runs on your own computer, so this link works only there. Make the links you want to share when the shop runs on its domain.</p>}
    </ChartCard>
  );
}
