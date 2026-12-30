'use client';

import { ChevronDown, ExternalLink, FolderTree, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { PageHeader } from '@/components/admin/kit/page-header';
import { usePanel } from '@/components/admin/kit/slide-over';
import { SortableList } from '@/components/admin/kit/sortable-list';
import { Loaded } from '@/components/admin/kit/states';
import { TonePill } from '@/components/admin/kit/status-pill';
import { Button, IconButton } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { adminApi } from '@/lib/admin/api';
import { useAdmin } from '@/lib/admin/session';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { useAdminOptions } from '@/lib/admin/use-admin-options';
import { cn } from '@/lib/cn';
import { plural } from '@/lib/format';
import type { AdminCategory } from '@/types/admin';
import { LookTile } from '../look-fields';
import { nextOrder } from '../arrange-panel';
import { inOrder, OrderBar } from '../order-bar';
import { ProductCount, useDelete } from '../record';
import { openInStore, RowMenu } from '../row-menu';
import { CategoryPanel } from './category-panel';

export function CategoryPage() {
  const saved = useAdminData<AdminCategory[]>('/categories');
  const options = useAdminOptions();
  const { can } = useAdmin();
  const editable = can('categories', 'edit');
  const panel = usePanel<Partial<AdminCategory>>({ newFromUrl: true });
  const remove = useDelete();
  /** Ids in their new order; null = as saved. */
  const [order, setOrder] = useState<number[] | null>(null);
  const [closed, setClosed] = useState<number[]>([]);
  const [query, setQuery] = useState('');

  const tree = inOrder(saved.data ?? [], order).map((main) => ({ ...main, children: inOrder(main.children, order) }));
  const reorder = (next: AdminCategory[]) => setOrder(next.flatMap((main) => [main.id, ...main.children.map((child) => child.id)]));
  const words = query.trim().toLowerCase();
  const matches = (category: AdminCategory) => category.name.toLowerCase().includes(words) || category.slug.includes(words);
  const shown = !words ? tree : tree.flatMap((main) => (matches(main) ? [main] : main.children.some(matches) ? [{ ...main, children: main.children.filter(matches) }] : []));
  const sortable = editable && !words;

  function refresh() {
    saved.reload();
    void options.reload();
  }

  async function saveOrder() {
    const items = tree.flatMap((main, i) => [{ id: main.id, sort_order: i + 1, parent_id: null as number | null }, ...main.children.map((child, k) => ({ id: child.id, sort_order: k + 1, parent_id: main.id }))]);
    await adminApi.post('/categories/reorder', { items });
    setOrder(null);
    refresh();
  }

  async function onDelete(category: AdminCategory) {
    if (!(await remove(`/categories/${category.id}`, 'category', category.name, 'This works only when it has no products and no subcategories. Its page stops working.'))) return;
    panel.close();
    refresh();
  }

  const row = (category: AdminCategory, handle: ReactNode) => (
    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
      <button type="button" onClick={() => panel.show(category)} className="group flex min-w-0 flex-1 basis-40 items-center gap-3 text-left">
        <LookTile {...category} size={category.parent_id ? 34 : 42} />
        <span className="min-w-0">
          <span className={cn('block break-words text-ink-900 group-hover:text-brand-700', category.parent_id ? 'font-medium' : 'font-semibold')}>{category.name}</span>
          <span className="flex flex-wrap items-center gap-x-1.5 text-xs text-ink-500">{category.url}</span>
        </span>
      </button>
      <span className="flex items-center gap-2">
        {!category.is_active && <TonePill tone="gray">Hidden</TonePill>}
        {category.is_active && !category.show_in_menu && <TonePill tone="blue">Not in menu</TonePill>}
        <span className="min-w-20 text-right text-[13px]">
          <ProductCount count={category.product_count} name={category.name} href={`/admin/products?category=${category.id}`} /> products
        </span>
      </span>
      <span className="ml-auto flex items-center">
        {handle}
        <RowMenu
          name={category.name}
          items={[
            { label: editable ? 'Edit' : 'View details', icon: <Pencil size={16} />, onSelect: () => panel.show(category) },
            editable && !category.parent_id && { label: 'Add subcategory', icon: <Plus size={16} />, onSelect: () => panel.show({ parent_id: category.id, sort_order: nextOrder(category.children) }) },
            category.is_active && { label: 'View in store', icon: <ExternalLink size={16} />, onSelect: () => openInStore(category.url) },
            editable && { label: 'Delete', icon: <Trash2 size={16} />, danger: true, onSelect: () => void onDelete(category) },
          ]}
        />
      </span>
    </div>
  );

  return (
    <>
      <PageHeader
        title="Categories"
        actions={
          editable && (
            <Button icon={<Plus size={17} />} onClick={() => panel.show({ sort_order: nextOrder(tree) })}>
              Add category
            </Button>
          )
        }
      />
      <Loaded of={saved}>
        {() => (
          <Card flush>
            <div className="flex flex-wrap items-center gap-3 border-b border-line p-4">
              <Input type="search" aria-label="Search categories" placeholder="Search categories" leading={<Search size={17} />} value={query} onChange={(e) => setQuery(e.target.value)} className="min-w-0 flex-1 basis-48 md:max-w-sm" />
              <p className="text-[13px] text-ink-500">
                {plural(tree.length, 'main category', 'main categories')}, {plural(tree.reduce((sum, main) => sum + main.children.length, 0), 'subcategory', 'subcategories')}
              </p>
              {tree.length > 0 && !words && (
                <Button variant="ghost" size="sm" className="ml-auto" onClick={() => setClosed(closed.length ? [] : tree.map((main) => main.id))}>
                  {closed.length ? 'Open all' : 'Close all'}
                </Button>
              )}
            </div>
            {shown.length === 0 ? (
              <EmptyState
                compact
                icon={<FolderTree />}
                title={words ? 'No category found' : 'No categories yet'}
                text={words ? 'Try another word.' : 'Start with a main category such as Books, then add its subcategories.'}
                action={!words && editable && <Button onClick={() => panel.show(null)}>Add category</Button>}
              />
            ) : (
              <SortableList label="Main categories" items={shown} itemKey={(main) => main.id} itemLabel={(main) => main.name} onChange={reorder} disabled={!sortable} itemClass="border-b border-line last:border-b-0 bg-surface last:rounded-b-card">
                {(main, _, handle) => {
                  const open = !!words || !closed.includes(main.id);
                  return (
                    <>
                      <div className="flex items-center gap-1 py-3 pr-3 pl-2">
                        <IconButton
                          size="sm"
                          label={open ? `Hide the subcategories of ${main.name}` : `Show the subcategories of ${main.name}`}
                          aria-expanded={open}
                          disabled={!main.children.length || !!words}
                          icon={<ChevronDown size={18} className={cn('transition-transform', !open && '-rotate-90')} />}
                          onClick={() => setClosed(open ? [...closed, main.id] : closed.filter((id) => id !== main.id))}
                        />
                        {row(main, handle)}
                      </div>
                      {open && main.children.length > 0 && (
                        // A child being dragged must not start dragging its main category as well.
                        <div onDragStart={(e) => e.stopPropagation()} className="pb-2">
                          <SortableList
                            label={`Subcategories of ${main.name}`}
                            items={main.children}
                            itemKey={(child) => child.id}
                            itemLabel={(child) => child.name}
                            disabled={!sortable}
                            onChange={(children) => reorder(tree.map((other) => (other.id === main.id ? { ...other, children } : other)))}
                            itemClass="mr-3 ml-6 flex items-center border-l border-brand-100 py-1.5 pl-4 hover:bg-soft sm:ml-11"
                          >
                            {(child, __, childHandle) => row(child, childHandle)}
                          </SortableList>
                        </div>
                      )}
                    </>
                  );
                }}
              </SortableList>
            )}
          </Card>
        )}
      </Loaded>
      <OrderBar changed={!!order} onDiscard={() => setOrder(null)} onSave={saveOrder} />
      <CategoryPanel key={panel.key} open={panel.open} onClose={panel.close} onSaved={refresh} category={panel.item} tree={saved.data ?? []} onDelete={(category) => void onDelete(category)} />
    </>
  );
}
