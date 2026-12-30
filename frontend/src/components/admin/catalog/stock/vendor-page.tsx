'use client';

import { ClipboardList, IndianRupee, Mail, Pencil, Phone, Plus, Store } from 'lucide-react';
import { useState } from 'react';
import { Avatar } from '@/components/admin/kit/avatar';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { ExportButton } from '@/components/admin/kit/export-button';
import { FilterBar, FilterTabs } from '@/components/admin/kit/filter-bar';
import { PhoneField, SelectField, TextField, TextareaField } from '@/components/admin/kit/form';
import { PageHeader } from '@/components/admin/kit/page-header';
import { usePanel } from '@/components/admin/kit/slide-over';
import { StatusPill } from '@/components/admin/kit/status-pill';
import { useToast } from '@/components/providers/toast';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { adminApi } from '@/lib/admin/api';
import { useAdmin } from '@/lib/admin/session';
import { statusOptions } from '@/lib/admin/status';
import { changes, useAdminForm } from '@/lib/admin/use-admin-form';
import { useAdminList } from '@/lib/admin/use-admin-list';
import { useAdminOptions } from '@/lib/admin/use-admin-options';
import { errorMessage } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { date, inr } from '@/lib/format';
import { INDIAN_STATES } from '@/lib/india';
import { readablePhone } from '@/lib/phone';
import { phoneHref } from '@/lib/urls';
import { isEmail, isPhone, optionalGstin, validate } from '@/lib/validation';
import type { Vendor } from '@/types/admin';
import { RecordName, valuesFrom } from '../record';
import { RecordPanel } from '../record-panel';
import { RowMenu } from '../row-menu';
import { useTotals } from '../use-totals';

const STATUSES = ['applied', 'approved', 'rejected', 'inactive'] as const;
const BLANK = {
  company: '',
  contact_name: '',
  email: '',
  phone: '',
  gstin: null as string | null,
  address: null as string | null,
  city: null as string | null,
  state: null as string | null,
  supplies: null as string | null,
  message: null as string | null,
  status: 'approved' as Vendor['status'],
  admin_note: null as string | null,
};

export function VendorPage() {
  const list = useAdminList<Vendor, unknown, 'status'>('/vendors', { filters: ['status'], defaults: { sort: 'newest' } });
  const { totals, reload } = useTotals('/vendors', 'status', STATUSES);
  const options = useAdminOptions();
  const { can, refresh } = useAdmin();
  const editable = can('vendors', 'edit');
  const panel = usePanel<Vendor>({ newFromUrl: true });

  function changed() {
    list.reload();
    reload();
    refresh();
    void options.reload();
  }

  const columns: AdminColumn<Vendor>[] = [
    { key: 'company', header: 'Vendor', sort: 'company', phone: 'title', className: 'min-w-56', cell: (row) => <RecordName title={row.company} sub={[row.contact_name, row.city].filter(Boolean).join(', ')} tile={<Avatar name={row.company.replace(/\(.*\)/, '')} />} onOpen={() => panel.show(row)} /> },
    { key: 'supplies', header: 'Supplies', from: 'xl', className: 'max-w-64', cell: (row) => <span className="line-clamp-2">{row.supplies ?? 'Not entered'}</span> },
    { key: 'purchased', header: 'Bought', align: 'right', from: 'lg', cell: (row) => <span className="whitespace-nowrap">{inr(row.purchased_total)}</span> },
    { key: 'paid', header: 'Paid', align: 'right', from: '2xl', cell: (row) => <span className="whitespace-nowrap">{inr(row.paid_total)}</span> },
    { key: 'due', header: 'You owe', align: 'right', cell: (row) => <span className={cn('font-semibold whitespace-nowrap', row.balance_due > 0 ? 'text-amber-ink' : 'text-ink-900')}>{inr(row.balance_due)}</span> },
    { key: 'status', header: 'Status', phone: 'aside', cell: (row) => <StatusPill set="vendor" value={row.status} /> },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (row) => (
        <span className="inline-flex items-center gap-1">
          {row.status === 'applied' && editable && (
            <Button size="sm" onClick={() => panel.show(row)} aria-label={`Review ${row.company}`}>
              Review
            </Button>
          )}
          <RowMenu
            name={row.company}
            items={[
              { label: editable ? 'Edit' : 'View details', icon: <Pencil size={16} />, onSelect: () => panel.show(row) },
              { label: 'Purchases', icon: <ClipboardList size={16} />, href: `/admin/purchases?vendor_id=${row.id}` },
              can('payments') && { label: 'Payments', icon: <IndianRupee size={16} />, href: `/admin/payouts?vendor_id=${row.id}` },
            ]}
          />
        </span>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Vendors and suppliers"
        actions={
          <>
            <ExportButton
              name="vendors"
              list={list}
              columns={[
                ['Company', (row: Vendor) => row.company],
                ['Contact', (row) => row.contact_name],
                ['Email', (row) => row.email],
                ['Phone', (row) => row.phone],
                ['GSTIN', (row) => row.gstin],
                ['City', (row) => row.city],
                ['State', (row) => row.state],
                ['Supplies', (row) => row.supplies],
                ['Bought', (row) => row.purchased_total],
                ['Paid', (row) => row.paid_total],
                ['You owe', (row) => row.balance_due],
                ['Status', (row) => row.status],
              ]}
            />
            {editable && (
              <Button icon={<Plus size={17} />} onClick={() => panel.show(null)}>
                Add vendor
              </Button>
            )}
          </>
        }
      />
      <Card flush>
        <FilterTabs
          list={list}
          name="status"
          label="Status"
          tabs={[
            { value: '', label: 'All' },
            { value: 'applied', label: 'Applications', count: totals.applied },
            { value: 'approved', label: 'Approved', count: totals.approved },
            { value: 'inactive', label: 'Inactive', count: totals.inactive },
            { value: 'rejected', label: 'Rejected', count: totals.rejected },
          ]}
        />
        <FilterBar list={list} search="Search by company, contact, city or goods" />
        <DataTable
          caption="Vendors"
          list={list}
          columns={columns}
          rowKey={(row) => row.id}
          empty={<EmptyState compact icon={<Store />} title="No vendors here" text="Suppliers can apply on the website, or you add them yourself." action={editable && <Button onClick={() => panel.show(null)}>Add vendor</Button>} />}
        />
      </Card>
      <VendorPanel key={panel.key} open={panel.open} onClose={panel.close} vendor={panel.item} onSaved={changed} />
    </>
  );
}

function VendorPanel({ open, onClose, vendor, onSaved }: { open: boolean; onClose: () => void; vendor: Vendor | null; onSaved: () => void }) {
  const toast = useToast();
  const { can } = useAdmin();
  const [deciding, setDeciding] = useState<Vendor['status'] | null>(null);
  const finish = () => {
    onSaved();
    onClose();
  };
  const form = useAdminForm({
    initial: valuesFrom(BLANK, vendor),
    check: (values) => ({
      ...validate(values, { email: isEmail, phone: isPhone, gstin: optionalGstin }),
      ...(!values.company.trim() && { company: 'Enter the company name.' }),
      ...(!values.contact_name.trim() && { contact_name: 'Enter the name of the contact person.' }),
    }),
    save: (values, saved) => (vendor ? adminApi.put(`/vendors/${vendor.id}`, changes(saved, values)) : adminApi.post('/vendors', values)),
    savedMessage: vendor ? 'Vendor saved' : 'Vendor added',
    onSaved: finish,
  });

  async function decide(status: 'approved' | 'rejected') {
    setDeciding(status);
    try {
      await adminApi.put(`/vendors/${vendor?.id}`, { ...changes(valuesFrom(BLANK, vendor), form.values), status });
      toast.success(status === 'approved' ? `${vendor?.company} is approved. You can record purchases now.` : 'Application rejected');
      form.reset();
      finish();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setDeciding(null);
    }
  }

  return (
    <RecordPanel resource="vendors" wide open={open} onClose={onClose} form={form} title={vendor?.company ?? 'Add vendor'} description={vendor && `${vendor.status === 'applied' ? 'Applied' : 'Added'} on ${date(vendor.created_at)}`}>
      {vendor?.status === 'applied' && (
        <section aria-label="Application" className="rounded-xl border border-brand-200 bg-brand-50/60 p-4">
          <h3 className="text-base">Application from the website</h3>
          {vendor.message && <p className="mt-2 text-sm whitespace-pre-line text-ink-900">{vendor.message}</p>}
          {can('vendors', 'edit') && (
            <>
              <div className="mt-4 flex flex-wrap gap-3">
                <Button size="sm" loading={deciding === 'approved'} disabled={deciding !== null} onClick={() => void decide('approved')}>
                  Approve
                </Button>
                <Button size="sm" variant="outline" loading={deciding === 'rejected'} disabled={deciding !== null} onClick={() => void decide('rejected')}>
                  Reject
                </Button>
              </div>
              <p className="mt-2 text-[13px] text-ink-500">Tell the applicant yourself, by phone or email. Your internal note below is kept.</p>
            </>
          )}
        </section>
      )}
      {vendor && (
        <>
          <div className="flex flex-wrap gap-2.5">
            <Button size="sm" variant="outline" href={phoneHref(vendor.phone)} icon={<Phone size={15} />}>
              {readablePhone(vendor.phone)}
            </Button>
            <Button size="sm" variant="outline" href={`mailto:${vendor.email}`} icon={<Mail size={15} />}>
              {vendor.email}
            </Button>
          </div>
          {vendor.status !== 'applied' && (
            <dl className="grid grid-cols-3 gap-3 rounded-xl bg-soft p-4 text-sm">
              {(
                [
                  ['Bought', vendor.purchased_total],
                  ['Paid', vendor.paid_total],
                  ['You owe', vendor.balance_due],
                ] as const
              ).map(([label, value]) => (
                <div key={label}>
                  <dt className="text-xs text-ink-500">{label}</dt>
                  <dd className="mt-0.5 text-base font-bold text-ink-900">{inr(value)}</dd>
                </div>
              ))}
            </dl>
          )}
        </>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField form={form} name="company" label="Company" required maxLength={160} />
        <TextField form={form} name="contact_name" label="Contact person" required maxLength={120} />
        <TextField form={form} name="email" label="Email" required type="email" maxLength={190} />
        <PhoneField form={form} name="phone" label="Mobile number" required autoComplete="off" />
        <TextField form={form} name="gstin" label="GSTIN" maxLength={15} hint="15 characters. Needed to claim the tax on your purchases." />
        <SelectField form={form} name="status" label="Status" options={statusOptions('vendor')} hint="Purchases can be recorded for approved vendors only." />
      </div>
      <TextField form={form} name="supplies" label="Supplies" maxLength={300} placeholder="Notebooks, registers, copier paper" />
      <TextareaField form={form} name="address" label="Address" rows={2} maxLength={300} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField form={form} name="city" label="City" maxLength={80} />
        <SelectField form={form} name="state" label="State" options={INDIAN_STATES} placeholder="Choose a state" />
      </div>
      <TextareaField form={form} name="admin_note" label="Internal note" rows={3} maxLength={3000} hint="Only staff can see it." />
    </RecordPanel>
  );
}
