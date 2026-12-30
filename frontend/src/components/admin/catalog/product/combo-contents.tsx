'use client';

import { Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ProductLine, ProductSearch } from '@/components/admin/kit/entity-picker';
import { SortableList } from '@/components/admin/kit/sortable-list';
import { Button, IconButton } from '@/components/ui/button';
import { QtyStepper } from '@/components/ui/qty-stepper';
import { api } from '@/lib/api-client';
import { inr } from '@/lib/format';
import type { ProductCard } from '@/types/api';
import type { ProductValues } from './values';

type Item = ProductValues['bundle_items'][number];
interface Known {
  image: string | null;
  price: number | null;
}

interface ComboContentsProps {
  value: Item[];
  onChange(value: Item[]): void;
  /** The pack itself cannot be part of it. */
  productId: number | null;
  /** Selling price of the pack. */
  price: number | null;
  onUseAsMrp: (total: number) => void;
  disabled?: boolean;
}

/** Products of a combo with quantities, and what they cost one by one. */
export function ComboContents({ value, onChange, productId, price, onUseAsMrp, disabled }: ComboContentsProps) {
  const [known, setKnown] = useState<Record<number, Known>>({});
  const missing = value.map((item) => item.product_id).filter((id) => !(id in known)).join(',');

  // The combo stores ids, quantities and names; pictures and prices come from the shop. Hidden products stay without them.
  useEffect(() => {
    if (!missing) return;
    let current = true;
    const none = Object.fromEntries(missing.split(',').map((id) => [id, { image: null, price: null }]));
    api
      .get<ProductCard[]>('/products/by-ids', { query: { ids: missing } })
      .then((cards) => Object.fromEntries(cards.map(({ id, image, price: single }) => [id, { image, price: single }])))
      .catch(() => ({}))
      .then((found) => current && setKnown((all) => ({ ...all, ...none, ...found })));
    return () => {
      current = false;
    };
  }, [missing]);

  const priced = value.every((item) => known[item.product_id]?.price != null);
  const total = Math.round(value.reduce((sum, item) => sum + (known[item.product_id]?.price ?? 0) * item.qty, 0) * 100) / 100;

  return (
    <div className="space-y-3">
      {!disabled && (
        <ProductSearch
          label="Add a product to the pack"
          placeholder="Add a product: search by name, SKU or ISBN"
          exclude={[...value.map((item) => item.product_id), ...(productId ? [productId] : [])]}
          onPick={(product) => {
            setKnown((all) => ({ ...all, [product.id]: { image: product.image, price: product.price } }));
            onChange([...value, { product_id: product.id, qty: 1, name: product.name }]);
          }}
        />
      )}
      {value.length > 0 && (
        <SortableList label="Products in this pack" items={value} itemKey={(item) => item.product_id} itemLabel={(item) => item.name ?? 'product'} onChange={onChange} disabled={disabled} className="space-y-2" itemClass="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-line bg-surface p-2.5">
          {(item, _, handle) => (
            <>
              <ProductLine name={item.name ?? `Product ${item.product_id}`} image={known[item.product_id]?.image ?? null} price={known[item.product_id]?.price} className="flex-1 basis-48" />
              <QtyStepper size="sm" name={item.name ?? 'product'} value={item.qty} max={100} disabled={disabled} onChange={(qty) => onChange(value.map((other) => (other === item ? { ...other, qty } : other)))} />
              <span className="ml-auto flex items-center">
                {handle}
                {!disabled && <IconButton size="sm" variant="danger" label={`Remove ${item.name ?? 'product'}`} icon={<Trash2 size={16} />} onClick={() => onChange(value.filter((other) => other !== item))} />}
              </span>
            </>
          )}
        </SortableList>
      )}
      {value.length > 0 && priced && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-brand-50/60 px-4 py-3 text-sm text-ink-900">
          <p>
            Bought one by one: <strong>{inr(total)}</strong>
            {price !== null && price < total && <span className="ml-2 font-semibold text-mint-ink">The pack saves {inr(Math.round((total - price) * 100) / 100)}</span>}
            {price !== null && price >= total && <span className="ml-2 font-semibold text-amber-ink">The pack is not cheaper than its parts</span>}
          </p>
          {!disabled && (
            <Button size="sm" variant="outline" onClick={() => onUseAsMrp(total)}>
              Use as MRP
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
