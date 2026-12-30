'use client';

import { CircleCheck, Download, FileSpreadsheet, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { DataTable } from '@/components/admin/kit/data-table';
import { PageHeader } from '@/components/admin/kit/page-header';
import { useToast } from '@/components/providers/toast';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { FileDrop } from '@/components/ui/file-drop';
import { adminApi } from '@/lib/admin/api';
import { ApiError, errorMessage } from '@/lib/api-client';
import { number, plural } from '@/lib/format';

interface ImportResult {
  created: number;
  updated: number;
  errors: { row: number; message: string }[];
}

const COLUMNS: [name: string, help: string][] = [
  ['sku', 'Your code. A known SKU updates that product, a new one adds a product.'],
  ['name', 'Name as customers see it.'],
  ['category', 'Web name of the exact category, as at the end of its address: school-books, pencil-pouches…'],
  ['mrp, price', 'Rupees with GST, without the ₹ sign.'],
  ['brand', 'Web name of the brand or publisher: ncert, camlin…'],
  ['isbn13, authors', 'For books. Separate several authors with |'],
  ['classes, exams, subjects', 'Web names separated with |'],
  ['stock_qty', 'Opening stock of new products. It is ignored for known products: change those under Inventory.'],
  ['status', 'draft, active or archived'],
];

export function ProductImport() {
  const toast = useToast();
  const [files, setFiles] = useState<File[]>([]);
  const [fileError, setFileError] = useState<string>();
  const [check, setCheck] = useState<ImportResult | null>(null);
  const [done, setDone] = useState<ImportResult | null>(null);
  const [busy, setBusy] = useState<'template' | 'check' | 'import' | null>(null);
  const file = files[0];

  async function run(step: 'check' | 'import') {
    if (!file) return setFileError('Choose the filled CSV file first.');
    setBusy(step);
    setFileError(undefined);
    try {
      const result = await adminApi.upload<ImportResult>('/products/import', { file, dry_run: step === 'check' });
      if (step === 'check') setCheck(result);
      else {
        setDone(result);
        toast.success('Import finished');
      }
    } catch (error) {
      setCheck(null);
      if (error instanceof ApiError && error.fields.file) setFileError(error.fields.file);
      else toast.error(errorMessage(error));
    } finally {
      setBusy(null);
    }
  }

  async function template() {
    setBusy('template');
    try {
      await adminApi.download('/products/export', 'gimt-products-template.csv', { template: 1 });
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(null);
    }
  }

  function restart() {
    setFiles([]);
    setCheck(null);
    setDone(null);
  }

  const good = check ? check.created + check.updated : 0;

  return (
    <>
      <PageHeader title="Import products" crumbs={[{ label: 'Products', href: '/admin/products' }]} />
      {done ? (
        <Card className="mx-auto max-w-xl py-10 text-center">
          <CircleCheck aria-hidden size={44} className="mx-auto text-mint" />
          <h2 className="mt-3 text-lg">Import finished</h2>
          <p className="mt-1.5">
            {plural(done.created, 'product')} added, {number(done.updated)} updated
            {done.errors.length > 0 && `, ${plural(done.errors.length, 'row')} left out`}.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <Button href="/admin/products?sort=updated">See the products</Button>
            <Button variant="outline" icon={<RotateCcw size={16} />} onClick={restart}>
              Import another file
            </Button>
          </div>
        </Card>
      ) : (
        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_24rem]">
          <div className="min-w-0 space-y-4">
            <Card>
              <CardHeader title="1. Fill the template" />
              <p className="mb-4">Open it in Excel, replace the sample rows with your products and save it as CSV (UTF-8).</p>
              <Button variant="outline" icon={<Download size={17} />} loading={busy === 'template'} onClick={() => void template()}>
                Download template
              </Button>
            </Card>
            <Card>
              <CardHeader title="2. Upload and check" />
              <FileDrop
                label="Filled CSV file, up to 2,000 rows"
                accept=".csv,.txt"
                maxBytes={10 * 1024 * 1024}
                files={files}
                error={fileError}
                disabled={busy !== null}
                onChange={(next) => {
                  setFiles(next);
                  setCheck(null);
                  setFileError(undefined);
                }}
              />
              <Button className="mt-4" icon={<FileSpreadsheet size={17} />} loading={busy === 'check'} disabled={busy !== null} onClick={() => void run('check')}>
                Check the file
              </Button>
              <p className="mt-2 text-[13px] text-ink-500">Nothing is changed yet.</p>
            </Card>
            {check && (
              <Card flush role="region" aria-label="Result of the check">
                <div className="space-y-4 p-4">
                  <CardHeader title="3. Import" className="mb-0!" />
                  <dl className="grid grid-cols-3 gap-3 text-center">
                    <Count label="New" value={check.created} tone="text-mint-ink" />
                    <Count label="Updates" value={check.updated} tone="text-brand-700" />
                    <Count label="Rows with errors" value={check.errors.length} tone={check.errors.length ? 'text-rose' : 'text-ink-900'} />
                  </dl>
                  {check.errors.length > 0 && <Alert tone="error">{good ? 'Rows with errors are left out. Correct them in the file and check again, or import only the good rows.' : 'No row can be imported. Correct the file and check it again.'}</Alert>}
                  {good > 0 && (
                    <Button loading={busy === 'import'} disabled={busy !== null} onClick={() => void run('import')}>
                      Import {plural(good, 'product')}
                    </Button>
                  )}
                </div>
                {check.errors.length > 0 && (
                  <DataTable
                    caption="Rows with errors"
                    rows={check.errors}
                    rowKey={(error) => `${error.row}-${error.message}`}
                    columns={[
                      { key: 'row', header: 'Row', cell: (error) => <span className="font-semibold text-ink-900">Row {number(error.row)}</span>, phone: 'title', className: 'w-24' },
                      { key: 'message', header: 'What to correct', cell: (error) => error.message },
                    ]}
                  />
                )}
              </Card>
            )}
          </div>
          <Card>
            <CardHeader title="Columns" />
            <dl className="space-y-3 text-[13px]">
              {COLUMNS.map(([name, help]) => (
                <div key={name}>
                  <dt className="font-mono font-semibold text-ink-900">{name}</dt>
                  <dd className="mt-0.5">{help}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-4 border-t border-line pt-3 text-[13px]">Empty cells of known products keep the current value. Tip: export your products, change the prices in Excel and import the same file again.</p>
          </Card>
        </div>
      )}
    </>
  );
}

const Count = ({ label, value, tone }: { label: string; value: number; tone: string }) => (
  <div className="flex flex-col-reverse rounded-xl bg-soft px-2 py-3">
    <dt className="text-xs text-ink-500">{label}</dt>
    <dd className={`text-xl font-bold ${tone}`}>{number(value)}</dd>
  </div>
);
