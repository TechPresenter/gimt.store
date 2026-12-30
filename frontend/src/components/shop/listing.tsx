import 'server-only';
import { SearchX } from 'lucide-react';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import type { Facets, ProductCard, ProductListMeta, ProductQuery } from '@/types/api';
import { ProductRail } from '@/components/store/product-rail';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { JsonLd } from '@/components/ui/json-ld';
import { apiGetOr, apiGetWithMeta } from '@/lib/api-server';
import { cn } from '@/lib/cn';
import { isOn } from '@/lib/design/features';
import { itemListLd } from '@/lib/json-ld';
import { buildMetadata, type PageSeo } from '@/lib/seo';
import { getSite } from '@/lib/site';
import { listingUrl, routes } from '@/lib/urls';
import { FilterPanel } from './filter-panel';
import { ListingProvider, RESULTS_ID, type ListingState } from './listing-context';
import { isFiltered, parseQuery, splitSlugs, titleCase, withoutFilters, type SearchParams } from './listing-query';
import { ListingResults } from './listing-results';
import { ListingToolbar } from './listing-toolbar';

/** Fills the last row in the 2, 4 and 5 column layouts. */
const PER_PAGE = 20;
const NO_FACETS: Facets = { categories: [], brands: [], authors: [], classes: [], courses: [], exams: [], subjects: [], boards: [], languages: [], types: [], price: { min: 0, max: 0 }, has_ratings: false };

export interface ListingSource {
  /** Path of the page without filters. */
  base: string;
  /** What the page itself selects, e.g. { exam: 'ssc' }. Visitors cannot change it. */
  fixed?: ProductQuery;
  /** Children of a fixed parent category; these may still be chosen. */
  childCategories?: string[];
  /** Filters without a use on this page, besides the fixed ones. */
  hide?: (keyof ProductQuery)[];
  /** Seconds, see apiGet. */
  revalidate?: number;
  /** See apiGet. */
  visitor?: string;
}

export interface Listing extends ListingState {
  products: ProductCard[];
  meta: ProductListMeta;
  page: number;
  filtered: boolean;
}

/** Products, facets and state of a listing page. Metadata and page may both call it: the request is shared. */
export async function loadListing({ base, fixed = {}, childCategories = [], hide = [], revalidate, visitor }: ListingSource, searchParams: SearchParams): Promise<Listing> {
  const query = parseQuery(await searchParams, fixed, childCategories);
  const [result, { categories }] = await Promise.all([
    apiGetWithMeta<ProductCard[], ProductListMeta>('/products', { query: { ...fixed, ...query, per_page: PER_PAGE }, revalidate, visitor }),
    getSite(),
  ]);
  const meta = result?.meta ?? { page: 1, per_page: PER_PAGE, total: 0, total_pages: 0, facets: NO_FACETS, sort: 'popular' as const, did_you_mean: null, partial: false };
  const page = Number(query.page ?? 1);
  if (page > Math.max(1, meta.total_pages)) redirect(listingUrl(base, { ...query, page: String(Math.max(1, meta.total_pages)) }));

  const unlisted = splitSlugs(query.category).filter((slug) => !meta.facets.categories.some((o) => o.slug === slug));
  return {
    base,
    query,
    total: meta.total,
    facets: meta.facets,
    hidden: [...Object.keys(fixed).filter((key) => key !== 'category' || !childCategories.length), ...hide],
    mains: unlisted.map((slug) => {
      const node = categories.find((c) => c.slug === slug);
      return { slug, name: node?.name ?? titleCase(slug), children: node?.children.map((c) => c.slug) ?? null };
    }),
    products: result?.data ?? [],
    meta,
    page,
    filtered: isFiltered(query),
  };
}

/** Clean and later pages are indexed under their own address; filtered and sorted ones point to the clean page. */
export function listingMetadata({ base, page, filtered }: Listing, seo: Omit<PageSeo, 'path'>): Promise<Metadata> {
  const later = page > 1 && !filtered;
  return buildMetadata({ ...seo, path: later ? `${base}?page=${page}` : base, noindex: filtered || seo.noindex });
}

interface ListingPageProps {
  listing: Listing;
  /** Trail without Home; leave out on pages that show their own. */
  breadcrumbs?: { name: string; url: string }[];
  /** Name of the list for structured data and analytics. */
  name: string;
  /** Heading above the products. Needed when the page has sections before them. */
  heading?: ReactNode;
  /** Banner or header with the h1. */
  header: ReactNode;
  /** Rails and tiles between header and products, on the first page only. */
  children?: ReactNode;
  /** Text and links after the products, on the first page only. */
  footer?: ReactNode;
  /** Shown in place of filters and products, when the header already has the one result. */
  instead?: ReactNode;
  emptyTitle?: string;
  emptyText?: ReactNode;
}

/** The one layout of every listing route. */
export async function ListingPage({ listing, breadcrumbs, name, heading, header, children, footer, instead, emptyTitle, emptyText }: ListingPageProps) {
  const { products, meta, page, base, query, total, facets, hidden, mains } = listing;
  const { features, design } = await getSite();
  const hasColumn = isOn(features, 'filters', 'desktop');
  const first = (page - 1) * meta.per_page;
  const canClear = listingUrl(base, withoutFilters(query)) !== listingUrl(base, query);
  const empty = !products.length && <NoProducts clearUrl={canClear ? listingUrl(base, withoutFilters(query)) : undefined} title={emptyTitle} text={emptyText} />;
  return (
    <ListingProvider base={base} query={query} total={total} facets={facets} hidden={hidden} mains={mains} look={design.theme.layout.listing.card}>
      {products.length > 0 && <JsonLd data={itemListLd(products, name, first + 1)} />}
      <div className="container-page pt-3 pb-12 sm:pt-4">
        {breadcrumbs && <Breadcrumbs items={breadcrumbs} className="mb-3" />}
        {header}
        {page === 1 && children && <div className="mt-6 space-y-8 sm:mt-8 sm:space-y-10">{children}</div>}
        <section id={RESULTS_ID} aria-label={`${name}: products`} className="mt-6 scroll-mt-4 sm:mt-8">
          {/* Between the h1 of the page and the h3 of every product. */}
          {(heading || products.length > 0) && <h2 className={heading ? 'mb-3 text-lg leading-tight sm:text-xl' : 'sr-only'}>{heading ?? 'Products'}</h2>}
          {instead || (empty && !canClear) ? (
            instead || empty
          ) : (
            <div data-listing={hasColumn || undefined} className={cn(hasColumn && 'gap-6 lg:grid lg:grid-cols-[250px_minmax(0,1fr)] xl:grid-cols-[272px_minmax(0,1fr)]')}>
              {hasColumn && (
                <aside aria-label="Filters" className="sticky top-(--head) scrollbar-none max-h-[calc(100dvh-var(--head)-1rem)] self-start overflow-y-auto overscroll-contain rounded-card border border-line bg-surface px-4 py-1.5 shadow-card max-lg:hidden">
                  <FilterPanel />
                </aside>
              )}
              <div className="min-w-0">
                <ListingToolbar from={first + 1} to={first + products.length} sort={meta.sort} />
                {empty || <ListingResults products={products} list={name} totalPages={meta.total_pages} />}
              </div>
            </div>
          )}
        </section>
        {page === 1 && footer && <div className="mt-12 space-y-10">{footer}</div>}
      </div>
    </ListingProvider>
  );
}

async function NoProducts({ clearUrl, title, text }: { clearUrl?: string; title?: string; text?: ReactNode }) {
  const popular = await apiGetOr<ProductCard[]>('/products', [], { query: { sort: 'popular', per_page: 12, in_stock: '1' } });
  return (
    <>
      <EmptyState
        icon={<SearchX />}
        title={clearUrl ? 'No products match these filters' : (title ?? 'Nothing here yet')}
        text={clearUrl ? 'Remove a filter or two to see more products.' : (text ?? 'We are adding products to this shelf. Have a look at our other products.')}
        action={
          <>
            {clearUrl && <Button href={clearUrl}>Clear filters</Button>}
            <Button href={routes.shop} variant="outline">
              Browse all products
            </Button>
          </>
        }
        compact
      />
      <ProductRail label="Popular products" title="Popular right now" icon="/images/icons/fire.webp" products={popular} viewAll={routes.collection('best-sellers')} className="mt-4" />
    </>
  );
}
