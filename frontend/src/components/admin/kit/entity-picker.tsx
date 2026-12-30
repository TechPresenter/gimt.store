'use client';

import { ChevronDown, Plus, Search, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useToast } from '@/components/providers/toast';
import { IconButton } from '@/components/ui/button';
import { MediaImage } from '@/components/ui/media-image';
import { adminApi } from '@/lib/admin/api';
import { useAdmin } from '@/lib/admin/session';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { useAdminOptions, type Entity, type EntityType } from '@/lib/admin/use-admin-options';
import { errorMessage } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { inr } from '@/lib/format';
import type { AdminProductRow, InventoryRow } from '@/types/admin';
import { Combobox, type ComboItem } from './combobox';

const MAX_SHOWN = 60;
const CREATE = 'create';

const NOUN: Record<EntityType, string> = {
  category: 'category', brand: 'brand', publisher: 'publisher', author: 'author', vendor: 'vendor',
  class: 'class', course: 'course', exam: 'exam', subject: 'subject', board: 'board', language: 'language',
};

/** Types that can be added from the picker with just a name. */
const CREATE_BODY: Partial<Record<EntityType, { path: string; body: (name: string) => object }>> = {
  author: { path: '/authors', body: (name) => ({ name, is_active: true }) },
  brand: { path: '/brands', body: (name) => ({ name, kind: 'brand', is_active: true }) },
  publisher: { path: '/brands', body: (name) => ({ name, kind: 'publisher', is_active: true }) },
};

const words = (text: string) => text.toLowerCase().split(/\s+/).filter(Boolean);
const found = (entity: Entity, query: string) => {
  const text = `${entity.group ?? ''} ${entity.name}`.toLowerCase();
  return words(query).every((word) => text.includes(word));
};

/** Matches for the query plus "Add …" where that is allowed. */
function useEntityItems(type: EntityType, query: string, taken: readonly number[], allowCreate: boolean) {
  const { can } = useAdmin();
  const toast = useToast();
  const options = useAdminOptions();
  const all = options.entities(type);
  const creator = allowCreate && can('books', 'edit') ? CREATE_BODY[type] : undefined;
  const name = query.trim();

  const items: ComboItem[] = all
    .filter((entity) => found(entity, query))
    .slice(0, MAX_SHOWN)
    .map((entity) => ({ key: String(entity.id), group: entity.group, content: entity.name, disabled: taken.includes(entity.id) }));
  if (creator && name.length > 1 && !all.some((entity) => entity.name.toLowerCase() === name.toLowerCase())) {
    items.push({
      key: CREATE,
      content: (
        <span className="flex items-center gap-2 font-semibold text-brand-700">
          <Plus size={16} aria-hidden /> Add {NOUN[type]} “{name}”
        </span>
      ),
    });
  }

  /** The id for a picked key; creates the entry first when asked to. */
  async function resolve(key: string): Promise<number | null> {
    if (key !== CREATE || !creator) return Number(key);
    try {
      const created = await adminApi.post<{ id: number }>(creator.path, creator.body(name));
      await options.reload();
      toast.success(`Added ${name}`);
      return created.id;
    } catch (error) {
      toast.error(errorMessage(error));
      return null;
    }
  }
  return { items, all, resolve };
}

interface EntityPickerProps {
  type: EntityType;
  value: number | null;
  onChange(value: number | null): void;
  /** Hides the clear button. */
  required?: boolean;
  /** Offers "Add …" for authors, brands and publishers. */
  allowCreate?: boolean;
  placeholder?: string;
  /** Accessible name outside a <Field>. */
  label?: string;
  disabled?: boolean;
  /** Ids that cannot be chosen, e.g. the category itself as its own parent. */
  exclude?: readonly number[];
}

/** Searchable choice of one category, brand, publisher, author, vendor or term, by id. */
export function EntityPicker({ type, value, onChange, required, allowCreate = false, placeholder, label, disabled, exclude = [] }: EntityPickerProps) {
  const [query, setQuery] = useState<string | null>(null);
  const { items, all, resolve } = useEntityItems(type, query ?? '', exclude, allowCreate);
  const chosen = all.find((entity) => entity.id === value);
  const text = chosen ? (chosen.group ? `${chosen.group} › ${chosen.name}` : chosen.name) : '';

  return (
    <Combobox
      query={query ?? text}
      onQuery={setQuery}
      onOpenChange={(open) => !open && setQuery(null)}
      items={items}
      onPick={(key) => void resolve(key).then((id) => id !== null && onChange(id))}
      empty={`No ${NOUN[type]} found`}
      label={label}
      placeholder={placeholder ?? `Choose a${/^[aeiou]/.test(NOUN[type]) ? 'n' : ''} ${NOUN[type]}`}
      disabled={disabled}
      trailing={
        chosen && !required && !disabled ? (
          <IconButton size="sm" label={`Clear ${NOUN[type]}`} icon={<X size={16} />} onClick={() => onChange(null)} />
        ) : (
          <ChevronDown size={18} aria-hidden className="pointer-events-none mr-1.5 text-ink-500" />
        )
      }
    />
  );
}

interface EntityMultiPickerProps extends Omit<EntityPickerProps, 'value' | 'onChange' | 'required' | 'exclude'> {
  value: number[];
  onChange(value: number[]): void;
}

/** Several entries as removable chips, e.g. authors or exams of a book. */
export function EntityMultiPicker({ type, value, onChange, allowCreate = false, placeholder, label, disabled }: EntityMultiPickerProps) {
  const [query, setQuery] = useState('');
  const { items, all, resolve } = useEntityItems(type, query, value, allowCreate);
  const chosen = value.flatMap((id) => all.find((entity) => entity.id === id) ?? []);

  return (
    <div>
      <Combobox
        query={query}
        onQuery={setQuery}
        items={items}
        onPick={(key) =>
          void resolve(key).then((id) => {
            setQuery('');
            if (id !== null && !value.includes(id)) onChange([...value, id]);
          })
        }
        empty={`No ${NOUN[type]} found`}
        label={label}
        placeholder={placeholder ?? `Add ${NOUN[type]}`}
        disabled={disabled}
        trailing={<ChevronDown size={18} aria-hidden className="pointer-events-none mr-1.5 text-ink-500" />}
      />
      {chosen.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {chosen.map((entity) => (
            <Chip key={entity.id} text={entity.name} disabled={disabled} onRemove={() => onChange(value.filter((id) => id !== entity.id))} />
          ))}
        </ul>
      )}
    </div>
  );
}

export function Chip({ text, onRemove, disabled }: { text: string; onRemove: () => void; disabled?: boolean }) {
  return (
    <li className={cn('inline-flex min-h-8 items-center gap-1 rounded-lg bg-brand-50 pl-2.5 text-[13px] font-medium break-all text-brand-800', disabled ? 'pr-2.5' : 'pr-0.5')}>
      {text}
      {!disabled && (
        <button type="button" aria-label={`Remove ${text}`} onClick={onRemove} className="flex size-7 shrink-0 items-center justify-center rounded-md text-brand-600 hover:bg-brand-100">
          <X size={14} />
        </button>
      )}
    </li>
  );
}

/** What every product picker hands over. */
export interface PickedProduct {
  id: number;
  name: string;
  sku: string;
  image: string | null;
  /** null when the person may see stock but not products. */
  price: number | null;
  mrp: number | null;
  cost_price: number | null;
  stock_qty: number;
}

/** Products by name, SKU or ISBN; staff without access to products search the stock list instead. */
function useProductMatches(query: string): { products: PickedProduct[]; loading: boolean } {
  const { can } = useAdmin();
  const fromStock = !can('products');
  const [settled, setSettled] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setSettled(query.trim()), 250);
    return () => clearTimeout(timer);
  }, [query]);

  const { data, loading } = useAdminData<(AdminProductRow | InventoryRow)[]>(settled.length > 1 ? (fromStock ? '/inventory' : '/products') : null, { q: settled, per_page: 12 });
  const products = (settled.length > 1 ? (data ?? []) : []).map((row) =>
    'product_id' in row
      ? { id: row.product_id, name: row.name, sku: row.sku, image: row.image, price: null, mrp: null, cost_price: row.cost_price, stock_qty: row.stock_qty }
      : { id: row.id, name: row.name, sku: row.sku, image: row.image, price: row.price, mrp: row.mrp, cost_price: null, stock_qty: row.stock_qty },
  );
  return { products, loading: loading || (query.trim().length > 1 && settled !== query.trim()) };
}

interface ProductSearchProps {
  onPick: (product: PickedProduct) => void;
  /** Already chosen ids. */
  exclude?: readonly number[];
  placeholder?: string;
  label?: string;
  disabled?: boolean;
}

/** Search box that hands over a product and empties itself: for combos, collections and purchase lines. */
export function ProductSearch({ onPick, exclude = [], placeholder = 'Search by name, SKU or ISBN', label, disabled }: ProductSearchProps) {
  const [query, setQuery] = useState('');
  const { products, loading } = useProductMatches(query);
  return (
    <Combobox
      query={query}
      onQuery={setQuery}
      loading={loading}
      items={products.map((product) => ({ key: String(product.id), disabled: exclude.includes(product.id), content: <ProductLine {...product} /> }))}
      onPick={(key) => {
        const product = products.find((p) => String(p.id) === key);
        setQuery('');
        if (product) onPick(product);
      }}
      empty={query.trim().length > 1 ? 'No product found' : 'Type at least two letters'}
      placeholder={placeholder}
      label={label}
      disabled={disabled}
      leading={<Search size={17} />}
    />
  );
}

/** Picture, name and details of a product in one row. */
export function ProductLine({ name, sku, image, price, className }: { name: string; sku?: string | null; image: string | null; price?: number | null; className?: string }) {
  return (
    <span className={cn('flex min-w-0 items-center gap-3', className)}>
      <MediaImage src={image} alt="" width={40} height={40} className="size-10 shrink-0 rounded-md border border-line bg-white object-contain" />
      <span className="min-w-0">
        <span className="line-clamp-2 font-medium text-ink-900">{name}</span>
        <span className="block text-xs text-ink-500">{[sku, price != null && inr(price)].filter(Boolean).join(' · ')}</span>
      </span>
    </span>
  );
}

interface ProductPickerProps {
  value: Pick<PickedProduct, 'id' | 'name' | 'image'> | null;
  onChange(value: PickedProduct | null): void;
  disabled?: boolean;
}

/** One product, shown as a card once chosen. */
export function ProductPicker({ value, onChange, disabled }: ProductPickerProps) {
  if (!value) return <ProductSearch onPick={onChange} disabled={disabled} />;
  return (
    <div className="flex items-center gap-2 rounded-[10px] border border-line bg-surface p-2">
      <ProductLine {...value} className="flex-1" />
      {!disabled && <IconButton size="sm" label="Choose another product" icon={<X size={17} />} onClick={() => onChange(null)} />}
    </div>
  );
}
