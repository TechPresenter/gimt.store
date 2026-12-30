'use client';

import { ReceiptIndianRupee } from 'lucide-react';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { DataTable, useIsPhone, type AdminColumn } from '@/components/admin/kit/data-table';
import { StatCard, StatRow } from '@/components/admin/kit/stat-card';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { useAdmin } from '@/lib/admin/session';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { inr, percent } from '@/lib/format';
import type { AdminSettings, TaxReport as Report } from '@/types/admin';
import { Stacked } from '../shared';
import { ReportPage } from './report-page';

type Row = Report['rows'][number];
interface RateRow extends Omit<Row, 'hsn_code'> {
  hsn_codes: number;
}

const money = (key: 'taxable' | 'cgst' | 'sgst' | 'igst' | 'total', header: string): AdminColumn<Pick<Row, typeof key>> => ({ key, header, align: 'right', className: 'tabular-nums', cell: (row) => (row[key] ? inr(row[key]) : <span className="text-ink-500">–</span>) });
const AMOUNTS = [money('taxable', 'Taxable value'), money('cgst', 'CGST'), money('sgst', 'SGST'), money('igst', 'IGST'), money('total', 'With tax')];

const taxText = (row: Pick<Row, 'cgst' | 'sgst' | 'igst'>) =>
  [row.cgst && `CGST ${inr(row.cgst)}`, row.sgst && `SGST ${inr(row.sgst)}`, row.igst && `IGST ${inr(row.igst)}`].filter(Boolean).join(', ') || 'No GST';

/** Phones: the same figures in two lines per row, because a month has dozens of HSN codes. */
const phoneColumns = <R extends Pick<Row, 'taxable' | 'cgst' | 'sgst' | 'igst' | 'total'>>(title: (row: R) => string): AdminColumn<R>[] => [
  { key: 'title', header: 'Code and tax', phone: 'title', cell: (row) => <Stacked note={taxText(row)}><b className="font-semibold">{title(row)}</b></Stacked> },
  { key: 'total', header: 'With tax', phone: 'aside', cell: (row) => <span className="block text-right"><Stacked note={`${inr(row.taxable)} taxable`}><b className="font-semibold">{inr(row.total)}</b></Stacked></span> },
];
const rateName = (rate: number) => (rate ? percent(rate, 2) : 'Nil (0%)');

/** One line per rate, as in table 7 and 12 of the GST return. */
function byRate(rows: Row[]): RateRow[] {
  const rates = new Map<number, RateRow>();
  for (const row of rows) {
    const sum = rates.get(row.gst_rate) ?? { gst_rate: row.gst_rate, taxable: 0, cgst: 0, sgst: 0, igst: 0, total: 0, hsn_codes: 0 };
    for (const key of ['taxable', 'cgst', 'sgst', 'igst', 'total'] as const) sum[key] = Math.round((sum[key] + row[key]) * 100) / 100;
    sum.hsn_codes += 1;
    rates.set(row.gst_rate, sum);
  }
  return [...rates.values()].sort((a, b) => a.gst_rate - b.gst_rate);
}

export function TaxReport() {
  const { can } = useAdmin();
  const isPhone = useIsPhone();
  const { data: settings } = useAdminData<AdminSettings>(can('settings') ? '/settings' : null);
  const seller = settings?.seller;
  return (
    <ReportPage<Report> title="GST report" path="/reports/tax" file="gst">
      {({ data }) => (
        <>
          {seller && (!seller.gstin || !seller.state) && (
            <Alert
              tone="warning"
              title={seller.gstin ? 'The state of your business is missing' : 'No GSTIN is entered'}
              action={
                can('settings', 'edit') && (
                  <Button href="/admin/settings/orders#invoice" size="sm" variant="outline">
                    Open settings
                  </Button>
                )
              }
            >
              {seller.gstin ? '' : 'Your bills do not show GST. '}Without your state every parcel counts as a sale to another state (IGST).
            </Alert>
          )}
          <StatRow columns={3}>
            <StatCard label="Taxable value" value={inr(Math.round(data.total_taxable))} />
            <StatCard label="GST" value={inr(Math.round(data.total_tax))} help="Included in your prices" />
            <StatCard label="Sales with GST" value={inr(Math.round(data.total_taxable + data.total_tax))} />
          </StatRow>
          <ChartCard title="By GST rate" help="Please check the figures with your accountant before you file a return." flush>
            <DataTable
              caption="GST by rate"
              rows={byRate(data.rows)}
              rowKey={(row) => row.gst_rate}
              columns={isPhone ? phoneColumns<RateRow>((row) => rateName(row.gst_rate)) : [{ key: 'rate', header: 'Rate', cell: (row) => <b className="font-semibold">{rateName(row.gst_rate)}</b> }, ...AMOUNTS]}
              empty={<EmptyState compact icon={<ReceiptIndianRupee />} title="No sales in this period" />}
            />
          </ChartCard>
          <ChartCard title="By HSN code" help="For the HSN summary of GSTR-1" flush>
            <DataTable
              caption="GST by HSN code"
              rows={data.rows}
              rowKey={(row) => `${row.hsn_code}-${row.gst_rate}`}
              columns={
                isPhone
                  ? phoneColumns<Row>((row) => `${row.hsn_code ?? 'No HSN code'}, ${percent(row.gst_rate, 2)}`)
                  : [
                      { key: 'hsn', header: 'HSN', cell: (row) => <span className="font-medium">{row.hsn_code ?? 'No HSN code'}</span> },
                      { key: 'rate', header: 'Rate', align: 'right', cell: (row) => percent(row.gst_rate, 2) },
                      ...AMOUNTS,
                    ]
              }
              empty={<EmptyState compact icon={<ReceiptIndianRupee />} title="No sales in this period" />}
            />
          </ChartCard>
        </>
      )}
    </ReportPage>
  );
}
