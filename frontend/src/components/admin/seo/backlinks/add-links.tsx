'use client';

import { Globe, Pencil, RefreshCw, Users } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { Form, TextField } from '@/components/admin/kit/form';
import { TonePill } from '@/components/admin/kit/status-pill';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { adminApi } from '@/lib/admin/api';
import { timeAgo } from '@/lib/admin/dates';
import { useAdmin } from '@/lib/admin/session';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { useAdminForm } from '@/lib/admin/use-admin-form';
import { dateTime, plural } from '@/lib/format';
import type { SeoBacklink, SeoBacklinks, SeoBing } from '@/types/seo';
import { ImportCard } from './import-card';
import { linksFrom } from './names';
import { useSync } from './use-sync';

interface WayProps {
  overview: SeoBacklinks;
  onChange: () => void;
}

/** All ways by which links get onto the list: a file first, because it brings the most. */
export const AddLinks = (props: WayProps) => (
  <>
    <ImportCard isChecking={props.overview.is_checking} onChange={props.onChange} />
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2 xl:grid-cols-3">
      <BingWay {...props} />
      <VisitsWay {...props} />
      <HandWay {...props} />
    </div>
  </>
);

const Known = ({ links }: { links: number }) => links > 0 && <TonePill tone="mint">{plural(links, 'link')}</TonePill>;
const Buttons = ({ children }: { children: ReactNode }) => <div className="mt-auto flex flex-wrap items-center gap-2.5 pt-1">{children}</div>;

function BingWay({ overview, onChange }: WayProps) {
  const bing = useAdminData<SeoBing>('/seo/bing');
  const canSet = useAdmin().can('settings');
  const sync = useSync('bing', {
    before: bing.data?.sync,
    done: 'Bing has answered. The list is up to date.',
    onDone: () => {
      bing.reload();
      onChange();
    },
  });
  const state = bing.data;
  const isReady = !!state && state.connection.source !== 'none' && !!state.site;
  return (
    <ChartCard title="Bing" icon={<Globe />} description="Once a week, by itself" action={<Known links={linksFrom(overview, 'bing')} />}>
      <div className="flex flex-1 flex-col gap-3 text-sm">
        {bing.error ? <Alert tone="error">{bing.error.message}</Alert> : !state ? <Skeleton className="h-24 rounded-xl" /> : <BingText state={state} />}
        {state && (
          <Buttons>
            {isReady && (
              <Button variant="outline" icon={<RefreshCw size={16} />} loading={sync.busy} onClick={() => void sync.run()}>
                Ask Bing now
              </Button>
            )}
            {canSet && (
              <Button variant={isReady ? 'ghost' : 'outline'} href="/admin/settings/seo#bing">
                {isReady ? 'Connection' : state.connection.source === 'none' ? 'Connect Bing' : 'Check the connection'}
              </Button>
            )}
          </Buttons>
        )}
      </div>
    </ChartCard>
  );
}

function BingText({ state: { connection, site, found, sync } }: { state: SeoBing }) {
  if (connection.source === 'none') return <p>With a free key from Bing Webmaster Tools the shop fetches the links that Bing knows. The key takes two minutes and works for all websites of your account.</p>;
  if (!site) return <p>The key is saved, but the shop was not found in the Bing account yet. Check the connection to see what is missing.</p>;
  return (
    <>
      {sync.message ? (
        <Alert tone="warning" title="Bing is waiting">
          {sync.message} The next try is on {dateTime(sync.next_at)}.
        </Alert>
      ) : found === null ? (
        <p>Connected. The links are fetched for the first time within the next minutes.</p>
      ) : found === 0 ? (
        <p>
          <b className="font-semibold text-ink-950">Bing returned no link data.</b> That does not mean that nobody links to the shop: Bing often answers without data although its website shows links. You can export them there and import the file above.
        </p>
      ) : (
        <p>
          Connected. Bing named <b className="font-semibold text-ink-950">{plural(found, 'link')}</b> in its last answer.
        </p>
      )}
      {sync.done_at && <p className="text-[13px] text-ink-500">Last answer {timeAgo(sync.done_at)}</p>}
    </>
  );
}

function VisitsWay({ overview, onChange }: WayProps) {
  const sync = useSync('visits', { done: 'The visits were looked through. The list is up to date.', onDone: onChange });
  return (
    <ChartCard title="Your visitors" icon={<Users />} description="Every day, by itself" action={<Known links={linksFrom(overview, 'visits')} />}>
      <div className="flex flex-1 flex-col gap-3 text-sm">
        <p>When somebody follows a link to the shop, the website with the link joins the list. Search engines, social media and messengers are left out. Browsers often tell only the website and not the exact page.</p>
        <Buttons>
          {overview.visits_known ? (
            <Button variant="outline" icon={<RefreshCw size={16} />} loading={sync.busy} onClick={() => void sync.run()}>
              Look through the visits now
            </Button>
          ) : (
            <p className="text-[13px] text-ink-500">Starts with the visitor statistics, which are not set up yet.</p>
          )}
        </Buttons>
      </div>
    </ChartCard>
  );
}

const BLANK = { url: '', target: '' };

function HandWay({ overview, onChange }: WayProps) {
  // Every saved link starts an empty form.
  const [round, setRound] = useState(0);
  return (
    <ChartCard title="By hand" icon={<Pencil />} action={<Known links={linksFrom(overview, 'hand')} />} className="lg:max-xl:col-span-2">
      <HandForm
        key={round}
        onSaved={() => {
          setRound(round + 1);
          onChange();
        }}
      />
    </ChartCard>
  );
}

function HandForm({ onSaved }: { onSaved: () => void }) {
  const form = useAdminForm<typeof BLANK, SeoBacklink>({
    initial: BLANK,
    warnUnsaved: false,
    check: (values): Record<string, string> => (values.url.trim() ? {} : { url: 'Enter the address of the page with the link.' }),
    save: (values) => adminApi.post<SeoBacklink>('/seo/backlinks', { url: values.url.trim(), target: values.target.trim() }),
    savedMessage: 'The link is on the list',
    onSaved,
  });
  return (
    <Form form={form} className="flex flex-1 flex-col gap-4">
      <TextField form={form} name="url" label="Page with the link" type="url" inputMode="url" required maxLength={500} placeholder="https://www.example.com/best-books" />
      <TextField form={form} name="target" label="Page of the shop" maxLength={400} placeholder="/category/books-textbooks" hint="Leave it empty if you do not know it; the check finds out." />
      <Buttons>
        <Button type="submit" variant="outline" loading={form.saving}>
          Add this link
        </Button>
      </Buttons>
    </Form>
  );
}
