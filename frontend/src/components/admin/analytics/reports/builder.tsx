'use client';

import { Copy, CopyPlus, Ellipsis, PenLine, RotateCcw, Save, SlidersHorizontal, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ExportButton } from '@/components/admin/kit/export-button';
import { PageHeader } from '@/components/admin/kit/page-header';
import { TonePill } from '@/components/admin/kit/status-pill';
import { useToast } from '@/components/providers/toast';
import { Button, buttonClass } from '@/components/ui/button';
import { Dropdown, type MenuItem } from '@/components/ui/dropdown';
import { adminApi } from '@/lib/admin/api';
import { rangeText } from '@/lib/admin/dates';
import { useAdmin } from '@/lib/admin/session';
import type { useAdminData } from '@/lib/admin/use-admin-data';
import { useSubmit } from '@/lib/use-api';
import { cn } from '@/lib/cn';
import type { ReportConfig, SavedReport } from '@/types/analytics';
import { Toolbar } from '../shared/toolbar';
import { previousOf, type Traffic } from '../shared/use-traffic';
import { isSame, isTime, rangeOf, repaired, reportHref, splitText, toParams } from './config';
import { Controls } from './controls';
import { Result } from './result';
import { SaveDialog, useDeleteReport, type Task } from './save';

interface BuilderProps {
  config: ReportConfig;
  /** The saved report this one began with. */
  id: number | null;
  saved: ReturnType<typeof useAdminData<SavedReport[]>>;
}

const LIBRARY = '/admin/analytics/reports';
/** The server gives no more at once. */
const MOST_ROWS = 500;

export function Builder({ config, id, saved }: BuilderProps) {
  const canEdit = useAdmin().can('analytics', 'edit');
  const router = useRouter();
  const toast = useToast();
  const remove = useDeleteReport();
  const [dialog, setDialog] = useState<{ task: Task; open: boolean; key: number }>({ task: 'save', open: false, key: 0 });
  const [showsControls, setShowsControls] = useState(false);

  const report = saved.data?.find((one) => one.id === id) ?? null;
  const original = report && repaired(report.config);
  // Until the list is here nobody knows the name, and "Save" would make a second one.
  const isWaiting = !!id && !saved.data;
  const isChanged = !!original && !isSame(original, config);
  const change = (next: Partial<ReportConfig>) => history.replaceState(null, '', `${LIBRARY}?${toParams(repaired({ ...config, ...next }), id)}`);
  const traffic = trafficOf(config, change);

  const update = useSubmit(
    () => adminApi.put<SavedReport>(`/analytics/reports/${id}`, { name: report?.name, config }),
    () => {
      toast.success('Report saved');
      saved.reload();
    },
  );
  const ask = (task: Task) => setDialog(({ key }) => ({ task, open: true, key: key + 1 }));
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(location.href);
      toast.success('Link copied. It shows this report to everybody who may see the statistics.');
    } catch {
      toast.error('Your browser blocked copying. Copy the address at the top of the window.');
    }
  }

  async function removeReport(one: SavedReport) {
    if (!(await remove(one))) return;
    saved.reload();
    router.push(LIBRARY);
  }

  const menu: MenuItem[] = [{ label: 'Copy link', icon: <Copy size={16} />, onSelect: () => void copyLink() }];
  if (report && original && isChanged) menu.push({ label: 'Undo the changes', icon: <RotateCcw size={16} />, onSelect: () => change(original) });
  if (report && canEdit) {
    menu.push(
      { label: 'Save as a copy', icon: <CopyPlus size={16} />, onSelect: () => ask('copy') },
      { label: 'Rename', icon: <PenLine size={16} />, onSelect: () => ask('rename') },
      { label: 'Delete', icon: <Trash2 size={16} />, danger: true, onSelect: () => void removeReport(report) },
    );
  }

  return (
    <>
      <PageHeader
        title={report?.name ?? (isWaiting ? 'Saved report' : 'New report')}
        description={`Split by ${splitText(config).toLowerCase()}${report?.created_by ? `. Saved by ${report.created_by}` : ''}`}
        crumbs={[{ label: 'Custom reports', href: LIBRARY }]}
        badge={isChanged && <TonePill tone="amber">Changes not saved</TonePill>}
        actions={
          <>
            <Dropdown label="More" trigger={<Ellipsis size={18} aria-hidden />} triggerClass={buttonClass({ variant: 'outline' }, 'px-3!')} align="end" items={menu} />
            <ExportButton name={`report-${config.by}`} path="/analytics/report" query={{ ...traffic.query, by: config.by, then: config.then, sort: isTime(config.by) ? 'label' : config.sort, metrics: config.metrics.join(','), limit: MOST_ROWS, format: 'csv' }} />
            {canEdit &&
              (report ? (
                <Button icon={<Save size={16} />} disabled={!isChanged} loading={update.pending} onClick={() => void update.run()}>
                  Save changes
                </Button>
              ) : (
                <Button icon={<Save size={16} />} disabled={isWaiting} onClick={() => ask('save')}>
                  Save
                </Button>
              ))}
          </>
        }
      />
      {update.error && (
        <p role="alert" className="mb-4 text-sm font-medium text-rose">
          {update.error.message}
        </p>
      )}
      <Toolbar traffic={traffic} />
      <Button variant="outline" full className="mb-4 lg:hidden" icon={<SlidersHorizontal size={16} />} aria-expanded={showsControls} aria-controls="report-controls" onClick={() => setShowsControls(!showsControls)}>
        {showsControls ? 'Close the set-up' : 'Set up the report'}
      </Button>
      <div className="grid items-start gap-4 lg:grid-cols-[17.5rem_minmax(0,1fr)]">
        <div id="report-controls" className={cn('min-w-0 lg:sticky lg:top-20', !showsControls && 'max-lg:hidden')}>
          <Controls config={config} onChange={change} />
        </div>
        <Result config={config} traffic={traffic} onSort={(sort) => change({ sort })} />
      </div>
      <SaveDialog
        key={dialog.key}
        task={dialog.task}
        open={dialog.open}
        onClose={() => setDialog((current) => ({ ...current, open: false }))}
        config={config}
        report={report}
        onSaved={(result) => {
          saved.reload();
          if (dialog.task !== 'rename') router.replace(reportHref(config, undefined, result.id));
        }}
      />
    </>
  );
}

/** Period and filters of the report in the shape that the toolbar and the names of rows understand. */
function trafficOf(config: ReportConfig, change: (next: Partial<ReportConfig>) => void): Traffic {
  const { filters, period } = config;
  const range = rangeOf(config);
  const previous = previousOf(range);
  return {
    range,
    preset: typeof period === 'string' ? (period as Traffic['preset']) : undefined,
    previous,
    compareLabel: rangeText(previous),
    filters,
    query: { ...range, ...filters },
    setRange: (next, preset) => change({ period: preset ?? next }),
    setFilter: (name, value) => change({ filters: { ...filters, [name]: value } }),
    clearFilters: () => change({ filters: {} }),
  };
}
