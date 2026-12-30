'use client';

import { useState } from 'react';
import { useToast } from '@/components/providers/toast';
import { Button } from '@/components/ui/button';
import { useUnsavedWarning } from '@/lib/admin/use-unsaved-warning';
import { errorMessage } from '@/lib/api-client';

interface OrderBarProps {
  /** Shown while the order on screen differs from the saved one. */
  changed: boolean;
  onDiscard: () => void;
  onSave: () => Promise<unknown>;
}

/** Records in the order on screen, which is a list of ids. Records added since stand at the end. */
export function inOrder<T extends { id: number }>(items: T[], order: number[] | null): T[] {
  if (!order) return items;
  const place = new Map(order.map((id, i) => [id, i]));
  const placeOf = (item: T) => place.get(item.id) ?? order.length;
  return [...items].sort((a, b) => placeOf(a) - placeOf(b));
}

/** Bar at the bottom to save a changed order. */
export function OrderBar({ changed, onDiscard, onSave }: OrderBarProps) {
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  useUnsavedWarning(changed && !saving);
  if (!changed) return null;

  async function save() {
    setSaving(true);
    try {
      await onSave();
      toast.success('Order saved');
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div role="region" aria-label="Changed order" className="sticky bottom-0 z-20 -mx-4 mt-4 flex flex-wrap items-center gap-3 border-t border-line bg-surface/95 px-4 py-3 backdrop-blur lg:-mx-5 lg:px-5">
      <p className="text-sm font-medium text-ink-900">The order has changed.</p>
      <div className="ml-auto flex gap-3">
        <Button variant="outline" disabled={saving} onClick={onDiscard}>
          Discard
        </Button>
        <Button loading={saving} onClick={() => void save()}>
          Save order
        </Button>
      </div>
    </div>
  );
}
