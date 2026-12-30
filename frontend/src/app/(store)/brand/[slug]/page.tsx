import type { Brand } from '@/types/api';
import { listingMetadata, ListingPage, loadListing } from '@/components/shop/listing';
import type { SearchParams } from '@/components/shop/listing-query';
import { PageHeader } from '@/components/shop/page-header';
import { QuickFilters } from '@/components/shop/quick-filters';
import { MediaImage } from '@/components/ui/media-image';
import { apiGet } from '@/lib/api-server';
import { notFoundOrRedirect } from '@/lib/redirects';
import { requireFeature } from '@/lib/site';
import { routes } from '@/lib/urls';

type Props = PageProps<'/brand/[slug]'>;

async function load(params: Props['params'], searchParams: SearchParams) {
  const { slug } = await params;
  const brand = await apiGet<Brand>(`/brands/${encodeURIComponent(slug)}`);
  if (!brand) return notFoundOrRedirect(routes.brand(slug));
  const listing = await loadListing({ base: routes.brand(brand.slug), fixed: { brand: brand.slug } }, searchParams);
  return { brand, listing, title: brand.kind === 'publisher' ? `${brand.name} Books` : `${brand.name} Products` };
}

export async function generateMetadata({ params, searchParams }: Props) {
  const { brand, listing, title } = await load(params, searchParams);
  return listingMetadata(listing, { title, description: brand.description ?? `Shop ${title} on GIMT.Store with fast delivery across India.`, image: brand.logo });
}

export default async function BrandPage({ params, searchParams }: Props) {
  await requireFeature('brands');
  const { brand, listing, title } = await load(params, searchParams);
  const overview = await loadListing({ base: listing.base, fixed: { brand: brand.slug } }, Promise.resolve({}));
  return (
    <ListingPage
      listing={listing}
      name={title}
      breadcrumbs={[{ name: 'Brands & publishers', url: routes.brands }, { name: brand.name, url: listing.base }]}
      header={
        <PageHeader
          title={title}
          description={brand.description}
          total={overview.total}
          tint="var(--color-soft)"
          media={
            <span className="flex h-16 w-24 shrink-0 items-center justify-center rounded-2xl border border-line bg-white p-2 sm:h-24 sm:w-40 sm:p-3">
              {brand.logo ? (
                <MediaImage src={brand.logo} alt={`${brand.name} logo`} width={200} height={100} preload className="max-h-full w-auto max-w-full object-contain" />
              ) : (
                <span aria-hidden className="text-center text-sm leading-tight font-extrabold text-brand-700 sm:text-lg">
                  {brand.name}
                </span>
              )}
            </span>
          }
        >
          <QuickFilters title="In" options={overview.facets.categories.length > 1 ? overview.facets.categories.map((c) => ({ key: 'category', value: c.slug, label: c.name })) : []} />
        </PageHeader>
      }
    />
  );
}
