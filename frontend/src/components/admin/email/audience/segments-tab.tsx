'use client';

import { Pencil, Trash2, Users } from 'lucide-react';
import { useState } from 'react';
import { useConfirm } from '@/components/admin/kit/confirm';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { SlideOver } from '@/components/admin/kit/slide-over';
import { Loaded } from '@/components/admin/kit/states';
import { useToast } from '@/components/providers/toast';
import { Button, IconButton } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { adminApi } from '@/lib/admin/api';
import { timeAgo } from '@/lib/admin/dates';
import { rulesText } from '@/lib/admin/email/flow';
import { useEmailSchema } from '@/lib/admin/email/schema';
import { useAdmin } from '@/lib/admin/session';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { number } from '@/lib/format';
import type { Segment } from '@/types/email';
import { SegmentForm } from './segment-form';

/** Audiences with a name, for campaigns that go to the same people again and again. */
export function SegmentsTab() {
  const { conditions } = useEmailSchema();
  const segments = useAdminData<Segment[]>('/email/segments');
  const mayEdit = useAdmin().can('marketing', 'edit');
  const confirm = useConfirm();
  const toast = useToast();
  const [open, setOpen] = useState<Segment | 'new' | null>(null);

  const remove = (segment: Segment) =>
    confirm({
      title: `Delete the audience “${segment.name}”?`,
      text: 'The people stay customers and subscribers. Only this selection is gone.',
      confirmLabel: 'Delete',
      danger: true,
      run: async () => {
        await adminApi.del(`/email/segments/${segment.id}`);
        toast.success('Audience deleted.');
        segments.reload();
      },
    });

  const columns: AdminColumn<Segment>[] = [
    {
      key: 'name',
      header: 'Audience',
      phone: 'title',
      cell: (segment) => (
        <button type="button" onClick={() => setOpen(segment)} className="block max-w-full text-left hover:text-brand-700">
          <span className="block font-medium text-ink-900">{segment.name}</span>
          <span className="line-clamp-2 text-[13px] text-ink-500">{rulesText(segment.rules, conditions) || 'Everybody who agreed to offers'}</span>
        </button>
      ),
    },
    { key: 'count', header: 'People now', align: 'right', cell: (segment) => <b className="text-ink-900">{number(segment.count)}</b> },
    { key: 'updated', header: 'Changed', className: 'whitespace-nowrap', cell: (segment) => timeAgo(segment.updated_at) },
    {
      key: 'actions',
      header: '',
      align: 'right',
      phone: 'aside',
      cell: (segment) =>
        mayEdit && (
          <span className="inline-flex">
            <IconButton size="sm" label={`Change ${segment.name}`} icon={<Pencil size={16} />} onClick={() => setOpen(segment)} />
            <IconButton size="sm" variant="danger" label={`Delete ${segment.name}`} icon={<Trash2 size={16} />} onClick={() => void remove(segment)} />
          </span>
        ),
    },
  ];

  return (
    <>
      <Loaded of={segments}>
        {(list) => (
          <Card flush>
            <div className="flex flex-wrap items-center justify-between gap-3 p-4 sm:px-5">
              <p className="text-sm">Groups of people you write to more than once.</p>
              {mayEdit && list.length > 0 && <Button size="sm" onClick={() => setOpen('new')}>New audience</Button>}
            </div>
            <DataTable caption="Saved audiences" columns={columns} rows={list} rowKey={(segment) => segment.id} empty={<EmptyState compact icon={<Users />} title="No saved audiences yet" text="Save one for people you write to again and again, such as customers of one state or class." action={mayEdit && <Button onClick={() => setOpen('new')}>New audience</Button>} />} />
          </Card>
        )}
      </Loaded>
      <SlideOver open={open !== null} onClose={() => setOpen(null)} title={open === 'new' ? 'New audience' : (open?.name ?? '')}>
        {open && (
          <SegmentForm
            key={open === 'new' ? 'new' : open.id}
            segment={open === 'new' ? null : open}
            onSaved={() => {
              setOpen(null);
              segments.reload();
            }}
          />
        )}
      </SlideOver>
    </>
  );
}
