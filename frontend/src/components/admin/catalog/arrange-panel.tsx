'use client';

import { useEffect, useState } from 'react';
import { SlideOver } from '@/components/admin/kit/slide-over';
import { SortableList } from '@/components/admin/kit/sortable-list';
import { ErrorState, PageSkeleton } from '@/components/admin/kit/states';
import { useToast } from '@/components/providers/toast';
import { Button } from '@/components/ui/button';
import { adminApi } from '@/lib/admin/api';
import { fetchAll } from '@/lib/admin/csv';
import { errorMessage } from '@/lib/api-client';
import type { Query } from '@/lib/query';

interface Sortable {
  id: number;
  sort_order: number;
}

/** Position after the last one, for a new record. */
export const nextOrder = (items: { sort_order: number }[]) => Math.max(0, ...items.map((item) => item.sort_order)) + 1;

interface ArrangePanelProps<T extends Sortable> {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  title: string;
  description?: string;
  /** List endpoint; each record is saved at `${path}/${id}`. */
  path: string;
  query?: Query;
  label: (item: T) => string;
}

/** Saves the position of every record that moved. */
export async function saveOrder<T extends Sortable>(path: string, items: T[]): Promise<void> {
  for (const [i, item] of items.entries()) {
    if (item.sort_order !== i + 1) await adminApi.put(`${path}/${item.id}`, { sort_order: i + 1 });
  }
}

/** Panel to put a whole list in order, for lists that are paged on their own page. Mount it with a fresh key each time it opens. */
export function ArrangePanel<T extends Sortable>({ open, onClose, onSaved, title, description = 'Drag the rows or use the arrows.', path, query, label }: ArrangePanelProps<T>) {
  const toast = useToast();
  const [items, setItems] = useState<T[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const queryText = JSON.stringify(query ?? {});

  useEffect(() => {
    if (!open) return;
    let current = true;
    fetchAll<T>(path, JSON.parse(queryText) as Query)
      .then((rows) => current && setItems(rows))
      .catch((cause: unknown) => current && setError(errorMessage(cause)));
    return () => {
      current = false;
    };
  }, [open, path, queryText]);

  async function save() {
    if (!items) return;
    setSaving(true);
    try {
      await saveOrder(path, items);
      toast.success('Order saved');
      onSaved();
      onClose();
    } catch (cause) {
      toast.error(errorMessage(cause));
    } finally {
      setSaving(false);
    }
  }

  return (
    <SlideOver
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      footer={
        <div className="flex justify-end gap-3">
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={() => void save()} loading={saving} disabled={!items}>
            Save order
          </Button>
        </div>
      }
    >
      {error ? (
        <ErrorState compact message={error} />
      ) : !items ? (
        <PageSkeleton />
      ) : (
        <SortableList label={title} items={items} itemKey={(item) => item.id} itemLabel={label} onChange={setItems} className="space-y-1.5" itemClass="flex min-h-11 items-center gap-3 rounded-xl border border-line bg-surface py-1 pr-1.5 pl-3">
          {(item, index, handle) => (
            <>
              <span className="w-6 text-right text-xs text-ink-500">{index + 1}</span>
              <span className="min-w-0 flex-1 text-sm font-medium break-words text-ink-900">{label(item)}</span>
              {handle}
            </>
          )}
        </SortableList>
      )}
    </SlideOver>
  );
}
