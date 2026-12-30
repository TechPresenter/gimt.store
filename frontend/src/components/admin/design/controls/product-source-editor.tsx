'use client';

import { RotateCw, Trash2, TriangleAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ProductSearch } from '@/components/admin/kit/entity-picker';
import { Button, IconButton } from '@/components/ui/button';
import { MediaImage } from '@/components/ui/media-image';
import { Skeleton } from '@/components/ui/skeleton';
import { adminApi } from '@/lib/admin/api';
import { errorMessage } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { inr } from '@/lib/format';
import type { ProductCard } from '@/types/api';
import type { ProductSource, SectionData, SectionSchema } from '@/types/design';
import { useControls } from './context';
import { Grip } from './item-list';
import { PlacePicker } from './link-picker';
import { NumberBox, SelectBox, Slider } from './parts';
import { moved, useSortable } from './sortable';

export interface ProductSourceEditorProps {
  value: ProductSource;
  onChange(value: ProductSource): void;
  label: string;
  disabled?: boolean;
}

const TYPES: Record<string, Partial<Record<ProductSource['type'], string>>> = {
  'Changes by itself': { bestsellers: 'Bestsellers', new: 'Newest products', trending: 'Trending now', discount: 'Biggest savings', combos: 'Combo kits' },
  'From your catalogue': { category: 'A category', collection: 'A collection', exam: 'Books for an exam', class: 'Books for a class', brand: 'A brand or publisher' },
  'By hand': { manual: 'Products I pick' },
};
const NAMED = ['category', 'collection', 'exam', 'class', 'brand'] as const;
type Named = (typeof NAMED)[number];
const isNamed = (type: ProductSource['type']): type is Named => NAMED.some((name) => name === type);

const SORTS: Record<ProductSource['sort'], string> = { default: 'Best match first', newest: 'Newest first', price_asc: 'Cheapest first', price_desc: 'Most expensive first', rating: 'Best rated first', discount: 'Biggest discount first' };
const MAX_PICKED = 24;
const MAX_LIMIT = 24;

type Preview = { key: string; products: ProductCard[]; error: string | null };

/** Asks the server which products a source shows; answers that come too late are dropped. */
function usePreview(source: ProductSource, sections: SectionSchema[]) {
  const [state, setState] = useState<Preview>({ key: '', products: [], error: null });
  const [attempt, setAttempt] = useState(0);
  const isReady = isNamed(source.type) ? !!source.slug : source.type !== 'manual' || source.ids.length > 0;
  const key = isReady ? JSON.stringify([source, attempt]) : '';

  useEffect(() => {
    const blank = sections.find((section) => section.type === 'products')?.blank;
    if (!key || !blank) return;
    let isCurrent = true;
    const timer = setTimeout(() => {
      const [wanted] = JSON.parse(key) as [ProductSource];
      adminApi
        .post<Record<string, SectionData>>('/design/resolve', { sections: [{ ...blank, id: 'preview', settings: { ...blank.settings, source: wanted } }] })
        .then((data) => isCurrent && setState({ key, products: data.preview?.products ?? [], error: null }))
        .catch((error: unknown) => isCurrent && setState((before) => ({ ...before, key, error: errorMessage(error) })));
    }, 350);
    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [key, sections]);

  return { products: key ? state.products : [], error: state.key === key ? state.error : null, isReady, isLoading: !!key && state.key !== key, retry: () => setAttempt((n) => n + 1) };
}

/** Which products a section shows, with the present result underneath. */
export function ProductSourceEditor({ value, onChange, label, disabled }: ProductSourceEditorProps) {
  const controls = useControls();
  const off = disabled ?? controls.disabled;
  const set = (change: Partial<ProductSource>) => onChange({ ...value, ...change });
  const preview = usePreview(value, controls.schema.sections);
  const isManual = value.type === 'manual';

  return (
    <div className="grid grid-cols-1 gap-3">
      <SelectBox aria-label={label} value={value.type} disabled={off} onChange={(e) => set({ type: e.target.value as ProductSource['type'], slug: null })}>
        {Object.entries(TYPES).map(([group, types]) => (
          <optgroup key={group} label={group}>
            {Object.entries(types).map(([type, name]) => (
              <option key={type} value={type}>
                {name}
              </option>
            ))}
          </optgroup>
        ))}
      </SelectBox>
      {isNamed(value.type) && <PlacePicker key={value.type} kind={value.type} label={TYPES['From your catalogue']?.[value.type] ?? label} value={value.slug} onChange={(place) => set({ slug: place.slug })} disabled={off} />}
      {!isManual && (
        <>
          <SelectBox aria-label="Order of the products" value={value.sort} disabled={off} onChange={(e) => set({ sort: e.target.value as ProductSource['sort'] })}>
            {Object.entries(SORTS).map(([sort, name]) => (
              <option key={sort} value={sort}>
                {name}
              </option>
            ))}
          </SelectBox>
          <div>
            <div className="flex items-center justify-between gap-3">
              <span aria-hidden className="text-[13px] font-semibold text-ink-900">How many</span>
              <NumberBox label="Number of products" min={1} max={MAX_LIMIT} value={value.limit} onChange={(limit) => set({ limit: limit ?? 1 })} disabled={off} className="w-14" />
            </div>
            <Slider label="Number of products" min={1} max={MAX_LIMIT} value={value.limit} onChange={(limit) => set({ limit })} disabled={off} />
          </div>
        </>
      )}
      {isManual && !off && (value.ids.length < MAX_PICKED ? <ProductSearch label="Add a product" placeholder="Add: name, SKU or ISBN" exclude={value.ids} onPick={(product) => set({ ids: [...value.ids, product.id] })} /> : <p className="text-xs text-ink-500">{MAX_PICKED} products are the most that fit here.</p>)}
      <Result source={value} preview={preview} onIds={isManual && !off ? (ids) => set({ ids }) : undefined} />
    </div>
  );
}

function Result({ source, preview, onIds }: { source: ProductSource; preview: ReturnType<typeof usePreview>; onIds?: (ids: number[]) => void }) {
  const { products, error, isReady, isLoading, retry } = preview;
  if (!isReady) return <p className="rounded-lg bg-brand-50/60 px-3 py-2.5 text-[13px] text-ink-600">{source.type === 'manual' ? 'Search for a product and pick it. The first one stands at the left.' : 'Choose one above to see its products here.'}</p>;
  if (error) {
    return (
      <div role="alert" className="flex items-center gap-2 rounded-lg bg-rose-soft px-3 py-2 text-[13px] text-ink-900">
        <span className="min-w-0 flex-1">{error}</span>
        <IconButton size="sm" label="Try again" icon={<RotateCw size={15} />} onClick={retry} />
      </div>
    );
  }
  if (source.type === 'manual') return <Picked ids={source.ids} products={products} isLoading={isLoading} onChange={onIds} />;
  if (isLoading && !products.length) return <Skeleton className="h-24 rounded-xl" />;
  if (!products.length) return <p className="rounded-lg bg-amber-soft px-3 py-2.5 text-[13px] text-amber-ink">Nothing matches at present, so visitors do not see this section.</p>;
  return (
    <div className={cn('rounded-xl border border-line p-2', isLoading && 'opacity-60')}>
      <p className="px-1 pb-1.5 text-xs font-semibold text-ink-500">Shown now: {products.length === 1 ? '1 product' : `${products.length} products`}</p>
      <ul className="grid max-h-56 grid-cols-1 gap-0.5 overflow-y-auto overscroll-contain">
        {products.map((product) => (
          <li key={product.id} className="flex items-center gap-2 px-1 py-1">
            <ProductText product={product} />
          </li>
        ))}
      </ul>
    </div>
  );
}

const ProductText = ({ product }: { product: ProductCard }) => (
  <>
    <MediaImage src={product.image} alt="" width={32} height={32} className="size-8 shrink-0 rounded-md border border-line bg-white object-contain" />
    <span className="min-w-0 flex-1">
      <span className="block truncate text-[13px] text-ink-900">{product.name}</span>
      <span className="block text-xs text-ink-500">
        {inr(product.price)}
        {!product.in_stock && ' · Out of stock'}
      </span>
    </span>
  </>
);

/** The products picked by hand, in their order; those the shop no longer sells are named as such. */
function Picked({ ids, products, isLoading, onChange }: { ids: number[]; products: ProductCard[]; isLoading: boolean; onChange?: (ids: number[]) => void }) {
  const known = new Map(products.map((product) => [product.id, product]));
  const nameOf = (index: number) => known.get(ids[index] ?? 0)?.name ?? `Product ${index + 1}`;
  const sort = useSortable({ count: ids.length, nameOf, onMove: (from, to) => onChange?.(moved(ids, from, to)) });
  return (
    <>
      <ul ref={sort.list} aria-label="Picked products" className="grid grid-cols-1 gap-1">
        {ids.map((id, index) => {
          const product = known.get(id);
          return (
            <li key={id} style={sort.styleOf(index)} className={cn('flex min-w-0 items-center gap-2 rounded-lg border border-line bg-surface py-1 pr-1', sort.isDragged(index) && 'shadow-lift')}>
              {onChange ? <Grip {...sort.grip(index)} /> : <span className="w-1" />}
              {product ? <ProductText product={product} /> : isLoading ? <Skeleton className="h-8 flex-1 rounded-md" /> : (
                <span className="flex min-w-0 flex-1 items-center gap-2 py-1.5 text-[13px] text-amber-ink">
                  <TriangleAlert size={15} aria-hidden className="shrink-0" /> No longer in the shop
                </span>
              )}
              {onChange && <IconButton size="sm" variant="danger" label={`Remove ${nameOf(index)}`} icon={<Trash2 size={15} />} onClick={() => onChange(ids.filter((other) => other !== id))} />}
            </li>
          );
        })}
      </ul>
      <p role="status" className="sr-only">{sort.status}</p>
      {onChange && ids.length > 1 && <Button variant="ghost" size="sm" className="justify-self-start" onClick={() => onChange([])}>Remove all</Button>}
    </>
  );
}
