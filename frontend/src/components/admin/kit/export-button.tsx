'use client';

import { Download } from 'lucide-react';
import { useState } from 'react';
import { useToast } from '@/components/providers/toast';
import { Button } from '@/components/ui/button';
import { adminApi } from '@/lib/admin/api';
import { fetchAll, saveCsv, type CsvColumn } from '@/lib/admin/csv';
import { today } from '@/lib/admin/dates';
import { errorMessage } from '@/lib/api-client';
import type { Query } from '@/lib/query';

type ExportButtonProps<Row> = {
  /** Without dates and extension: "orders" becomes orders-2026-12-27.csv, or orders-2026-11-01-to-2026-11-30.csv for a period. */
  name: string;
  label?: string;
  /** What the file holds, for screen readers, where several buttons have the same label. */
  about?: string;
  size?: 'sm' | 'md';
  className?: string;
} & (
  | { /** Address that answers with CSV: "/products/export", or "/reports/sales" with query { format: 'csv' }. */ path: string; query?: Query; list?: undefined; columns?: undefined }
  | { /** Or a list: every page with the current filters is written with these columns. */ list: { path: string; query: Query }; columns: CsvColumn<Row>[]; path?: undefined; query?: undefined }
);

export function ExportButton<Row>({ name, label = 'Export CSV', about, size = 'md', className, path, query, list, columns }: ExportButtonProps<Row>) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  async function run() {
    setBusy(true);
    const { from, to } = query ?? list?.query ?? {};
    const filename = `${name}-${from && to ? (from === to ? from : `${from}-to-${to}`) : today()}.csv`;
    try {
      if (path !== undefined) await adminApi.download(path, filename, query);
      else saveCsv(filename, columns, await fetchAll<Row>(list.path, list.query));
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button variant="outline" aria-label={about && `${label}: ${about}`} size={size} loading={busy} icon={<Download size={16} />} onClick={() => void run()} className={className}>
      {label}
    </Button>
  );
}
