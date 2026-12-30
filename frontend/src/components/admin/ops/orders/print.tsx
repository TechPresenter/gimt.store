'use client';

import { FileClock, PackageX, Printer } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';
import { amountInWords } from '@/components/account/amount-in-words';
import { PageHeader } from '@/components/admin/kit/page-header';
import { ErrorState, Loaded, PageSkeleton } from '@/components/admin/kit/states';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { MediaImage } from '@/components/ui/media-image';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { cn } from '@/lib/cn';
import { date, inr, percent, plural } from '@/lib/format';
import { PAYMENT_METHOD, PAYMENT_STATUS } from '@/lib/order-status';
import { readablePhone } from '@/lib/phone';
import { useApi } from '@/lib/use-api';
import type { AdminOrderDetail } from '@/types/admin';
import type { InvoiceData, OrderAddress, SiteBootstrap } from '@/types/api';
import '@/components/account/invoice.css';

const amount = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const total = (rows: number[]) => amount.format(Math.round(rows.reduce((sum, value) => sum + value, 0) * 100) / 100);

interface PrintPageProps {
  title: string;
  /** Name the browser suggests for the PDF. */
  file: string;
  order: { id: number; number: string };
  children: ReactNode;
}

function PrintPage({ title, file, order, children }: PrintPageProps) {
  useEffect(() => {
    const before = document.title;
    document.title = file;
    return () => void (document.title = before);
  }, [file]);
  return (
    <>
      <PageHeader
        title={title}
        crumbs={[{ label: 'Orders', href: '/admin/orders' }, { label: `#${order.number}`, href: `/admin/orders/${order.id}` }]}
        actions={
          <Button icon={<Printer size={17} />} onClick={() => window.print()}>
            Print or save as PDF
          </Button>
        }
      />
      {/* The class is what invoice.css keeps on paper. */}
      <article className="invoice-sheet mx-auto max-w-[840px] rounded-card border border-line bg-surface p-5 text-[13px] leading-relaxed text-ink-600 shadow-card sm:p-9">{children}</article>
    </>
  );
}

/** The logo of the shop's header. The place stays free until it is known. */
function Logo() {
  const { data } = useApi<SiteBootstrap>('/site');
  if (!data) return <div className="h-10" />;
  return <MediaImage src={data.design.header.logo} alt={data.settings.store_name} width={236} height={48} loading="eager" className="h-10 w-auto" />;
}

const Address = ({ address, large }: { address: OrderAddress; large?: boolean }) => (
  <address className={cn('not-italic', large && 'text-base leading-relaxed text-ink-900 print:text-[12pt]')}>
    <b className="font-semibold text-ink-900">{address.name}</b>
    <br />
    {[address.line1, address.line2, address.landmark].filter(Boolean).join(', ')}
    <br />
    {address.city}, {address.state} <b className="font-semibold">{address.pincode}</b>
    <br />
    Phone: {readablePhone(address.phone)}
  </address>
);

interface Column<Row> {
  head: string;
  cell: (row: Row, index: number) => ReactNode;
  right?: boolean;
  narrow?: boolean;
  /** Text of the total line. */
  foot?: ReactNode;
}

function PrintTable<Row>({ caption, columns, rows, showCaption }: { caption: string; columns: Column<Row>[]; rows: Row[]; showCaption?: boolean }) {
  const box = (right?: boolean) => cn('border border-line px-2 py-1.5 align-top', right ? 'text-right tabular-nums' : 'text-left');
  return (
    <div className="overflow-x-auto print:overflow-visible">
      <table className="w-full border-collapse text-[13px] print:text-[8.5pt]">
        <caption className={showCaption ? 'mb-1.5 text-left font-semibold text-ink-900' : 'sr-only'}>{caption}</caption>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.head} scope="col" className={cn(box(c.right), 'bg-soft font-semibold text-ink-900', c.narrow && 'w-px')}>
                {c.head}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {columns.map((c) => (
                <td key={c.head} className={box(c.right)}>
                  {c.cell(row, i)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        {columns.some((c) => c.foot) && (
          <tfoot>
            <tr className="font-semibold text-ink-900">
              {columns.map((c) => (
                <td key={c.head} className={box(c.right)}>
                  {c.foot}
                </td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}

const Pairs = ({ rows, className }: { rows: [string, ReactNode][]; className?: string }) => (
  <dl className={cn('grid grid-cols-[auto_auto] justify-start gap-x-4 gap-y-0.5', className)}>
    {rows.map(([label, value]) => (
      <div key={label} className="contents">
        <dt>{label}</dt>
        <dd className="font-semibold text-ink-900">{value}</dd>
      </div>
    ))}
  </dl>
);

// ── Invoice ─────────────────────────────────────────────────

export function OrderInvoice({ id }: { id: number }) {
  const invoice = useAdminData<InvoiceData>(`/orders/${id}/invoice`);
  if (invoice.data) return <Invoice id={id} invoice={invoice.data} />;
  if (!invoice.error) return <PageSkeleton />;
  return (
    <>
      <PageHeader title="Invoice" crumbs={[{ label: 'Orders', href: '/admin/orders' }]} />
      <Card>
        {invoice.error.status === 404 ? (
          <EmptyState icon={<FileClock />} title="No invoice yet" text={invoice.error.message} action={<Button href={`/admin/orders/${id}`}>Back to the order</Button>} />
        ) : (
          <ErrorState message={invoice.error.message} onRetry={invoice.reload} />
        )}
      </Card>
    </>
  );
}

function Invoice({ id, invoice: { order, seller, intra_state, tax_summary } }: { id: number; invoice: InvoiceData }) {
  // A seller without GST registration may not show GST.
  const hasGst = !!seller.gstin;
  const billedAt = (order.payment_method === 'cod' && order.events.find((event) => event.status === 'processing')?.created_at) || order.placed_at || order.created_at;
  const sums: [string, number][] = [
    ['Products', order.subtotal],
    [`Coupon ${order.coupon_code ?? ''}`.trim(), -order.coupon_discount],
    ['Delivery', order.shipping_total],
    ['Cash on delivery fee', order.cod_fee],
  ];
  const items: Column<InvoiceData['order']['items'][number]>[] = [
    { head: '#', narrow: true, cell: (_, i) => i + 1 },
    {
      head: 'Product',
      cell: (item) => (
        <>
          <span className="font-medium text-ink-900">{item.name}</span>
          {item.sku && <span className="block text-xs">SKU {item.sku}</span>}
        </>
      ),
    },
    { head: 'HSN', cell: (item) => item.hsn_code ?? '–' },
    { head: 'Qty', right: true, cell: (item) => item.qty },
    { head: 'Price', right: true, cell: (item) => amount.format(item.price) },
    { head: 'Discount', right: true, cell: (item) => (item.discount ? amount.format(item.discount) : '–') },
    ...(hasGst
      ? ([
          { head: 'Taxable', right: true, cell: (item) => total([item.line_total, -item.tax_amount]) },
          { head: 'GST', right: true, cell: (item) => `${amount.format(item.tax_amount)} (${percent(item.gst_rate, 2)})` },
        ] satisfies Column<InvoiceData['order']['items'][number]>[])
      : []),
    { head: 'Total (₹)', right: true, cell: (item) => <b className="font-medium text-ink-900">{amount.format(item.line_total)}</b> },
  ];
  type TaxRow = InvoiceData['tax_summary'][number];
  const tax = (head: string, pick: (row: TaxRow) => number): Column<TaxRow> => ({ head, right: true, cell: (row) => amount.format(pick(row)), foot: total(tax_summary.map(pick)) });

  return (
    <PrintPage title={hasGst ? 'Tax invoice' : 'Bill of supply'} file={`Invoice ${order.invoice_number}`} order={{ id, number: order.order_number }}>
      <header className="flex flex-wrap items-start justify-between gap-6 border-b-2 border-brand-600 pb-5 print:flex-nowrap">
        <div>
          <Logo />
          <p className="mt-3 font-semibold text-ink-900">{seller.name}</p>
          {seller.address && <p className="max-w-72 whitespace-pre-line">{seller.address}</p>}
          {hasGst && <p className="font-medium text-ink-900">GSTIN: {seller.gstin}</p>}
          <p>
            {seller.email} · {seller.phone}
          </p>
        </div>
        <div>
          <h2 className="mb-3 text-2xl text-ink-950 sm:text-right print:text-right">{hasGst ? 'Tax invoice' : 'Bill of supply'}</h2>
          <Pairs
            rows={[
              [hasGst ? 'Invoice number' : 'Bill number', order.invoice_number],
              [hasGst ? 'Invoice date' : 'Bill date', date(billedAt)],
              ['Order number', order.order_number],
              ['Order date', date(order.created_at)],
              ['Payment', `${PAYMENT_METHOD[order.payment_method]}, ${PAYMENT_STATUS[order.payment_status].label.toLowerCase()}`],
              ['Place of supply', order.address?.state ?? (seller.state || '–')],
            ]}
          />
        </div>
      </header>
      {order.status === 'cancelled' && <p className="mt-4 rounded-lg bg-rose-soft px-3 py-2 font-semibold text-rose-ink">This order was cancelled.</p>}
      <section className="grid gap-5 py-5 sm:grid-cols-2 print:grid-cols-2">
        <div>
          <h3 className="mb-1 text-[13px]">Billed to</h3>
          <p className="font-semibold text-ink-900">{order.business_name ?? order.contact_name}</p>
          {order.business_name && <p>{order.contact_name}</p>}
          {order.gstin && <p className="font-medium text-ink-900">GSTIN: {order.gstin}</p>}
          <p>{order.contact_email}</p>
          <p>{readablePhone(order.contact_phone)}</p>
        </div>
        <div>
          <h3 className="mb-1 text-[13px]">{order.address ? 'Delivered to' : 'Delivery'}</h3>
          {order.address ? <Address address={order.address} /> : <p>Digital products, available in the customer’s online library.</p>}
        </div>
      </section>
      <PrintTable caption="Products" columns={items} rows={order.items} />
      <section className="keep-together mt-6 grid gap-6 sm:grid-cols-[minmax(0,1fr)_250px] print:grid-cols-[minmax(0,1fr)_60mm]">
        <div>
          {hasGst && (
            <PrintTable
              caption="GST summary"
              showCaption
              rows={tax_summary}
              columns={[{ head: 'GST rate', cell: (row) => percent(row.gst_rate, 2), foot: 'Total' }, tax('Taxable value', (row) => row.taxable), ...(intra_state ? [tax('CGST', (row) => row.cgst), tax('SGST', (row) => row.sgst)] : [tax('IGST', (row) => row.igst)])]}
            />
          )}
          <p className={cn(hasGst && 'mt-4')}>
            Amount in words:
            <br />
            <strong className="text-ink-900">{amountInWords(order.grand_total)}</strong>
          </p>
        </div>
        <dl className="space-y-1.5 self-start tabular-nums">
          {sums.map(
            ([label, value], i) =>
              (i === 0 || value !== 0) && (
                <div key={label} className="flex justify-between gap-4">
                  <dt>{label}</dt>
                  <dd className="text-ink-900">{amount.format(value)}</dd>
                </div>
              ),
          )}
          <div className="flex justify-between gap-4 border-t-2 border-ink-900 pt-2 text-base font-bold text-ink-950">
            <dt>Total</dt>
            <dd>₹{amount.format(order.grand_total)}</dd>
          </div>
          {order.refunded_total > 0 && (
            <div className="flex justify-between gap-4">
              <dt>Refunded</dt>
              <dd className="text-ink-900">{amount.format(order.refunded_total)}</dd>
            </div>
          )}
        </dl>
      </section>
      <footer className="mt-8 border-t border-line pt-4 text-xs text-ink-500">
        {hasGst ? 'All prices include GST. ' : 'The seller is not registered for GST, so no GST is charged on this bill. '}
        This document was made by a computer and is valid without a signature.
      </footer>
    </PrintPage>
  );
}

// ── Packing slip ────────────────────────────────────────────

export function OrderPackingSlip({ id }: { id: number }) {
  const order = useAdminData<AdminOrderDetail>(`/orders/${id}`);
  return (
    <Loaded of={order} backHref="/admin/orders">
      {(data) => (data.address ? <PackingSlip order={data} address={data.address} /> : <NothingToPack id={id} />)}
    </Loaded>
  );
}

const NothingToPack = ({ id }: { id: number }) => (
  <>
    <PageHeader title="Packing slip" crumbs={[{ label: 'Orders', href: '/admin/orders' }]} />
    <Card>
      <EmptyState icon={<PackageX />} title="Nothing to pack" text="This order has only digital products." action={<Button href={`/admin/orders/${id}`}>Back to the order</Button>} />
    </Card>
  </>
);

function PackingSlip({ order, address }: { order: AdminOrderDetail; address: OrderAddress }) {
  const { data: site } = useApi<SiteBootstrap>('/site');
  const items = order.items.filter((item) => item.type === 'physical');
  const units = items.reduce((sum, item) => sum + item.qty, 0);
  const collect = order.payment_method === 'cod' && order.payment_status === 'unpaid';
  const store = site?.settings;
  const { sender } = order;
  return (
    <PrintPage title="Packing slip" file={`Packing slip ${order.order_number}`} order={{ id: order.id, number: order.order_number }}>
      <header className="flex items-start justify-between gap-6 border-b-2 border-brand-600 pb-5">
        <Logo />
        <div className="text-right">
          <h2 className="text-2xl text-ink-950">Packing slip</h2>
          <p className="text-base font-semibold text-ink-900">{order.order_number}</p>
          <p>{date(order.created_at)}</p>
        </div>
      </header>
      <section className="grid gap-5 py-5 sm:grid-cols-[1.4fr_1fr] print:grid-cols-[1.4fr_1fr]">
        <div>
          <h3 className="mb-1 text-[13px]">Deliver to</h3>
          <Address address={address} large />
        </div>
        <div className="grid content-start gap-4">
          <p className={cn('rounded-xl border-2 px-4 py-3 text-center', collect ? 'border-ink-900' : 'border-line')}>
            <span className="block text-xs font-semibold tracking-wide uppercase">{collect ? 'Cash on delivery: collect' : 'Prepaid'}</span>
            <span className="block text-2xl font-extrabold text-ink-950">{collect ? inr(order.grand_total) : 'Collect nothing'}</span>
          </p>
          <div>
            <h3 className="mb-1 text-[13px]">If undelivered, return to</h3>
            <p>
              <b className="font-semibold text-ink-900">{sender.name}</b>
              <br />
              {[sender.line1, sender.line2, sender.city, `${sender.state} ${sender.pincode}`.trim()].filter(Boolean).join(', ')}
              {sender.line1 && <br />}
              Phone: {readablePhone(sender.phone)}
            </p>
          </div>
        </div>
      </section>
      <PrintTable
        caption="Items to pack"
        rows={items}
        columns={[
          { head: 'Packed', narrow: true, cell: () => <span aria-label="Tick when packed" className="block size-5 rounded border-2 border-ink-500" /> },
          { head: 'Product', cell: (item) => <span className="font-medium text-ink-900">{item.name}</span>, foot: plural(items.length, 'product') },
          { head: 'SKU', cell: (item) => item.sku ?? '–' },
          { head: 'Qty', right: true, cell: (item) => <b className="text-base text-ink-950">{item.qty}</b>, foot: plural(units, 'unit') },
        ]}
      />
      {order.customer_note && (
        <p className="mt-5 rounded-xl border border-line px-4 py-3">
          <b className="font-semibold text-ink-900">Note from the customer:</b> {order.customer_note}
        </p>
      )}
      <footer className="keep-together mt-8 border-t border-line pt-4 text-center text-xs text-ink-500">
        Thank you for shopping with {store?.store_name ?? 'us'}!{store && ` Questions? ${store.support_email} · ${store.support_phone}`}
      </footer>
    </PrintPage>
  );
}
