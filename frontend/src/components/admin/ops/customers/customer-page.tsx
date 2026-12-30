'use client';

import { Ban, LockOpen, ShoppingCart } from 'lucide-react';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { useConfirm } from '@/components/admin/kit/confirm';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { Form, TextareaField } from '@/components/admin/kit/form';
import { PageHeader } from '@/components/admin/kit/page-header';
import { StatCard, StatRow } from '@/components/admin/kit/stat-card';
import { Loaded } from '@/components/admin/kit/states';
import { StatusPill, TonePill } from '@/components/admin/kit/status-pill';
import { useToast } from '@/components/providers/toast';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { adminApi } from '@/lib/admin/api';
import { useAdmin } from '@/lib/admin/session';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { useAdminForm } from '@/lib/admin/use-admin-form';
import { date, inr, number, plural } from '@/lib/format';
import { readablePhone } from '@/lib/phone';
import type { AdminOrderRow, CustomerDetail } from '@/types/admin';
import { ContactButtons, Facts, OrderLink, Stacked } from '../shared';

const ORDER_COLUMNS: AdminColumn<AdminOrderRow>[] = [
  { key: 'order', header: 'Order', phone: 'title', cell: (o) => <Stacked note={date(o.created_at)}><OrderLink number={o.order_number} id={o.id} /></Stacked> },
  { key: 'items', header: 'Items', className: 'whitespace-nowrap', cell: (o) => plural(o.item_count, 'item') },
  { key: 'amount', header: 'Amount', align: 'right', cell: (o) => <span className="font-semibold">{inr(o.grand_total)}</span> },
  { key: 'payment', header: 'Payment', cell: (o) => <StatusPill set="payment" value={o.payment_status} /> },
  { key: 'status', header: 'Status', phone: 'aside', cell: (o) => <StatusPill set="order" value={o.status} /> },
];

export function CustomerPage({ id }: { id: number }) {
  const customer = useAdminData<CustomerDetail>(`/customers/${id}`);
  return (
    <Loaded of={customer} backHref="/admin/customers">
      {(data) => <Customer key={data.id} customer={data} onChange={customer.setData} />}
    </Loaded>
  );
}

interface CustomerProps {
  customer: CustomerDetail;
  onChange: (customer: CustomerDetail) => void;
}

function Customer({ customer, onChange }: CustomerProps) {
  const { can } = useAdmin();
  const confirm = useConfirm();
  const toast = useToast();
  const blocked = customer.status === 'blocked';

  const toggleBlock = () =>
    confirm({
      title: blocked ? `Unblock ${customer.name}?` : `Block ${customer.name}?`,
      text: blocked ? 'The customer can log in and order again.' : 'The customer is logged out at once and can no longer log in or order. Open orders continue as they are.',
      confirmLabel: blocked ? 'Unblock' : 'Block customer',
      danger: !blocked,
      run: async () => {
        onChange(await adminApi.patch<CustomerDetail>(`/customers/${customer.id}`, { status: blocked ? 'active' : 'blocked' }));
        toast.success(blocked ? 'Customer unblocked' : 'Customer blocked');
      },
    });

  return (
    <>
      <PageHeader
        title={customer.name}
        crumbs={[{ label: 'Customers', href: '/admin/customers' }]}
        description={`Customer since ${date(customer.created_at)}`}
        badge={<StatusPill set="account" value={customer.status} />}
        actions={
          can('customers', 'edit') && (
            <Button variant="outline" icon={blocked ? <LockOpen size={17} /> : <Ban size={17} />} onClick={() => void toggleBlock()}>
              {blocked ? 'Unblock' : 'Block'}
            </Button>
          )
        }
      />
      <div className="grid gap-4">
        <StatRow>
          <StatCard label="Orders" value={number(customer.order_count)} note={customer.last_order_at ? `Last on ${date(customer.last_order_at)}` : 'None so far'} />
          <StatCard label="Spent" value={inr(Math.round(customer.total_spent))} help="Without cancelled orders" />
          <StatCard label="Average order" value={customer.order_count ? inr(Math.round(customer.total_spent / customer.order_count)) : '–'} />
          <StatCard label="Wishlist" value={number(customer.wishlist_count)} note={`${plural(customer.review_count, 'review')} written`} />
        </StatRow>
        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_23rem]">
          <div className="grid min-w-0 gap-4">
            <ChartCard title="Orders" description={customer.orders.length === 50 ? 'The latest 50' : undefined} flush>
              <DataTable caption="Orders of this customer" columns={ORDER_COLUMNS} rows={customer.orders} rowKey={(o) => o.id} empty={<EmptyState compact icon={<ShoppingCart />} title="No orders yet" />} />
            </ChartCard>
            <ChartCard title="Addresses">
              {customer.addresses.length ? (
                <ul className="grid gap-3 md:grid-cols-2">
                  {customer.addresses.map((address) => (
                    <li key={address.id} className="rounded-xl border border-line p-3.5 text-sm">
                      <p className="mb-1 flex items-center gap-2 font-semibold text-ink-900">
                        {address.label} {address.is_default && <TonePill tone="brand">Default</TonePill>}
                      </p>
                      <p>{address.name}</p>
                      <p>{[address.line1, address.line2, address.landmark].filter(Boolean).join(', ')}</p>
                      <p>
                        {address.city}, {address.state} {address.pincode}
                      </p>
                      <p>{readablePhone(address.phone)}</p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm">No address saved. The customer adds one at checkout.</p>
              )}
            </ChartCard>
          </div>
          <div className="grid min-w-0 gap-4 md:max-xl:grid-cols-2">
            <ChartCard title="Contact">
              <Facts
                className="mb-4"
                rows={[
                  ['E-mail', <span key="email" className="break-all">{customer.email}</span>],
                  ['E-mail confirmed', customer.email_verified ? 'Yes' : 'Not yet'],
                  ['Phone', customer.phone ? readablePhone(customer.phone) : 'None'],
                  ['Offers by e-mail', customer.marketing_opt_in ? 'Yes' : 'No'],
                ]}
              />
              <ContactButtons email={customer.email} phone={customer.phone} />
            </ChartCard>
            <NoteForm customer={customer} onChange={onChange} />
          </div>
        </div>
      </div>
    </>
  );
}

function NoteForm({ customer, onChange }: CustomerProps) {
  const { can } = useAdmin();
  const form = useAdminForm({
    initial: { admin_note: customer.admin_note ?? '' },
    save: (values) => adminApi.patch<CustomerDetail>(`/customers/${customer.id}`, values),
    savedMessage: 'Note saved',
    onSaved: onChange,
  });
  const canEdit = can('customers', 'edit');
  return (
    <ChartCard title="Internal note">
      {canEdit ? (
        <Form form={form} className="grid gap-3">
          <TextareaField form={form} name="admin_note" label={<span className="sr-only">Internal note</span>} placeholder="Buys for a coaching centre in Patna" rows={4} />
          {form.dirty && (
            <Button type="submit" size="sm" loading={form.saving} className="justify-self-end">
              Save note
            </Button>
          )}
        </Form>
      ) : (
        <p className="text-sm whitespace-pre-line">{customer.admin_note ?? 'No note.'}</p>
      )}
    </ChartCard>
  );
}
