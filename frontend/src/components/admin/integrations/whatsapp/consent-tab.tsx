'use client';

import { Ban, ShieldCheck } from 'lucide-react';
import { useConfirm } from '@/components/admin/kit/confirm';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { FilterBar } from '@/components/admin/kit/filter-bar';
import { PhoneField, TextField } from '@/components/admin/kit/form';
import { usePanel } from '@/components/admin/kit/slide-over';
import { StatCard, StatRow } from '@/components/admin/kit/stat-card';
import { TonePill } from '@/components/admin/kit/status-pill';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { adminApi } from '@/lib/admin/api';
import { useAdmin } from '@/lib/admin/session';
import { useAdminForm } from '@/lib/admin/use-admin-form';
import { useAdminList } from '@/lib/admin/use-admin-list';
import { dateTime, number } from '@/lib/format';
import { readablePhone } from '@/lib/phone';
import type { WhatsAppConsentEntry, WhatsAppOptOut, WhatsAppOverview } from '@/types/admin';
import { FormDialog, Person, Stacked } from '../../ops/shared';

const KIND = { orders: 'Order updates', marketing: 'Offers and reminders' } as const;

/** Who may get messages. Every yes and no is kept as proof. */
export function ConsentTab({ consents, onChange }: { consents: WhatsAppOverview['consents']; onChange: () => void }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <StatRow columns={3}>
        <StatCard label="Want order updates" value={number(consents.orders)} />
        <StatCard label="Agreed to offers" value={number(consents.marketing)} />
        <StatCard label="On the opt-out list" value={number(consents.opt_outs)} />
      </StatRow>
      <OptOuts onChange={onChange} />
      <History />
    </div>
  );
}

function OptOuts({ onChange }: { onChange: () => void }) {
  const canEdit = useAdmin().can('marketing', 'edit');
  const confirm = useConfirm();
  const panel = usePanel<null>();
  const list = useAdminList<WhatsAppOptOut>('/whatsapp/opt-outs', { local: true, perPage: 10 });
  const changed = () => {
    list.reload();
    onChange();
  };

  const columns: AdminColumn<WhatsAppOptOut>[] = [
    { key: 'phone', header: 'Number', phone: 'title', className: 'whitespace-nowrap', cell: (row) => <b className="font-semibold">{readablePhone(row.phone)}</b> },
    { key: 'note', header: 'Note', cell: (row) => row.note ?? <span className="text-ink-500">–</span> },
    { key: 'added', header: 'Added', cell: (row) => <Stacked note={row.added_by && `by ${row.added_by}`}>{dateTime(row.created_at)}</Stacked> },
  ];
  if (canEdit) {
    columns.push({
      key: 'actions',
      header: '',
      align: 'right',
      className: 'whitespace-nowrap',
      cell: (row) => (
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            void confirm({
              title: `Take ${readablePhone(row.phone)} off the list?`,
              text: 'Do this only if the person asked for it. They then get the messages they have agreed to.',
              confirmLabel: 'Take off the list',
              run: () => adminApi.del(`/whatsapp/opt-outs/${encodeURIComponent(row.phone)}`).then(changed),
            })
          }
        >
          Remove
        </Button>
      ),
    });
  }

  return (
    <Card flush>
      <div className="px-4 pt-4 sm:px-5">
        <CardHeader
          title="Opt-out list"
          description="Never get a WhatsApp message from the store"
          icon={<Ban size={20} />}
          action={
            canEdit && (
              <Button size="sm" onClick={() => panel.show(null)}>
                Add number
              </Button>
            )
          }
        />
      </div>
      <div className="border-t border-line">
        <FilterBar list={list} search="Search by number or note" />
        <DataTable caption="Opt-out list" columns={columns} list={list} rowKey={(row) => row.phone} empty={<EmptyState compact icon={<Ban />} title="Nobody is on the list" text="Customers can also switch messages off themselves in their profile." />} />
      </div>
      <OptOutDialog key={panel.key} open={panel.open} onClose={panel.close} onSaved={changed} />
    </Card>
  );
}

function OptOutDialog({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: () => void }) {
  const form = useAdminForm({
    initial: { phone: '', note: '' },
    save: (values) => adminApi.post('/whatsapp/opt-outs', values),
    savedMessage: 'Number added to the opt-out list',
    onSaved: () => {
      onSaved();
      onClose();
    },
  });
  return (
    <FormDialog open={open} onClose={onClose} form={form} title="Stop all WhatsApp messages" description="Messages that are already waiting are not sent either." saveLabel="Add number">
      <PhoneField form={form} name="phone" label="Mobile number" required autoComplete="off" data-autofocus />
      <TextField form={form} name="note" label="Note" maxLength={200} placeholder="Wrote “stop” on 27 Dec" />
    </FormDialog>
  );
}

function History() {
  const list = useAdminList<WhatsAppConsentEntry, unknown, 'kind'>('/whatsapp/consents', { filters: ['kind'], local: true, perPage: 10 });
  const columns: AdminColumn<WhatsAppConsentEntry>[] = [
    { key: 'who', header: 'Customer', phone: 'title', cell: (row) => (row.customer ? <Person name={row.customer.name} note={readablePhone(row.phone)} href={`/admin/customers/${row.customer.id}`} /> : readablePhone(row.phone)) },
    { key: 'kind', header: 'For', cell: (row) => KIND[row.kind] },
    { key: 'answer', header: 'Answer', phone: 'aside', cell: (row) => <TonePill tone={row.is_granted ? 'mint' : 'gray'}>{row.is_granted ? 'Yes' : 'No'}</TonePill> },
    { key: 'source', header: 'Given at', cell: (row) => row.source },
    { key: 'time', header: 'Time', className: 'whitespace-nowrap', cell: (row) => dateTime(row.created_at) },
  ];
  return (
    <Card flush>
      <div className="px-4 pt-4 sm:px-5">
        <CardHeader title="History of consent" icon={<ShieldCheck size={20} />} />
      </div>
      <div className="border-t border-line">
        <FilterBar list={list} search="Search by name, number or order" filters={[{ name: 'kind', label: 'For', all: 'All kinds', options: Object.entries(KIND).map(([value, label]) => ({ value, label })) }]} />
        <DataTable caption="History of consent" columns={columns} list={list} rowKey={(row) => row.id} empty={<EmptyState compact icon={<ShieldCheck />} title="No answers yet" text="When WhatsApp is connected, customers are asked at checkout and in their profile." />} />
      </div>
    </Card>
  );
}
