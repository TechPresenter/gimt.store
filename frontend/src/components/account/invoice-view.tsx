'use client';

import { ArrowLeft, FileClock, Printer } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';
import type { InvoiceData } from '@/types/api';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { MediaImage } from '@/components/ui/media-image';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/cn';
import { date, percent } from '@/lib/format';
import { PAYMENT_METHOD, PAYMENT_STATUS } from '@/lib/order-status';
import { readablePhone } from '@/lib/phone';
import { routes } from '@/lib/urls';
import { useApi } from '@/lib/use-api';
import { amountInWords } from './amount-in-words';
import { LoadError } from './load-error';
import './invoice.css';

const amount = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const money = (value: number) => amount.format(value);
const round = (value: number) => Math.round(value * 100) / 100;

const Cell = ({ right, head, className, children }: { right?: boolean; head?: boolean; className?: string; children?: ReactNode }) => {
  const Tag = head ? 'th' : 'td';
  return <Tag className={cn('border border-line px-2 py-1.5 align-top', right ? 'text-right tabular-nums' : 'text-left', head && 'bg-soft font-semibold text-ink-900', className)}>{children}</Tag>;
};

function TaxTable({ invoice: { intra_state, tax_summary } }: { invoice: InvoiceData }) {
  const sum = (pick: (row: InvoiceData['tax_summary'][number]) => number) => money(round(tax_summary.reduce((total, row) => total + pick(row), 0)));
  return (
    <table className="w-full border-collapse text-[13px] print:text-[8.5pt]">
      <caption className="mb-1.5 text-left font-semibold text-ink-900">GST summary</caption>
      <thead>
        <tr>
          <Cell head>GST rate</Cell>
          <Cell head right>
            Taxable value
          </Cell>
          {(intra_state ? ['CGST', 'SGST'] : ['IGST']).map((name) => (
            <Cell key={name} head right>
              {name}
            </Cell>
          ))}
        </tr>
      </thead>
      <tbody>
        {tax_summary.map((row) => (
          <tr key={row.gst_rate}>
            <Cell>{percent(row.gst_rate, 2)}</Cell>
            <Cell right>{money(row.taxable)}</Cell>
            {intra_state ? (
              <>
                <Cell right>{money(row.cgst)}</Cell>
                <Cell right>{money(row.sgst)}</Cell>
              </>
            ) : (
              <Cell right>{money(row.igst)}</Cell>
            )}
          </tr>
        ))}
        <tr className="font-semibold text-ink-900">
          <Cell>Total</Cell>
          <Cell right>{sum((r) => r.taxable)}</Cell>
          {intra_state ? (
            <>
              <Cell right>{sum((r) => r.cgst)}</Cell>
              <Cell right>{sum((r) => r.sgst)}</Cell>
            </>
          ) : (
            <Cell right>{sum((r) => r.igst)}</Cell>
          )}
        </tr>
      </tbody>
    </table>
  );
}

function Sheet({ invoice, logo }: { invoice: InvoiceData; logo: string }) {
  const { order, seller } = invoice;
  // A seller without GST registration may not charge or show GST.
  const hasGst = !!seller.gstin;
  const billedAt = (order.payment_method === 'cod' && order.events.find((e) => e.status === 'processing')?.created_at) || order.placed_at || order.created_at;
  const facts = (
    [
      [hasGst ? 'Invoice number' : 'Bill number', order.invoice_number ?? ''],
      [hasGst ? 'Invoice date' : 'Bill date', date(billedAt)],
      ['Order number', order.order_number],
      ['Order date', date(order.created_at)],
      ['Payment', `${PAYMENT_METHOD[order.payment_method]}, ${PAYMENT_STATUS[order.payment_status].label.toLowerCase()}`],
      ['Place of supply', order.address?.state ?? seller.state],
    ] as [string, string][]
  ).filter(([, value]) => value);
  const totals: [string, number][] = [
    ['Products', order.subtotal],
    ...(order.coupon_discount ? ([[`Coupon ${order.coupon_code ?? ''}`.trim(), -order.coupon_discount]] as [string, number][]) : []),
    ...(order.shipping_total ? ([['Delivery', order.shipping_total]] as [string, number][]) : []),
    ...(order.cod_fee ? ([['Cash on delivery fee', order.cod_fee]] as [string, number][]) : []),
  ];

  return (
    <article className="invoice-sheet rounded-card border border-line bg-white p-5 text-[13px] leading-relaxed text-ink-600 shadow-card sm:p-9">
      <header className="flex flex-wrap items-start justify-between gap-6 border-b-2 border-brand-600 pb-5 print:flex-nowrap">
        <div>
          <MediaImage src={logo} alt={seller.name} width={236} height={48} loading="eager" className="h-11 w-auto" />
          <p className="mt-3 font-semibold text-ink-900">{seller.name}</p>
          {seller.address && <p className="max-w-72 whitespace-pre-line">{seller.address}</p>}
          {hasGst && <p className="font-medium text-ink-900">GSTIN: {seller.gstin}</p>}
          <p>
            {seller.email} · {seller.phone}
          </p>
        </div>
        <div className="sm:text-right print:text-right">
          <h1 className="text-2xl text-ink-950">{hasGst ? 'Tax invoice' : 'Bill of supply'}</h1>
          <dl className="mt-3 grid grid-cols-[auto_auto] justify-start gap-x-4 gap-y-0.5 text-left sm:justify-end print:justify-end">
            {facts.map(([label, value]) => (
              <div key={label} className="contents">
                <dt>{label}</dt>
                <dd className="font-semibold text-ink-900">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </header>

      {order.status === 'cancelled' && <p className="mt-4 rounded-lg bg-rose-soft px-3 py-2 font-semibold text-rose-ink">This order was cancelled.</p>}

      <section className="grid gap-5 py-5 sm:grid-cols-2 print:grid-cols-2">
        <div>
          <h2 className="mb-1 text-[13px]">Billed to</h2>
          <p className="font-semibold text-ink-900">{order.business_name ?? order.contact_name}</p>
          {order.business_name && <p>{order.contact_name}</p>}
          {order.gstin && <p className="font-medium text-ink-900">GSTIN: {order.gstin}</p>}
          <p>
            {order.contact_email}
            <br />
            {readablePhone(order.contact_phone)}
          </p>
        </div>
        <div>
          <h2 className="mb-1 text-[13px]">{order.address ? 'Delivered to' : 'Delivery'}</h2>
          {order.address ? (
            <p>
              <span className="font-semibold text-ink-900">{order.address.name}</span>
              <br />
              {[order.address.line1, order.address.line2, order.address.landmark].filter(Boolean).join(', ')}
              <br />
              {order.address.city}, {order.address.state} {order.address.pincode}
            </p>
          ) : (
            <p>Digital products, available in the customer’s online library.</p>
          )}
        </div>
      </section>

      <div className="overflow-x-auto print:overflow-visible">
        <table className="w-full min-w-[640px] border-collapse text-[13px] print:min-w-0 print:text-[8.5pt]">
          <caption className="sr-only">Products</caption>
          <thead>
            <tr>
              <Cell head>#</Cell>
              <Cell head>Product</Cell>
              <Cell head>HSN</Cell>
              <Cell head right>
                Qty
              </Cell>
              <Cell head right>
                Price
              </Cell>
              <Cell head right>
                Discount
              </Cell>
              {hasGst && (
                <>
                  <Cell head right>
                    Taxable
                  </Cell>
                  <Cell head right>
                    GST
                  </Cell>
                </>
              )}
              <Cell head right>
                Total (₹)
              </Cell>
            </tr>
          </thead>
          <tbody>
            {order.items.map((item, i) => (
              <tr key={item.id}>
                <Cell>{i + 1}</Cell>
                <Cell className="min-w-40">
                  <span className="font-medium text-ink-900">{item.name}</span>
                  {item.sku && <span className="block text-xs text-ink-500 print:text-[7.5pt]">SKU {item.sku}</span>}
                </Cell>
                <Cell>{item.hsn_code ?? '–'}</Cell>
                <Cell right>{item.qty}</Cell>
                <Cell right>{money(item.price)}</Cell>
                <Cell right>{item.discount ? money(item.discount) : '–'}</Cell>
                {hasGst && (
                  <>
                    <Cell right>{money(round(item.line_total - item.tax_amount))}</Cell>
                    <Cell right className="whitespace-nowrap">
                      {money(item.tax_amount)} ({percent(item.gst_rate, 2)})
                    </Cell>
                  </>
                )}
                <Cell right className="font-medium text-ink-900">
                  {money(item.line_total)}
                </Cell>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <section className="keep-together mt-6 grid gap-6 sm:grid-cols-[minmax(0,1fr)_260px] print:grid-cols-[minmax(0,1fr)_62mm]">
        <div>
          {hasGst && <TaxTable invoice={invoice} />}
          <p className={hasGst ? 'mt-4' : undefined}>
            Amount in words:
            <br />
            <strong className="text-ink-900">{amountInWords(order.grand_total)}</strong>
          </p>
        </div>
        <dl className="space-y-1.5 self-start">
          {totals.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-4">
              <dt>{label}</dt>
              <dd className="text-ink-900 tabular-nums">{money(value)}</dd>
            </div>
          ))}
          <div className="flex justify-between gap-4 border-t-2 border-ink-900 pt-2 text-base font-bold text-ink-950">
            <dt>Total</dt>
            <dd className="tabular-nums">₹{money(order.grand_total)}</dd>
          </div>
          {order.refunded_total > 0 && (
            <div className="flex justify-between gap-4">
              <dt>Refunded</dt>
              <dd className="text-ink-900 tabular-nums">{money(order.refunded_total)}</dd>
            </div>
          )}
        </dl>
      </section>

      <footer className="mt-8 border-t border-line pt-4 text-xs text-ink-500 print:text-[8pt]">
        {hasGst ? 'All prices include GST. ' : 'The seller is not registered for GST, so no GST is charged on this bill. '}
        This document was made by a computer and is valid without a signature.
      </footer>
    </article>
  );
}

export function InvoiceView({ orderNumber, logo }: { orderNumber: string; logo: string }) {
  const { data, error, reload } = useApi<InvoiceData>(`/account/orders/${encodeURIComponent(orderNumber)}/invoice`);
  const number = data?.order.invoice_number;

  // The browser suggests the page title as the name of the PDF.
  useEffect(() => {
    if (!number) return;
    const before = document.title;
    document.title = `Invoice ${number}`;
    return () => void (document.title = before);
  }, [number]);

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" href={routes.order(orderNumber)} icon={<ArrowLeft size={17} aria-hidden />}>
          Back to order
        </Button>
        {data && (
          <Button onClick={() => window.print()} icon={<Printer size={17} aria-hidden />}>
            Print or save as PDF
          </Button>
        )}
      </div>
      {data ? (
        <Sheet invoice={data} logo={logo} />
      ) : error?.status === 404 ? (
        <>
          <h1 className="sr-only">Invoice not ready</h1>
          <EmptyState icon={<FileClock />} title="No invoice yet" text={error.message} action={<Button href={routes.order(orderNumber)}>Back to order</Button>} />
        </>
      ) : error ? (
        <LoadError error={error} onRetry={reload} />
      ) : (
        <Skeleton className="h-[640px] rounded-card" />
      )}
    </>
  );
}
