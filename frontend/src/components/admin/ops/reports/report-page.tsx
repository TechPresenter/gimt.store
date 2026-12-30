'use client';

import type { ReactNode } from 'react';
import { DatePills } from '@/components/admin/kit/date-range-picker';
import { ExportButton } from '@/components/admin/kit/export-button';
import { PageHeader } from '@/components/admin/kit/page-header';
import { ErrorState } from '@/components/admin/kit/states';
import { Alert } from '@/components/ui/alert';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import type { DateRange } from '@/lib/admin/dates';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { usePeriod } from '@/lib/admin/use-period';
import { cn } from '@/lib/cn';
import { date, inr } from '@/lib/format';

export interface ReportView<T> {
  data: T;
  range: DateRange;
  reload: () => void;
}

interface ReportPageProps<T> {
  title: string;
  path: string;
  /** Name of the CSV file, and what the button says. */
  file: string;
  exportLabel?: string;
  children: (report: ReportView<T>) => ReactNode;
}

/** Heading, period in the URL, CSV download and loading states of every report. */
export function ReportPage<T extends object>({ title, path, file, exportLabel, children }: ReportPageProps<T>) {
  const { range, preset, setRange } = usePeriod();
  const { data, error, loading, reload } = useAdminData<T>(path, { ...range });

  return (
    <>
      <PageHeader
        title={title}
        actions={<ExportButton name={file} label={exportLabel} path={path} query={{ ...range, format: 'csv' }} />}
      />
      <DatePills value={range} preset={preset} onChange={setRange} className="mb-4" />
      {error ? (
        <Card>
          <ErrorState message={error.message} onRetry={reload} />
        </Card>
      ) : !data ? (
        <div role="status" aria-label={`Loading ${title}`} className="grid gap-4">
          <Skeleton className="h-28 rounded-2xl" />
          <Skeleton className="h-96 rounded-2xl" />
        </div>
      ) : (
        <div aria-busy={loading} className={cn('grid gap-4 transition-opacity', loading && 'opacity-60')}>
          {'refunded_later' in data && Number(data.refunded_later) > 0 && (
            <Alert>Refunds count in the period of the order. These figures include {inr(Number(data.refunded_later))} that you refunded after {date(range.to)}, so they were higher before.</Alert>
          )}
          {children({ data, range, reload })}
        </div>
      )}
    </>
  );
}
