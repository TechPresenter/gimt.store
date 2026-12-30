'use client';

import { MessageCircle } from 'lucide-react';
import { useState } from 'react';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { FilterBar, FilterTabs } from '@/components/admin/kit/filter-bar';
import { SlideOver, usePanel } from '@/components/admin/kit/slide-over';
import { TonePill } from '@/components/admin/kit/status-pill';
import { useToast } from '@/components/providers/toast';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { adminApi } from '@/lib/admin/api';
import { useAdmin } from '@/lib/admin/session';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { useAdminList } from '@/lib/admin/use-admin-list';
import { errorMessage } from '@/lib/api-client';
import { dateTime } from '@/lib/format';
import { readablePhone } from '@/lib/phone';
import type { WhatsAppMessage, WhatsAppRule } from '@/types/admin';
import { Facts, linkClass, OrderLink, Stacked } from '../../ops/shared';
import { MESSAGE_STATUS } from './names';

const PURPOSE = { order: 'Order update', marketing: 'Offer or reminder', staff: 'Alert for your team', test: 'Test' } as const;

const Status = ({ message }: { message: WhatsAppMessage }) => <TonePill tone={MESSAGE_STATUS[message.status].tone}>{MESSAGE_STATUS[message.status].label}</TonePill>;

/** Every message, also the ones that were not sent, with the reason. */
export function LogTab({ onChange }: { onChange: () => void }) {
  const canEdit = useAdmin().can('marketing', 'edit');
  const toast = useToast();
  const panel = usePanel<WhatsAppMessage>();
  const [busy, setBusy] = useState<number | null>(null);
  const rules = useAdminData<WhatsAppRule[]>('/whatsapp/rules');
  const list = useAdminList<WhatsAppMessage, unknown, 'status' | 'event' | 'from' | 'to'>('/whatsapp/log', { filters: ['status', 'event', 'from', 'to'], defaults: { sort: 'newest' } });

  async function retry(message: WhatsAppMessage) {
    setBusy(message.id);
    try {
      toast.success((await adminApi.post<{ message: string }>(`/whatsapp/log/${message.id}/retry`)).message);
      panel.close();
      list.reload();
      onChange();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(null);
    }
  }
  const again = (message: WhatsAppMessage) =>
    canEdit &&
    message.can_retry && (
      <Button size="sm" variant="outline" loading={busy === message.id} disabled={busy !== null} onClick={() => void retry(message)}>
        Send again
      </Button>
    );

  const columns: AdminColumn<WhatsAppMessage>[] = [
    {
      key: 'message',
      header: 'Message',
      className: 'min-w-36',
      phone: 'title',
      cell: (message) => (
        <Stacked note={<span className="wrap-anywhere">{message.template}</span>}>
          <button type="button" className={`text-left ${linkClass}`} onClick={() => panel.show(message)}>
            {message.label}
          </button>
        </Stacked>
      ),
    },
    { key: 'to', header: 'To', cell: (message) => <Stacked note={message.customer?.name}><span className="whitespace-nowrap">{readablePhone(message.phone)}</span></Stacked> },
    { key: 'order', header: 'Order', from: 'lg', cell: (message) => (message.order ? <OrderLink number={message.order.order_number} id={message.order.id} /> : <span className="text-ink-500">–</span>) },
    { key: 'created', header: 'Time', className: 'whitespace-nowrap', cell: (message) => dateTime(message.sent_at ?? message.created_at) },
    { key: 'status', header: 'Status', phone: 'aside', cell: (message) => <Status message={message} /> },
    { key: 'reason', header: 'Reason', className: 'min-w-48', cell: (message) => (message.reason ? <span className="text-[13px] wrap-anywhere">{message.reason}</span> : <span className="text-ink-500">–</span>) },
  ];
  if (canEdit && list.rows?.some((message) => message.can_retry)) columns.push({ key: 'actions', header: '', align: 'right', className: 'whitespace-nowrap', cell: again });

  return (
    <Card flush>
      <FilterTabs list={list} name="status" label="Status" tabs={[{ value: '', label: 'All' }, ...Object.entries(MESSAGE_STATUS).map(([value, { label }]) => ({ value, label }))]} />
      <FilterBar list={list} search="Search by number, name or order" filters={[{ name: 'event', label: 'Message', all: 'All messages', options: rules.data?.map(({ event, label }) => ({ value: event, label })) ?? [] }]} dates />
      <DataTable caption="WhatsApp messages" columns={columns} list={list} rowKey={(message) => message.id} empty={<EmptyState compact icon={<MessageCircle />} title="No messages yet" text="As soon as a message is switched on, every order update appears here, with the reason if it was not sent." />} />
      <SlideOver open={panel.open} onClose={panel.close} title={panel.item?.label ?? ''} description={panel.item && PURPOSE[panel.item.purpose]} footer={panel.item && again(panel.item)}>
        {panel.item && <Details message={panel.item} />}
      </SlideOver>
    </Card>
  );
}

function Details({ message }: { message: WhatsAppMessage }) {
  return (
    <div className="grid gap-5">
      <Facts
        rows={[
          ['Status', <Status key="status" message={message} />],
          ['Reason', message.reason],
          ['To', readablePhone(message.phone)],
          ['Customer', message.customer?.name],
          ['Order', message.order && <OrderLink key="order" number={message.order.order_number} id={message.order.id} />],
          ['Written', dateTime(message.created_at)],
          ['Handed to Snapkio', message.sent_at && dateTime(message.sent_at)],
          ['Next try', message.next_at && dateTime(message.next_at)],
          ['Tries', message.attempts || null],
          ['Template', `${message.template} (${message.language})`],
        ]}
      />
      {message.body.length > 0 && (
        <section>
          <h3 className="mb-2 text-[13px] font-semibold text-ink-900">Values in the template</h3>
          <Facts rows={message.body.map((value, i) => [`{{${i + 1}}}`, value])} />
        </section>
      )}
      {message.status === 'sent' && <p className="text-[13px] text-ink-500">Whether it was delivered and read is shown in the inbox of Snapkio.</p>}
    </div>
  );
}
