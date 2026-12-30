'use client';

import { MailCheck, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { FilterBar, FilterTabs } from '@/components/admin/kit/filter-bar';
import { TonePill } from '@/components/admin/kit/status-pill';
import { useToast } from '@/components/providers/toast';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { adminApi } from '@/lib/admin/api';
import { useAdmin } from '@/lib/admin/session';
import { useAdminList } from '@/lib/admin/use-admin-list';
import { errorMessage } from '@/lib/api-client';
import { dateTime, plural } from '@/lib/format';
import type { EmailServer, QueuedMail } from '@/types/admin';
import { Stacked } from '../../ops/shared';

const STATUS = {
  queued: { label: 'Waiting', tone: 'amber' },
  sent: { label: 'Sent', tone: 'mint' },
  failed: { label: 'Failed', tone: 'rose' },
} as const;

/** Every e-mail of the store, with the reason when one did not go out. */
export function QueueCard({ queue, onChange }: { queue: EmailServer['queue']; onChange: () => void }) {
  const canEdit = useAdmin().can('settings', 'edit');
  const toast = useToast();
  const [busy, setBusy] = useState<number | 'all' | null>(null);
  const list = useAdminList<QueuedMail, unknown, 'status'>('/settings/email/queue', { filters: ['status'], defaults: { sort: 'newest' } });

  async function retry(id?: number) {
    setBusy(id ?? 'all');
    try {
      toast.success((await adminApi.post<{ message: string }>('/settings/email/queue/retry', { id })).message);
      list.reload();
      onChange();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(null);
    }
  }

  const columns: AdminColumn<QueuedMail>[] = [
    { key: 'mail', header: 'E-mail', phone: 'title', cell: (mail) => <Stacked note={<span className="break-all">to {mail.to}</span>}><span className="font-medium wrap-anywhere">{mail.subject}</span></Stacked> },
    { key: 'created', header: 'Written', className: 'whitespace-nowrap', cell: (mail) => dateTime(mail.created_at) },
    { key: 'sent', header: 'Sent', from: 'xl', className: 'whitespace-nowrap', cell: (mail) => (mail.sent_at ? dateTime(mail.sent_at) : <span className="text-ink-500">Not yet</span>) },
    {
      key: 'status',
      header: 'Status',
      phone: 'aside',
      cell: (mail) => <TonePill tone={STATUS[mail.status].tone}>{STATUS[mail.status].label}</TonePill>,
    },
    { key: 'error', header: 'Reason', cell: (mail) => (mail.error ? <span className="text-[13px] wrap-anywhere">{mail.error}</span> : <span className="text-ink-500">–</span>) },
  ];
  if (canEdit && list.rows?.some((mail) => mail.status === 'failed')) {
    columns.push({
      key: 'actions',
      header: '',
      align: 'right',
      className: 'whitespace-nowrap',
      cell: (mail) =>
        mail.status === 'failed' && (
          <Button size="sm" variant="outline" loading={busy === mail.id} disabled={busy !== null} onClick={() => void retry(mail.id)}>
            Send again
          </Button>
        ),
    });
  }

  return (
    <Card flush>
      <div className="flex flex-wrap items-start justify-between gap-3 p-4 sm:px-5">
        <div>
          <h2 className="text-base leading-snug">Outgoing e-mails</h2>
          <p className="mt-0.5 text-[13px] text-ink-500">
            {queue.waiting ? `${plural(queue.waiting, 'e-mail')} waiting` : 'Nothing is waiting'} · {plural(queue.sent_today, 'e-mail')} sent today · {queue.failed ? `${queue.failed} failed` : 'none failed'} in the last 7 days
          </p>
        </div>
        {canEdit && queue.failed > 0 && (
          <Button size="sm" variant="outline" icon={<RotateCcw size={15} />} loading={busy === 'all'} disabled={busy !== null} onClick={() => void retry()}>
            Send all failed ones again
          </Button>
        )}
      </div>
      {queue.is_stuck && (
        <Alert tone="warning" title="E-mails are waiting for more than 15 minutes" className="mx-4 mb-4 sm:mx-5">
          The store sends them with a task that must run every minute on your server (cron). Ask your hosting provider to run <code className="text-[13px] break-all">php backend/bin/console.php cron</code> every minute.
        </Alert>
      )}
      <FilterTabs list={list} name="status" label="Status" tabs={[{ value: '', label: 'All' }, ...Object.entries(STATUS).map(([value, { label }]) => ({ value, label }))]} />
      <FilterBar list={list} search="Search by address or subject" />
      <DataTable caption="Outgoing e-mails" columns={columns} list={list} rowKey={(mail) => mail.id} empty={<EmptyState compact icon={<MailCheck />} title="No e-mails yet" text="Order confirmations and other messages appear here as soon as the store writes them." />} />
    </Card>
  );
}
