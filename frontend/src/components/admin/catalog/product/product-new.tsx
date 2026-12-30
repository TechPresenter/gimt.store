'use client';

import { ArrowRight, Upload } from 'lucide-react';
import { useState } from 'react';
import { PageHeader } from '@/components/admin/kit/page-header';
import { Button } from '@/components/ui/button';
import { KINDS, ProductEditor } from './product-editor';
import type { ProductKind } from './values';

const CRUMBS = [{ label: 'Products', href: '/admin/products' }];

/** First the kind of product, then the form with fitting fields and tax rates. */
export function ProductNew() {
  const [kind, setKind] = useState<ProductKind | null>(null);
  if (kind) {
    return (
      <>
        <PageHeader title="Add product" crumbs={CRUMBS} />
        <ProductEditor product={null} kind={kind} />
      </>
    );
  }
  return (
    <>
      <PageHeader
        title="Add product"
        crumbs={CRUMBS}
        actions={
          <Button variant="outline" href="/admin/products/import" icon={<Upload size={16} />}>
            Import many from Excel
          </Button>
        }
      />
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {KINDS.map(({ value, title, description, icon }) => (
          <li key={value}>
            <button type="button" onClick={() => setKind(value)} className="group flex h-full w-full flex-col items-start rounded-card border border-line bg-surface p-5 text-left shadow-card transition hover:border-brand-400 hover:shadow-lift">
              <span className="flex size-12 items-center justify-center rounded-full bg-brand-50 text-brand-700 transition-colors group-hover:bg-brand-600 group-hover:text-on-brand">{icon}</span>
              <span className="mt-4 text-base font-bold text-ink-900">{title}</span>
              <span className="mt-1 mb-4 text-sm text-ink-600">{description}</span>
              <span className="mt-auto inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700">
                Continue <ArrowRight aria-hidden size={16} />
              </span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
