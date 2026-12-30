'use client';

import { Check, EllipsisVertical, ExternalLink, House, MessageSquareReply, Star, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { useConfirm } from '@/components/admin/kit/confirm';
import { DataTable, type AdminColumn, type BulkAction } from '@/components/admin/kit/data-table';
import { FilterBar, FilterTabs } from '@/components/admin/kit/filter-bar';
import { TextareaField } from '@/components/admin/kit/form';
import { PageHeader } from '@/components/admin/kit/page-header';
import { usePanel } from '@/components/admin/kit/slide-over';
import { StatusPill, TonePill } from '@/components/admin/kit/status-pill';
import { useToast } from '@/components/providers/toast';
import { Button, buttonClass } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dropdown } from '@/components/ui/dropdown';
import { EmptyState } from '@/components/ui/empty-state';
import { Select } from '@/components/ui/input';
import { MediaImage } from '@/components/ui/media-image';
import { Stars } from '@/components/ui/stars';
import { adminApi } from '@/lib/admin/api';
import { useAdmin } from '@/lib/admin/session';
import { statusOptions } from '@/lib/admin/status';
import { useAdminForm } from '@/lib/admin/use-admin-form';
import { useAdminList } from '@/lib/admin/use-admin-list';
import { errorMessage } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { date, plural } from '@/lib/format';
import { routes } from '@/lib/urls';
import type { AdminReview } from '@/types/admin';
import { FormDialog } from '../shared';

type Change = Partial<Pick<AdminReview, 'status' | 'is_featured' | 'admin_reply'>>;

const patch = (id: number, change: Change) => adminApi.patch<AdminReview>(`/reviews/${id}`, change);

export function ReviewList() {
  const { can, refresh } = useAdmin();
  const toast = useToast();
  const confirm = useConfirm();
  const canEdit = can('reviews', 'edit');
  const reply = usePanel<AdminReview>();
  const [busy, setBusy] = useState<string | null>(null);
  const list = useAdminList<AdminReview, unknown, 'status' | 'rating'>('/reviews', { filters: ['status', 'rating'], defaults: { status: 'pending', sort: 'newest' } });

  /** A review that no longer fits the open tab leaves the list; otherwise it is updated on the spot. */
  function changed(review: AdminReview) {
    if (list.filters.status && review.status !== list.filters.status) list.reload();
    else list.setRows((rows) => rows.map((row) => (row.id === review.id ? review : row)));
    refresh();
  }

  async function change(review: AdminReview, next: Change, message: string) {
    setBusy(`${review.id}${next.status ?? ''}`);
    try {
      changed(await patch(review.id, next));
      toast.success(message);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(null);
    }
  }

  const remove = (review: AdminReview) =>
    confirm({
      title: `Delete the review by ${review.author_name}?`,
      text: 'It is gone for good and the rating of the product is worked out again. To only hide it, reject it instead.',
      confirmLabel: 'Delete review',
      danger: true,
      run: async () => {
        await adminApi.del(`/reviews/${review.id}`);
        list.reload();
        refresh();
      },
    });

  const bulk = (label: string, status: 'approved' | 'rejected', icon: React.ReactNode): BulkAction<AdminReview> => ({
    label,
    icon,
    run: async (rows) => {
      let failed = 0;
      let reason = '';
      for (const review of rows) {
        await patch(review.id, { status }).catch((error: unknown) => {
          failed++;
          reason = errorMessage(error);
        });
      }
      if (failed < rows.length) toast.success(`${plural(rows.length - failed, 'review')} ${status}`);
      if (failed) toast.error(`${plural(failed, 'review')} not changed. ${reason}`);
      list.reload();
      refresh();
    },
  });

  const columns: AdminColumn<AdminReview>[] = [
    {
      key: 'review',
      header: 'Review',
      phone: 'title',
      className: 'py-3.5!',
      cell: (r) => (
        <div className="flex gap-3.5">
          <MediaImage src={r.product.image} alt="" width={48} height={48} className="size-12 shrink-0 rounded-md border border-line bg-white object-contain max-sm:hidden" />
          <div className="min-w-0 max-w-[46rem]">
            <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <Stars value={r.rating} size={15} />
              {r.title && <b className="font-semibold">{r.title}</b>}
            </p>
            {r.body && <p className="mt-1 leading-relaxed whitespace-pre-line text-ink-600">{r.body}</p>}
            <p className="mt-1.5 text-[13px] text-ink-500">
              <b className="font-medium text-ink-900">{r.author_name}</b> on{' '}
              <a href={routes.product(r.product.slug)} target="_blank" rel="noreferrer" className="font-medium text-brand-700 hover:underline">
                {r.product.name}
              </a>
              , {date(r.created_at)}
            </p>
            {(r.is_verified || r.is_featured || r.is_demo) && (
              <p className="mt-1.5 flex flex-wrap gap-1.5">
                {r.is_verified && <TonePill tone="mint" className="py-0.5! text-xs!">Bought here</TonePill>}
                {r.is_featured && <TonePill tone="brand" className="py-0.5! text-xs!">On the homepage</TonePill>}
                {r.is_demo && <TonePill tone="gray" className="py-0.5! text-xs!">Demo</TonePill>}
              </p>
            )}
            {r.admin_reply && (
              <p className="mt-2 border-l-2 border-brand-300 pl-3 text-[13px] whitespace-pre-line text-ink-600">
                <b className="font-semibold text-ink-900">Your reply:</b> {r.admin_reply}
              </p>
            )}
          </div>
        </div>
      ),
    },
    { key: 'status', header: 'Status', phone: 'aside', cell: (r) => <StatusPill set="review" value={r.status} /> },
  ];
  if (canEdit) {
    columns.push({
      key: 'actions',
      header: '',
      align: 'right',
      cell: (r) => (
        <div className="flex items-center justify-end gap-2">
          {r.status !== 'approved' && (
            <Button size="sm" icon={<Check size={15} />} loading={busy === `${r.id}approved`} disabled={!!busy} onClick={() => void change(r, { status: 'approved' }, 'Review approved, it is now in the store')}>
              Approve
            </Button>
          )}
          {r.status !== 'rejected' && (
            <Button size="sm" variant="outline" icon={<X size={15} />} loading={busy === `${r.id}rejected`} disabled={!!busy} onClick={() => void change(r, { status: 'rejected' }, 'Review rejected')}>
              Reject
            </Button>
          )}
          <Dropdown
            align="end"
            label={`More for the review by ${r.author_name}`}
            triggerClass={buttonClass({ variant: 'ghost', size: 'sm' }, 'px-2!')}
            trigger={<EllipsisVertical size={18} aria-hidden />}
            items={[
              { label: r.admin_reply ? 'Edit reply' : 'Reply', icon: <MessageSquareReply size={17} />, onSelect: () => reply.show(r) },
              { label: r.is_featured ? 'Take off the homepage' : 'Show on the homepage', icon: <House size={17} />, disabled: r.status !== 'approved', onSelect: () => void change(r, { is_featured: !r.is_featured }, r.is_featured ? 'No longer on the homepage' : 'Shown on the homepage') },
              { label: 'Open product', icon: <ExternalLink size={17} />, href: routes.product(r.product.slug) },
              null,
              { label: 'Delete', icon: <Trash2 size={17} />, danger: true, onSelect: () => void remove(r) },
            ]}
          />
        </div>
      ),
    });
  }

  return (
    <>
      <PageHeader title="Reviews" />
      <Card flush>
        <FilterTabs list={list} name="status" label="Status" tabs={[...statusOptions('review'), { value: '', label: 'All' }]} />
        <FilterBar list={list} search="Search by product, person or text" filters={[{ name: 'rating', label: 'Rating', all: 'All ratings', options: [5, 4, 3, 2, 1].map((stars) => ({ value: String(stars), label: plural(stars, 'star') })) }]}>
          <Select
            aria-label="Sort by"
            value={list.sort}
            onChange={(e) => list.set({ sort: e.target.value })}
            options={[
              { value: 'newest', label: 'Newest first' },
              { value: 'lowest', label: 'Lowest rating first' },
              { value: 'highest', label: 'Highest rating first' },
            ]}
          />
        </FilterBar>
        <DataTable
          caption="Reviews"
          columns={columns}
          list={list}
          rowKey={(r) => r.id}
          rowClass={() => cn('[&>td]:align-top', canEdit && '[&>td:first-child]:pt-2')}
          bulkActions={canEdit ? [bulk('Approve', 'approved', <Check key="a" size={16} />), bulk('Reject', 'rejected', <X key="r" size={16} />)] : undefined}
          empty={<EmptyState compact icon={<Star />} title={list.filters.status === 'pending' ? 'All caught up' : 'No reviews here'} text={list.filters.status === 'pending' ? 'No review is waiting for your decision.' : 'Customers can review what they bought after delivery.'} />}
        />
      </Card>
      {reply.item && <ReplyDialog key={reply.key} open={reply.open} onClose={reply.close} review={reply.item} onSaved={changed} />}
    </>
  );
}

function ReplyDialog({ open, onClose, review, onSaved }: { open: boolean; onClose: () => void; review: AdminReview; onSaved: (review: AdminReview) => void }) {
  const form = useAdminForm({
    initial: { admin_reply: review.admin_reply ?? '' },
    save: (values) => patch(review.id, values),
    savedMessage: 'Reply saved',
    warnUnsaved: false,
    onSaved: (saved) => {
      onSaved(saved);
      onClose();
    },
  });
  return (
    <FormDialog open={open} onClose={onClose} title={`Reply to ${review.author_name}`} description="Everybody can read your reply below the review." form={form} saveLabel="Save reply">
      <blockquote className="rounded-xl bg-soft px-4 py-3 text-sm">
        <Stars value={review.rating} size={14} />
        <span className="mt-1 block text-ink-900">{review.body ?? review.title}</span>
      </blockquote>
      <TextareaField form={form} name="admin_reply" label="Your reply" hint="Leave it empty to remove the reply." rows={4} max={2000} />
    </FormDialog>
  );
}
