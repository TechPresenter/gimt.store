import { ArrowRight, LayoutGrid } from 'lucide-react';
import Link from 'next/link';
import type { CategoryNode } from '@/types/api';
import { PageHero } from '@/components/content/page-hero';
import { PICTURES } from '@/components/content/pictures';
import { categoryLook } from '@/components/sections/looks';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { MediaImage } from '@/components/ui/media-image';
import { cn } from '@/lib/cn';
import { plural } from '@/lib/format';
import { TName } from '@/lib/i18n';
import { buildMetadata } from '@/lib/seo';
import { getSite } from '@/lib/site';
import { routes } from '@/lib/urls';

export const generateMetadata = () =>
  buildMetadata({
    title: 'All Categories',
    description: 'Browse every category at GIMT.Store: books, e-books, stationery, art supplies, student essentials, electronics, STEM kits and office supplies.',
    path: routes.categories,
  });

export default async function CategoriesPage() {
  const { categories } = await getSite();
  return (
    <>
      <PageHero crumbs={[{ name: 'Categories', url: routes.categories }]} title="All categories" text="Books, e-books, stationery, art supplies, gadgets and kits, sorted the way students shop." picture={PICTURES.essentials} />
      <div className="container-page grid gap-4 py-7 lg:grid-cols-2">
        {categories.length === 0 && (
          <div className="lg:col-span-2">
            <EmptyState icon={<LayoutGrid />} title="Categories could not be loaded" text="Please try again in a moment, or search for what you need." action={<Button href={routes.shop}>See all products</Button>} />
          </div>
        )}
        {categories.map((category) => (
          <CategoryPanel key={category.id} category={category} />
        ))}
      </div>
    </>
  );
}

function CategoryPanel({ category }: { category: CategoryNode }) {
  const { image, background } = categoryLook(category.slug, category.image);
  return (
    <section aria-labelledby={category.slug} className="overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
      <Link href={category.url} className="group flex items-center gap-4 p-3 pr-5 sm:p-4 sm:pr-6" style={{ background }}>
        <MediaImage src={image} alt="" width={220} height={170} sizes="120px" className="h-20 w-24 shrink-0 object-contain sm:h-24 sm:w-30" />
        <span className="min-w-0 flex-1">
          <h2 id={category.slug} className="text-lg leading-tight sm:text-xl">
            <TName slug={category.slug}>{category.name}</TName>
          </h2>
          {category.tagline && <span className="mt-1 line-clamp-2 block text-[13px] text-ink-600">{category.tagline}</span>}
          {category.product_count > 0 && <span className="mt-1 block text-xs font-semibold text-brand-700">{plural(category.product_count, 'product')}</span>}
        </span>
        <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-full bg-surface shadow-card transition-colors group-hover:bg-brand-600 group-hover:text-on-brand">
          <ArrowRight size={18} />
        </span>
      </Link>
      <ul className="grid gap-x-6 px-4 py-2 sm:grid-cols-2 sm:px-5">
        {category.children.map((child) => (
          <li key={child.id} className="border-b border-line last:border-0 sm:nth-last-[2]:odd:border-0">
            <Link href={child.url} className="flex min-h-11 items-center justify-between gap-3 py-1.5 text-sm font-medium text-ink-900 hover:text-brand-700">
              <TName slug={child.slug}>{child.name}</TName>
              {child.product_count > 0 && <span className="text-xs text-ink-500">{child.product_count}</span>}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
