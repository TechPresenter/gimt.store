'use client';

import { EllipsisVertical } from 'lucide-react';
import { Dropdown, type MenuItem } from '@/components/ui/dropdown';

/** "⋮" at the end of a table row. Falsy entries are left out, so items can depend on permissions. */
export function RowMenu({ name, items }: { name: string; items: (MenuItem | false)[] }) {
  return (
    <Dropdown
      label={`Actions for ${name}`}
      align="end"
      trigger={<EllipsisVertical size={18} aria-hidden />}
      triggerClass="inline-flex size-9 align-middle items-center justify-center rounded-lg text-ink-600 transition-colors hover:bg-brand-50 hover:text-brand-700"
      items={items.filter((item) => item !== false)}
    />
  );
}

/** The store opens beside the admin panel, so unsaved work and list filters stay. */
export const openInStore = (path: string) => void window.open(path, '_blank', 'noopener');
