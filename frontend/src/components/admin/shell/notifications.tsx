'use client';

import { Bell, BellOff, Boxes, Mail, MessageSquareQuote, School, ShoppingCart, Star, Store, Undo2, type LucideIcon } from 'lucide-react';
import { useToast } from '@/components/providers/toast';
import { CountBadge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { adminApi } from '@/lib/admin/api';
import { timeAgo } from '@/lib/admin/dates';
import { useAdmin } from '@/lib/admin/session';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { useLeave } from '@/lib/admin/use-unsaved-warning';
import { errorMessage } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import type { AdminNotification } from '@/types/admin';
import { Popover } from '@/components/ui/popover';
import { ErrorState } from '../kit/states';

const ICONS: Record<string, LucideIcon> = { order: ShoppingCart, return: Undo2, low_stock: Boxes, bulk_quote: School, review: Star, vendor: Store, contact: Mail };

export function Notifications({ triggerClass }: { triggerClass: string }) {
  const unread = useAdmin().counts.unread_notifications;
  return (
    <Popover
      label={unread ? `Notifications, ${unread} unread` : 'Notifications'}
      iconOnly
      placement="bottom-end"
      panelClass="w-[24rem]"
      triggerClass={triggerClass}
      trigger={
        <>
          <Bell size={21} aria-hidden />
          <CountBadge count={unread} className="absolute top-0.5 right-0.5 h-4.5! min-w-4.5! text-[10.5px]!" />
        </>
      }
    >
      {(close) => <Panel unread={unread} onClose={close} />}
    </Popover>
  );
}

function Panel({ unread, onClose }: { unread: number; onClose: () => void }) {
  const leave = useLeave();
  const toast = useToast();
  const { refresh } = useAdmin();
  const { data, error, reload, setData } = useAdminData<AdminNotification[]>('/notifications', { per_page: 20 });

  /** Without ids: all of them. */
  function markRead(ids?: number[]) {
    if (data) setData(data.map((item) => (!ids || ids.includes(item.id) ? { ...item, read: true } : item)));
    adminApi.post('/notifications/read', ids ? { ids } : {}).then(refresh, (cause: unknown) => {
      toast.error(errorMessage(cause));
      reload();
    });
  }

  return (
    <>
      <div className="flex min-h-13 items-center justify-between gap-3 border-b border-line py-1.5 pr-2 pl-4">
        <h2 className="text-base">Notifications</h2>
        {unread > 0 && (
          <button type="button" onClick={() => markRead()} className="min-h-9 rounded-lg px-2.5 text-[13px] font-semibold text-brand-700 hover:bg-brand-50">
            Mark all as read
          </button>
        )}
      </div>
      <div className="max-h-[min(28rem,70dvh)] overflow-y-auto overscroll-contain">
        {error ? (
          <ErrorState compact message={error.message} onRetry={reload} />
        ) : !data ? (
          <div role="status" aria-label="Loading" className="space-y-3 p-4">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-12 rounded-lg" />
            ))}
          </div>
        ) : !data.length ? (
          <EmptyState compact icon={<BellOff />} title="Nothing new" text="New orders, reviews and enquiries appear here." />
        ) : (
          <ul className="divide-y divide-line">
            {data.map((item) => {
              const Icon = ICONS[item.type] ?? MessageSquareQuote;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => {
                      if (!item.read) markRead([item.id]);
                      if (!item.link) return;
                      onClose();
                      void leave(item.link);
                    }}
                    className={cn('flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-soft focus-visible:-outline-offset-2', !item.read && 'bg-brand-50/60')}
                  >
                    <span aria-hidden className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand-100 text-brand-700">
                      <Icon size={18} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={cn('block text-sm text-ink-900', !item.read && 'font-semibold')}>{item.title}</span>
                      {item.body && <span className="mt-0.5 line-clamp-2 block text-[13px] text-ink-600">{item.body}</span>}
                      <span className="mt-0.5 block text-xs text-ink-500">{timeAgo(item.created_at)}</span>
                    </span>
                    {!item.read && (
                      <span className="mt-2 size-2 shrink-0 rounded-full bg-brand-600">
                        <span className="sr-only">Unread</span>
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </>
  );
}
