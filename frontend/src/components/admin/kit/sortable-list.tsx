'use client';

import { ArrowDown, ArrowUp, GripVertical } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { IconButton } from '@/components/ui/button';
import { cn } from '@/lib/cn';

interface SortableListProps<T> {
  /** Accessible name of the list. */
  label: string;
  items: T[];
  itemKey: (item: T) => string | number;
  /** Used in "Move … up". */
  itemLabel: (item: T) => string;
  onChange: (items: T[]) => void;
  /** `handle` holds the grip and the move buttons; place it anywhere in the row. */
  children: (item: T, index: number, handle: ReactNode) => ReactNode;
  disabled?: boolean;
  className?: string;
  itemClass?: string;
}

/** List that can be reordered by dragging the grip or with buttons, which also work on phones and with a keyboard. */
export function SortableList<T>({ label, items, itemKey, itemLabel, onChange, children, disabled, className, itemClass }: SortableListProps<T>) {
  const [dragged, setDragged] = useState<string | number | null>(null);
  const [armed, setArmed] = useState<string | number | null>(null);

  function move(from: number, to: number) {
    if (from === to || to < 0 || to >= items.length) return;
    const next = [...items];
    next.splice(to, 0, ...next.splice(from, 1));
    onChange(next);
  }

  return (
    <ul aria-label={label} className={className}>
      {items.map((item, index) => {
        const key = itemKey(item);
        const handle = disabled ? null : (
          <span className="flex shrink-0 items-center">
            <span aria-hidden onPointerDown={() => setArmed(key)} onPointerUp={() => setArmed(null)} className="flex size-8 cursor-grab items-center justify-center text-ink-500 max-md:hidden">
              <GripVertical size={18} />
            </span>
            <IconButton size="sm" label={`Move ${itemLabel(item)} up`} icon={<ArrowUp size={16} />} disabled={index === 0} onClick={() => move(index, index - 1)} />
            <IconButton size="sm" label={`Move ${itemLabel(item)} down`} icon={<ArrowDown size={16} />} disabled={index === items.length - 1} onClick={() => move(index, index + 1)} />
          </span>
        );
        return (
          <li
            key={key}
            // Only the grip starts a drag, so text in the row can still be selected.
            draggable={armed === key}
            onDragStart={(e) => {
              e.dataTransfer.effectAllowed = 'move';
              setDragged(key);
            }}
            onDragEnter={() => dragged !== null && dragged !== key && move(items.findIndex((other) => itemKey(other) === dragged), index)}
            onDragOver={(e) => dragged !== null && e.preventDefault()}
            onDrop={(e) => e.preventDefault()}
            onDragEnd={() => {
              setDragged(null);
              setArmed(null);
            }}
            className={cn(itemClass, dragged === key && 'opacity-50')}
          >
            {children(item, index, handle)}
          </li>
        );
      })}
    </ul>
  );
}
