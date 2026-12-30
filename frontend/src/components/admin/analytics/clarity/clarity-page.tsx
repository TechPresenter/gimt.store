'use client';

import { ExternalLink, Flame, LayoutDashboard, ListVideo, RefreshCw, ScanEye, Settings2, Table2, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { DateRangePicker } from '@/components/admin/kit/date-range-picker';
import { PageHeader } from '@/components/admin/kit/page-header';
import { Loaded } from '@/components/admin/kit/states';
import { TonePill } from '@/components/admin/kit/status-pill';
import { ViewSwitch } from '@/components/admin/kit/view-switch';
import { useToast } from '@/components/providers/toast';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { adminApi } from '@/lib/admin/api';
import { timeAgo } from '@/lib/admin/dates';
import { useAdmin } from '@/lib/admin/session';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { errorMessage } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { dateTime, plural } from '@/lib/format';
import type { ClarityFetched, ClarityLinks, ClarityReport, ClarityState } from '@/types/clarity';
import { usePart } from '../shared/use-part';
import { useTraffic } from '../shared/use-traffic';
import { PageList } from './page-list';
import { Report } from './report';
import { Setup } from './setup';
import { Intro, Waiting } from './waiting';

const VIEWS = ['numbers', 'pages', 'setup'] as const;
const VIEWS_AT_FIRST = ['numbers', 'setup'] as const;

export function ClarityPage() {
  const { range, setRange } = useTraffic();
  const report = useAdminData<ClarityReport>('/analytics/clarity', { ...range });
  const state = report.data?.state;
  const hasNumbers = !!state?.first_day;
  const [view, show] = usePart<(typeof VIEWS)[number]>(hasNumbers ? VIEWS : VIEWS_AT_FIRST);

  return (
    <>
      <PageHeader
        title="Microsoft Clarity"
        badge={state && <StatePill state={state} />}
        actions={
          state && (
            <>
              {state.connection.source !== 'none' && <FetchButton state={state} onDone={report.reload} />}
              {report.data?.links && (
                <Button variant="outline" href={report.data.links.dashboard} target="_blank" iconRight={<ExternalLink size={15} />}>
                  Open Clarity
                </Button>
              )}
            </>
          )
        }
      />
      <Loaded of={report}>
        {(data) => (
          <>
            <Notes state={data.state} onSetup={() => show('setup')} isSetup={view === 'setup'} />
            <div className="mb-4 flex flex-wrap items-center gap-2.5">
              <ViewSwitch
                label="Part of the page"
                value={view}
                onChange={show}
                options={[
                  { value: 'numbers', label: 'Numbers', icon: <ScanEye /> },
                  ...(hasNumbers ? [{ value: 'pages' as const, label: 'Pages', icon: <Table2 /> }] : []),
                  { value: 'setup', label: 'Connection', icon: <Settings2 /> },
                ]}
              />
              {view !== 'setup' && hasNumbers && <DateRangePicker look="compact" placement="bottom-start" value={range} onChange={(next) => next && setRange(next)} className="h-10!" />}
              {data.state.last_fetch?.ok && <p className="text-[13px] text-ink-500 sm:ml-auto">Fetched {timeAgo(data.state.last_fetch.at)}</p>}
            </div>
            <div className={cn('grid grid-cols-[minmax(0,1fr)] gap-4 transition-opacity', report.loading && 'opacity-60')}>
              {view === 'setup' ? (
                <Setup state={data.state} onChange={report.reload} />
              ) : data.state.connection.source === 'none' && !hasNumbers ? (
                <Intro state={data.state} onSetup={() => show('setup')} />
              ) : (
                <>
                  {data.links && <Shortcuts links={data.links} />}
                  {!hasNumbers ? <Waiting state={data.state} latest={data.latest} /> : view === 'pages' ? <PageList range={range} /> : <Report data={data} />}
                </>
              )}
            </div>
          </>
        )}
      </Loaded>
    </>
  );
}

function StatePill({ state }: { state: ClarityState }) {
  if (state.is_refused) return <TonePill tone="rose">Needs attention</TonePill>;
  if (state.connection.source === 'none') return <TonePill tone="gray">Not connected</TonePill>;
  return state.is_running ? <TonePill tone="mint">Connected</TonePill> : <TonePill tone="amber">Not in the shop yet</TonePill>;
}

/** What keeps numbers from arriving, one at a time. */
function Notes({ state, onSetup, isSetup }: { state: ClarityState; onSetup: () => void; isSetup: boolean }) {
  const setup = !isSetup && (
    <Button size="sm" variant="outline" onClick={onSetup}>
      Connection
    </Button>
  );
  if (state.is_refused) {
    return (
      <Alert tone="error" title="Clarity refuses the saved token" action={setup} className="mb-4">
        {state.last_fetch?.message ?? 'Make a new one in Clarity and enter it here.'}
      </Alert>
    );
  }
  if (state.connection.source === 'none') return null;
  if (state.last_fetch && !state.last_fetch.ok) {
    return (
      <Alert tone="warning" title="The last request to Clarity did not work" className="mb-4">
        {state.last_fetch.message} {state.next_fetch_at && `The shop tries again ${dateTime(state.next_fetch_at)}.`}
      </Alert>
    );
  }
  if (!state.project_id) {
    return (
      <Alert tone="warning" title="The project ID is missing" action={setup} className="mb-4">
        Without it the shop does not load Clarity, and there are no links to recordings and heatmaps.
      </Alert>
    );
  }
  if (!state.is_counting) {
    return (
      <Alert tone="warning" title="Google, Meta and Clarity statistics are switched off" className="mb-4" action={<Button size="sm" variant="outline" href="/admin/appearance/features">Open switches</Button>}>
        The shop does not load Clarity while this switch is off, so no new visits are recorded.
      </Alert>
    );
  }
  return null;
}

function FetchButton({ state, onDone }: { state: ClarityState; onDone: () => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  if (!useAdmin().can('analytics', 'edit')) return null;
  const { left } = state.calls;

  async function run() {
    setBusy(true);
    try {
      await adminApi.post<ClarityFetched>('/analytics/clarity/fetch');
      toast.success('The last 24 hours are here');
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
      onDone();
    }
  }
  return (
    <Button loading={busy} disabled={!left || state.is_refused} icon={<RefreshCw size={16} />} title={left ? `${plural(left, 'request')} left today` : `All requests of today are used. New ones from ${dateTime(state.calls.resets_at)}.`} onClick={() => void run()}>
      Fetch now
    </Button>
  );
}

/** Recordings and heatmaps can only be watched in Clarity itself. */
const Shortcuts = ({ links }: { links: ClarityLinks }) => (
  <ul aria-label="In Clarity" className="grid gap-3 sm:grid-cols-3 sm:gap-4">
    <Shortcut href={links.recordings} Icon={ListVideo} title="Session recordings" text="Watch visits like a film" />
    <Shortcut href={links.heatmaps} Icon={Flame} title="Heatmaps" text="Clicks, areas and scroll depth on every page" />
    <Shortcut href={links.dashboard} Icon={LayoutDashboard} title="Clarity dashboard" text="All filters, segments and summaries" />
  </ul>
);

const Shortcut = ({ href, Icon, title, text }: { href: string; Icon: LucideIcon; title: string; text: string }) => (
  <li>
    <a href={href} target="_blank" rel="noreferrer" className="group/go flex h-full items-center gap-3 rounded-panel border border-panel-line bg-surface px-4 py-3.5 shadow-card transition duration-150 hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-lift">
      <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[color-mix(in_srgb,var(--color-accent)_10%,var(--color-surface))] text-accent">
        <Icon size={20} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[14px] leading-tight font-semibold text-ink-950">{title}</span>
        <span className="mt-0.5 block text-[12.5px] leading-tight text-ink-500">{text}</span>
      </span>
      <ExternalLink size={15} aria-hidden className="shrink-0 text-ink-500 transition-colors group-hover/go:text-brand-700" />
      <span className="sr-only">(opens Clarity in a new tab)</span>
    </a>
  </li>
);
