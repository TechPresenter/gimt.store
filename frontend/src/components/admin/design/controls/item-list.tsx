'use client';

import { ArrowDown, ArrowUp, ChevronDown, Copy, EllipsisVertical, Eye, EyeOff, GripVertical, Plus, Trash2, TriangleAlert } from 'lucide-react';
import { useState, type ComponentProps, type ReactNode } from 'react';
import { IconButton } from '@/components/ui/button';
import { Switch } from '@/components/ui/choice';
import { Dropdown, type MenuItem } from '@/components/ui/dropdown';
import { cn } from '@/lib/cn';
import { useControls } from './context';
import { newId } from './ids';
import { moved, useSortable } from './sortable';

export interface ItemListProps<T extends { id: string; hidden?: boolean; active?: boolean }> {
  /** Accessible name of the list. */
  label: string;
  items: T[];
  onChange(items: T[]): void;
  /** Heading of a row. */
  title: (item: T, index: number) => string;
  /** Small muted line under the title. */
  note?: (item: T, index: number) => ReactNode;
  /** Picture, icon or colour at the start of a row, about 36 px. */
  thumb?: (item: T, index: number) => ReactNode;
  /** Form of the opened row. Without it a click on a row only calls onOpenChange, so the row counts as selected. */
  children?: (item: T, index: number) => ReactNode;
  /** Id of the opened or selected row, when the parent controls it. */
  open?: string | null;
  onOpenChange?(id: string | null): void;
  /** Adds a row; leave it out when rows are added in another way. */
  onAdd?: () => void;
  addLabel?: string;
  max?: number;
  /** Rows have `hidden: boolean`, shown as an eye button. */
  canHide?: boolean;
  /** Rows have `active: boolean`, shown as a switch. */
  canSwitch?: boolean;
  canDuplicate?: boolean;
  canSort?: boolean;
  canDelete?: boolean;
  /** Controls at the end of a row. */
  aside?: (item: T, index: number) => ReactNode;
  /** Further entries for the menu of a row. */
  actions?: (item: T, index: number) => MenuItem[];
  /** Number of problems inside a row. */
  problems?: (item: T, index: number) => number;
  /** Shown while there are no rows. */
  empty?: ReactNode;
  disabled?: boolean;
}

/** Rows to sort, open, hide, duplicate and delete. */
export function ItemList<T extends { id: string; hidden?: boolean; active?: boolean }>(props: ItemListProps<T>) {
  const { label, items, onChange, title, note, thumb, children, onAdd, addLabel = 'Add', max = Infinity, canHide, canSwitch, canDuplicate = true, canSort = true, canDelete = true, aside, actions, problems, empty } = props;
  const controls = useControls();
  const off = props.disabled ?? controls.disabled;
  const [own, setOwn] = useState<string | null>(null);
  const open = props.open === undefined ? own : props.open;
  const setOpen = (id: string | null) => {
    setOwn(id);
    props.onOpenChange?.(id);
  };
  const nameOf = (index: number) => (items[index] && title(items[index], index)) || `Entry ${index + 1}`;
  const sort = useSortable({ count: items.length, nameOf, onStart: () => children && setOpen(null), onMove: (from, to) => onChange(moved(items, from, to)) });
  const isFull = items.length >= max;

  function duplicate(item: T, index: number) {
    const copy = { ...structuredClone(item), id: newId(item.id.replace(/-[^-]*$/, '') || 'item') };
    onChange(items.toSpliced(index + 1, 0, copy));
    setOpen(copy.id);
  }
  const switchIt = (item: T, active: boolean) => onChange(items.map((other) => (other === item ? { ...item, active } : other)));
  const hide = (item: T) => onChange(items.map((other) => (other === item ? { ...item, hidden: !item.hidden } : other)));
  const menu = (item: T, index: number): (MenuItem | null)[] => [
    ...(actions?.(item, index) ?? []),
    ...(canDuplicate ? [{ label: 'Duplicate', icon: <Copy size={16} />, disabled: isFull, onSelect: () => duplicate(item, index) }] : []),
    ...(canHide ? [{ label: item.hidden ? 'Show' : 'Hide', icon: item.hidden ? <Eye size={16} /> : <EyeOff size={16} />, onSelect: () => hide(item) }] : []),
    ...(canSort
      ? [
          { label: 'Move up', icon: <ArrowUp size={16} />, disabled: index === 0, onSelect: () => onChange(moved(items, index, index - 1)) },
          { label: 'Move down', icon: <ArrowDown size={16} />, disabled: index === items.length - 1, onSelect: () => onChange(moved(items, index, index + 1)) },
        ]
      : []),
    ...(canDelete ? [null, { label: 'Delete', icon: <Trash2 size={16} />, danger: true, onSelect: () => onChange(items.filter((other) => other !== item)) }] : []),
  ];

  return (
    <div className="grid grid-cols-1 gap-2">
      {items.length > 0 ? (
        <ul ref={sort.list} aria-label={label} className="grid grid-cols-1 gap-1.5">
          {items.map((item, index) => {
            const isOpen = open === item.id;
            const name = nameOf(index);
            const count = problems?.(item, index) ?? 0;
            const small = note?.(item, index);
            return (
              <li key={item.id} style={sort.styleOf(index)} className={cn('min-w-0 rounded-xl border bg-surface', isOpen ? 'border-brand-400 shadow-card' : 'border-line hover:border-brand-300', sort.isDragged(index) && 'shadow-lift')}>
                <div className="flex min-h-12 items-center pr-1">
                  {off || !canSort ? <span className="w-2.5" /> : <Grip {...sort.grip(index)} />}
                  <button type="button" aria-expanded={children ? isOpen : undefined} aria-current={!children && isOpen ? 'true' : undefined} onClick={() => setOpen(isOpen && children ? null : item.id)} className={cn('flex min-w-0 flex-1 items-center gap-2.5 rounded-lg py-1.5 text-left focus-visible:-outline-offset-2', (item.hidden || (canSwitch && !item.active)) && 'opacity-55')}>
                    {thumb?.(item, index)}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-semibold text-ink-900">{name}</span>
                      {small && <span className="block truncate text-xs text-ink-500">{small}</span>}
                    </span>
                    {count > 0 && (
                      <span className="flex shrink-0 items-center gap-1 rounded-full bg-rose-soft px-1.5 py-0.5 text-xs font-semibold text-rose">
                        <TriangleAlert size={12} aria-hidden /> {count}
                        <span className="sr-only">to fill in</span>
                      </span>
                    )}
                    {children && <ChevronDown size={16} aria-hidden className={cn('shrink-0 text-ink-500 transition-transform', isOpen && 'rotate-180')} />}
                  </button>
                  {aside?.(item, index)}
                  {canSwitch && <Switch hideLabel label={`${name}: switched on`} checked={!!item.active} disabled={off} onChange={(on) => switchIt(item, on)} className="mx-1 gap-0!" />}
                  {!off && canHide && <IconButton size="sm" label={item.hidden ? `Show ${name}` : `Hide ${name}`} icon={item.hidden ? <EyeOff size={16} /> : <Eye size={16} />} aria-pressed={!!item.hidden} onClick={() => hide(item)} className={item.hidden ? 'text-ink-500!' : ''} />}
                  {!off && menu(item, index).length > 0 && <Dropdown align="end" label={`More for ${name}`} trigger={<EllipsisVertical size={16} />} triggerClass="flex size-8 shrink-0 items-center justify-center rounded-lg text-ink-600 hover:bg-brand-50 hover:text-brand-700" items={menu(item, index)} />}
                </div>
                {isOpen && children && <div className="rounded-b-xl border-t border-line px-3 pt-3 pb-4">{children(item, index)}</div>}
              </li>
            );
          })}
        </ul>
      ) : (
        empty
      )}
      <p role="status" className="sr-only">{sort.status}</p>
      {!off && onAdd && (
        <div>
          <button type="button" disabled={isFull} onClick={onAdd} className="flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-brand-300 px-3 text-[13px] font-semibold text-brand-700 transition-colors enabled:hover:border-brand-500 enabled:hover:bg-brand-50 disabled:cursor-not-allowed disabled:opacity-50">
            <Plus size={16} aria-hidden /> {addLabel}
          </button>
          {isFull && <p className="mt-1 text-xs text-ink-500">{max} is the most that fits here.</p>}
        </div>
      )}
    </div>
  );
}

/** Handle to drag a row with; spread `grip(index)` of useSortable on it. */
export const Grip = ({ className, ...props }: ComponentProps<'button'>) => (
  <button type="button" {...props} className={cn('flex h-9 w-7 shrink-0 cursor-grab touch-none items-center justify-center rounded-lg text-ink-500/70 hover:text-brand-700 active:cursor-grabbing', className)}>
    <GripVertical size={16} aria-hidden />
  </button>
);
