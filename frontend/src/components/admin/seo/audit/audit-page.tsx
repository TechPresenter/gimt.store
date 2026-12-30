'use client';

import { ArrowDown, ArrowUp, CalendarClock, Radar, SlidersHorizontal, Square } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useConfirm } from '@/components/admin/kit/confirm';
import { ExportButton } from '@/components/admin/kit/export-button';
import { PageHeader } from '@/components/admin/kit/page-header';
import { usePanel } from '@/components/admin/kit/slide-over';
import { Loaded } from '@/components/admin/kit/states';
import { useToast } from '@/components/providers/toast';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Select } from '@/components/ui/input';
import { adminApi } from '@/lib/admin/api';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { errorMessage } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { dateTime, number, plural } from '@/lib/format';
import type { SeoAudit, SeoAuditSettings, SeoAuditSummary } from '@/types/seo';
import { ScoreRing, SEVERITY, useCanEditSeo, useView, ViewNav } from '../shared';
import { PageList } from './page-list';
import { ProblemList } from './problem-list';
import { SettingsPanel } from './settings-panel';
import { useCheckProgress } from './use-check';

const VIEWS = [
  { value: 'problems', label: 'Problems' },
  { value: 'pages', label: 'Pages' },
];

export function AuditPage() {
  const audits = useAdminData<SeoAuditSummary[], { settings: SeoAuditSettings }>('/seo/audits');
  return <Loaded of={audits}>{(list) => <AuditSection key={list[0]?.id ?? 0} audits={list} settings={audits.meta!.settings} reload={audits.reloadQuietly} />}</Loaded>;
}

function AuditSection({ audits, settings: saved, reload }: { audits: SeoAuditSummary[]; settings: SeoAuditSettings; reload: () => void }) {
  const [settings, setSettings] = useState(saved);
  const canEdit = useCanEditSeo();
  const toast = useToast();
  const confirm = useConfirm();
  const panel = usePanel<SeoAuditSettings>();
  const [starting, setStarting] = useState(false);
  const wanted = Number(useSearchParams().get('check'));
  const { audit: running, problem, follow } = useCheckProgress(audits.find((audit) => audit.is_running) ?? null, (audit) => {
    if (audit.status === 'finished') toast.success(`The check is complete: ${audit.score ?? 0} of 100 points`);
    reload();
  });
  const isRunning = !!running?.is_running;
  const complete = audits.filter((audit) => !audit.is_running && audit.score !== null);
  const shown = complete.find((audit) => audit.id === wanted) ?? complete[0];
  const failed = !isRunning && audits[0]?.status === 'failed' ? audits[0] : null;

  async function start() {
    setStarting(true);
    try {
      follow(await adminApi.post<SeoAuditSummary>('/seo/audits', { max_pages: settings.max_pages }));
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setStarting(false);
    }
  }

  async function stop(audit: SeoAuditSummary) {
    const text = 'What was read so far stays and is shown as an incomplete check.';
    if (await confirm({ title: 'Stop this check?', text, confirmLabel: 'Stop the check', run: () => adminApi.post(`/seo/audits/${audit.id}/stop`) })) reload();
  }

  const startButton = canEdit && (
    <Button icon={<Radar size={17} />} loading={starting} disabled={isRunning} onClick={() => void start()}>
      {complete.length || failed ? 'Check again' : 'Check the shop now'}
    </Button>
  );

  return (
    <>
      <PageHeader
        title="Site audit"
        actions={
          <>
            <Button variant="outline" icon={<SlidersHorizontal size={16} />} onClick={() => panel.show(settings)}>
              Options
            </Button>
            {startButton}
          </>
        }
      />
      {running && isRunning && <Progress audit={running} problem={problem} onStop={canEdit ? () => void stop(running) : undefined} />}
      {failed && (
        <Alert tone="error" title="The last check failed" className="mb-4">
          {failed.message}
        </Alert>
      )}
      {shown ? (
        <Result audit={shown} checks={complete} />
      ) : (
        !isRunning &&
        !failed && (
          <Card>
            <EmptyState
              icon={<Radar />}
              title="The shop was not checked yet"
              text={`The check reads the sitemap and follows the links of this shop only, up to ${number(settings.max_pages)} pages and slowly enough not to disturb customers. You can leave this page while it runs.`}
              action={startButton}
            />
          </Card>
        )
      )}
      <SettingsPanel key={panel.key} open={panel.open} onClose={panel.close} settings={settings} onSaved={setSettings} />
    </>
  );
}

function Progress({ audit, problem, onStop }: { audit: SeoAuditSummary; problem: string | null; onStop?: () => void }) {
  const all = Math.min(audit.max_pages, audit.pages_done + audit.pages_waiting) || 1;
  const percent = audit.status === 'images' ? 100 : Math.min(99, Math.round((audit.pages_done / all) * 100));
  const text = audit.status === 'images' ? 'Looking at the pictures' : `${number(audit.pages_done)} of ${number(all)} pages read`;
  return (
    <Card className="mb-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <span aria-hidden className="flex size-11 items-center justify-center rounded-full bg-brand-50 text-brand-600">
          <Radar size={22} className="motion-safe:animate-spin [animation-duration:3s]" />
        </span>
        <div className="min-w-0 flex-1 basis-56">
          <p className="font-semibold text-ink-900">The check is running</p>
          <p role="status" className="text-[13px] text-ink-500">
            {text}. New links are added on the way, so the total can still grow.
          </p>
          <div role="progressbar" aria-label="Progress of the check" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} className="mt-2 h-2 overflow-hidden rounded-full bg-brand-50">
            <div className="h-full rounded-full bg-brand-600 transition-[width] duration-500" style={{ width: `${percent}%` }} />
          </div>
        </div>
        {onStop && (
          <Button variant="outline" size="sm" icon={<Square size={14} />} onClick={onStop}>
            Stop
          </Button>
        )}
      </div>
      {problem && (
        <Alert tone="warning" className="mt-4">
          {problem} The check tries again by itself.
        </Alert>
      )}
    </Card>
  );
}

function Result({ audit: { id }, checks }: { audit: SeoAuditSummary; checks: SeoAuditSummary[] }) {
  const audit = useAdminData<SeoAudit>(`/seo/audits/${id}`);
  const view = useView(VIEWS);
  return (
    <Loaded of={audit}>
      {(data) => (
        <>
          <Summary audit={data} checks={checks} />
          {data.has_details ? (
            <>
              <ViewNav label="Results of the check" base="/admin/seo/audit" views={VIEWS} active={view} query={id === checks[0]?.id ? '' : `?check=${id}`} />
              {view === 'pages' ? <PageList key={id} audit={data} /> : <ProblemList key={id} audit={data} />}
            </>
          ) : (
            <Card>
              <EmptyState compact icon={<CalendarClock />} title="Only the totals are left" text="Pages and problems are kept for the newest checks. Choose a newer one above, or check again." />
            </Card>
          )}
        </>
      )}
    </Loaded>
  );
}

function Summary({ audit, checks }: { audit: SeoAudit; checks: SeoAuditSummary[] }) {
  const { before } = audit;
  return (
    <Card className="mb-4">
      <div className="flex flex-wrap items-center gap-x-8 gap-y-5">
        <div className="flex items-center gap-4">
          <ScoreRing score={audit.score ?? 0} size={104} />
          <div>
            <p className="font-semibold text-ink-900">Health score</p>
            {before?.score != null && audit.score !== null && <Change value={audit.score - before.score} />}
            <p className="mt-0.5 text-[13px] text-ink-500">{plural(audit.pages_done, 'page')} read</p>
          </div>
        </div>
        <dl className="grid flex-1 basis-full grid-cols-2 gap-x-6 gap-y-4 sm:basis-80 sm:grid-cols-4">
          {(['high', 'medium', 'low'] as const).map((severity) => (
            <Figure key={severity} label={SEVERITY[severity].label} value={audit[severity]} change={before && audit[severity] - before[severity]} color={{ high: 'bg-rose', medium: 'bg-star', low: 'bg-(--chart-8)' }[severity]} />
          ))}
          <Figure label="Searchable" value={audit.indexable} color="bg-mint" />
        </dl>
        <div className="flex w-full flex-wrap items-center gap-2.5 xl:w-auto">
          <Select
            aria-label="Check"
            value={String(audit.id)}
            className="min-w-56 max-sm:w-full"
            options={checks.map((entry) => ({ value: String(entry.id), label: `${dateTime(entry.created_at)}: ${entry.score} points${entry.status === 'finished' ? '' : ' (stopped)'}` }))}
            onChange={(e) => history.replaceState(null, '', location.pathname + (e.target.value === String(checks[0]?.id) ? '' : `?check=${e.target.value}`))}
          />
          <ExportButton name="site-check-problems" label="Problems as CSV" path={`/seo/audits/${audit.id}/issues`} query={{ format: 'csv' }} />
        </div>
      </div>
      {!audit.sitemap.ok && (
        <Alert tone="error" className="mt-4">
          The sitemap could not be read. Only pages that are linked from other pages were checked.
        </Alert>
      )}
      {audit.message && (
        <Alert tone="warning" className="mt-4">
          {audit.message}
        </Alert>
      )}
    </Card>
  );
}

function Figure({ label, value, change, color }: { label: string; value: number; change?: number | null; color: string }) {
  return (
    <div>
      <dt className="flex items-center gap-1.5 text-[13px] text-ink-600">
        <span aria-hidden className={cn('size-2 shrink-0 rounded-full', color)} /> {label}
      </dt>
      <dd className="mt-0.5 text-xl leading-tight font-extrabold text-ink-950">
        {number(value)}
        {!!change && <span className="ml-1.5 text-[13px] font-medium text-ink-500">{change > 0 ? `+${number(change)}` : number(change)}</span>}
      </dd>
    </div>
  );
}

function Change({ value }: { value: number }) {
  if (!value) return <p className="text-[13px] text-ink-500">Same as before</p>;
  const Icon = value > 0 ? ArrowUp : ArrowDown;
  return (
    <p className={cn('flex items-center gap-1 text-[13px] font-semibold', value > 0 ? 'text-mint-ink' : 'text-rose')}>
      <Icon size={14} aria-hidden /> {plural(Math.abs(value), 'point')} {value > 0 ? 'better' : 'worse'}
    </p>
  );
}
