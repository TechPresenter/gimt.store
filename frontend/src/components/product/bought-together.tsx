'use client';

import { Plus } from 'lucide-react';
import Link from 'next/link';
import { Fragment, useState } from 'react';
import type { ProductCard } from '@/types/api';
import { useCart } from '@/components/providers/cart';
import { useFeature } from '@/components/providers/features';
import { AddButton } from '@/components/store/cart-button';
import { Checkbox } from '@/components/ui/choice';
import { MediaImage } from '@/components/ui/media-image';
import { SectionHeading } from '@/components/ui/section-heading';
import { cn } from '@/lib/cn';
import { inr } from '@/lib/format';
import { routes } from '@/lib/urls';

type Item = Pick<ProductCard, 'id' | 'name' | 'slug' | 'image' | 'price' | 'mrp' | 'in_stock' | 'brand' | 'category'>;

/** This product and up to three others, bought with one click. */
export function BoughtTogether({ current, others }: { current: Item; others: Item[] }) {
  const { addMany } = useCart();
  const { isOn, only } = useFeature('bought_together');
  const [left, setLeft] = useState<number[]>([]);
  const items = [current, ...others].filter((p) => p.in_stock);
  if (!isOn || !current.in_stock || items.length < 2) return null;

  const chosen = items.filter((p) => !left.includes(p.id));
  const sum = (key: 'price' | 'mrp') => chosen.reduce((total, p) => total + p[key], 0);
  const saving = sum('mrp') - sum('price');

  return (
    <section className={only ?? undefined}>
      <SectionHeading title="Frequently bought together" className="mb-3" />
      <div className="flex flex-col gap-5 rounded-2xl border border-line bg-surface p-4 shadow-card sm:p-5 lg:flex-row lg:items-center lg:gap-8">
        <ul className="flex min-w-0 flex-1 max-lg:flex-col lg:items-start">
          {items.map((product, i) => (
            <Fragment key={product.id}>
              {i > 0 && (
                <li aria-hidden className="flex shrink-0 items-center justify-center text-ink-500 max-lg:h-7 max-lg:w-16 lg:h-28 lg:w-10">
                  <Plus size={18} />
                </li>
              )}
              <li className={cn('flex min-w-0 flex-1 gap-3 transition-opacity lg:max-w-56 lg:flex-col', left.includes(product.id) && 'opacity-55')}>
                <Link href={routes.product(product.slug)} prefetch={false} tabIndex={-1} aria-hidden className="shrink-0">
                  <MediaImage src={product.image} alt="" width={160} height={160} className="size-16 object-contain lg:mx-auto lg:size-28" />
                </Link>
                {product.id === current.id ? (
                  <div className="min-w-0 max-lg:self-center">
                    <NameAndPrice name={`This item: ${product.name}`} price={product.price} />
                  </div>
                ) : (
                  <Checkbox
                    checked={!left.includes(product.id)}
                    onChange={() => setLeft(left.includes(product.id) ? left.filter((id) => id !== product.id) : [...left, product.id])}
                    label={<NameAndPrice name={product.name} price={product.price} />}
                    className="min-w-0"
                  />
                )}
              </li>
            </Fragment>
          ))}
        </ul>
        <div className="shrink-0 border-line max-lg:border-t max-lg:pt-4 lg:w-60 lg:border-l lg:pl-8">
          <p className="text-[13px] text-ink-500">Price for {chosen.length === 1 ? 'this item' : `all ${chosen.length}`}</p>
          <p className="text-2xl font-bold text-ink-950">{inr(sum('price'))}</p>
          {saving > 0 && <p className="text-[13px] font-semibold text-mint">You save {inr(saving)} on MRP</p>}
          <AddButton place="main" full onAdd={(after) => addMany(chosen.map((product) => ({ product, qty: 1 })), after)} className="mt-3">
            {chosen.length === 1 ? 'Add to cart' : `Add all ${chosen.length} to cart`}
          </AddButton>
        </div>
      </div>
    </section>
  );
}

const NameAndPrice = ({ name, price }: { name: string; price: number }) => (
  <>
    <span className="line-clamp-2 text-[13px] leading-5 font-medium text-ink-900">{name}</span>
    <span className="text-sm font-bold text-ink-950">{inr(price)}</span>
  </>
);
