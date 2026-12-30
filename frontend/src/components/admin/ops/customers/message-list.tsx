'use client';

import { Mail, MessageSquare } from 'lucide-react';
import { useState } from 'react';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { FilterBar, FilterTabs } from '@/components/admin/kit/filter-bar';
import { PageHeader } from '@/components/admin/kit/page-header';
import { SlideOver, usePanel } from '@/components/admin/kit/slide-over';
import { StatusPill } from '@/components/admin/kit/status-pill';
import { useToast } from '@/components/providers/toast';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Field } from '@/components/ui/field';
import { Textarea } from '@/components/ui/input';
import { adminApi } from '@/lib/admin/api';
import { timeAgo } from '@/lib/admin/dates';
import { useAdmin } from '@/lib/admin/session';
import { statusOptions, STATUS_SETS } from '@/lib/admin/status';
import { useAdminList } from '@/lib/admin/use-admin-list';
import { errorMessage } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { dateTime } from '@/lib/format';
import { readablePhone } from '@/lib/phone';
import type { ContactMessage } from '@/types/admin';
import { ContactButtons, Facts, OrderLink, Stacked } from '../shared';

type Status = ContactMessage['status'];

export function MessageList() {
  const panel = usePanel<ContactMessage>();
  const list = useAdminList<ContactMessage, unknown, 'status'>('/messages', { filters: ['status'], defaults: { sort: 'newest' } });

  const columns: AdminColumn<ContactMessage>[] = [
    {
      key: 'subject',
      header: 'Message',
      phone: 'title',
      cell: (m) => (
        <button type="button" onClick={() => panel.show(m)} className="block w-full text-left hover:text-brand-700">
          <span className={cn('block', m.status === 'new' ? 'font-semibold' : 'font-medium')}>{m.subject}</span>
          <span className="line-clamp-1 text-[13px] text-ink-500">{m.message}</span>
        </button>
      ),
    },
    { key: 'from', header: 'From', cell: (m) => <Stacked note={<span className="md:whitespace-nowrap max-md:break-all">{m.email}</span>}>{m.name}</Stacked> },
    { key: 'order', header: 'Order', from: 'lg', cell: (m) => (m.order_number ? <OrderLink number={m.order_number} /> : <span className="text-ink-500">None</span>) },
    { key: 'date', header: 'Received', className: 'whitespace-nowrap', cell: (m) => <span title={dateTime(m.created_at)}>{timeAgo(m.created_at)}</span> },
    { key: 'status', header: 'Status', phone: 'aside', cell: (m) => <StatusPill set="message" value={m.status} /> },
  ];

  return (
    <>
      <PageHeader title="Messages" />
      <Card flush>
        <FilterTabs list={list} name="status" label="Status" tabs={[{ value: '', label: 'All' }, ...statusOptions('message')]} />
        <FilterBar list={list} search="Search by name, e-mail, order or text" />
        <DataTable caption="Messages" columns={columns} list={list} rowKey={(m) => m.id} empty={<EmptyState compact icon={<MessageSquare />} title="No messages yet" text="Messages from the contact page of the store arrive here." />} />
      </Card>
      {panel.item && (
        <MessagePanel
          key={panel.key}
          open={panel.open}
          onClose={panel.close}
          message={panel.item}
          onSaved={(saved) => {
            if (list.filters.status) list.reload();
            else list.setRows((rows) => rows.map((row) => (row.id === saved.id ? saved : row)));
          }}
        />
      )}
    </>
  );
}

interface MessagePanelProps {
  open: boolean;
  onClose: () => void;
  message: ContactMessage;
  onSaved: (message: ContactMessage) => void;
}

function MessagePanel({ open, onClose, message, onSaved }: MessagePanelProps) {
  const { can, refresh } = useAdmin();
  const toast = useToast();
  const canEdit = can('customers', 'edit');
  const [current, setCurrent] = useState(message);
  const [note, setNote] = useState(message.admin_note ?? '');
  const [busy, setBusy] = useState<Status | 'note' | null>(null);
  const noteChanged = note.trim() !== (current.admin_note ?? '');

  async function save(change: { status?: Status; admin_note?: string }) {
    setBusy(change.status ?? 'note');
    try {
      const saved = await adminApi.patch<ContactMessage>(`/messages/${message.id}`, change);
      setCurrent(saved);
      onSaved(saved);
      refresh();
      toast.success(change.status ? `Marked as ${STATUS_SETS.message[change.status].label.toLowerCase()}` : 'Note saved');
      if (change.status) onClose();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(null);
    }
  }

  const mark = (status: Status, label: string, primary = false) =>
    current.status !== status && (
      <Button key={status} variant={primary ? 'primary' : 'outline'} loading={busy === status} disabled={!!busy} onClick={() => void save({ status, ...(noteChanged && { admin_note: note }) })}>
        {label}
      </Button>
    );

  return (
    <SlideOver
      open={open}
      onClose={onClose}
      title={message.subject}
      description={`${message.name} · ${dateTime(message.created_at)}`}
      footer={
        canEdit && (
          <div className="flex flex-wrap justify-end gap-3">
            {mark('new', 'Mark as new')}
            {mark('closed', 'Close')}
            {mark('replied', 'Mark as replied', true)}
          </div>
        )
      }
    >
      <div className="grid gap-5">
        <p className="rounded-xl bg-soft px-4 py-3.5 text-[15px] leading-relaxed whitespace-pre-line text-ink-900">{message.message}</p>
        <Facts
          rows={[
            ['Status', <StatusPill key="status" set="message" value={current.status} />],
            ['E-mail', <span key="email" className="break-all">{message.email}</span>],
            ['Phone', message.phone && readablePhone(message.phone)],
            ['Order', message.order_number && <OrderLink key="order" number={message.order_number} />],
          ]}
        />
        <div>
          <ContactButtons email={message.email} phone={message.phone} subject={`Re: ${message.subject}`} />
          <p className="mt-2 flex items-start gap-1.5 text-[13px] text-ink-500">
            <Mail size={14} aria-hidden className="mt-0.5 shrink-0" /> Your answer is written in your own mail program. Mark the message as replied afterwards.
          </p>
        </div>
        {canEdit ? (
          <div className="grid gap-2">
            <Field label="Internal note" hint="Only staff can read this.">
              <Textarea rows={3} maxLength={5000} value={note} onChange={(e) => setNote(e.target.value)} />
            </Field>
            {noteChanged && (
              <Button size="sm" variant="outline" className="justify-self-end" loading={busy === 'note'} disabled={!!busy} onClick={() => void save({ admin_note: note })}>
                Save note
              </Button>
            )}
          </div>
        ) : (
          current.admin_note && <Facts rows={[['Internal note', current.admin_note]]} />
        )}
      </div>
    </SlideOver>
  );
}
