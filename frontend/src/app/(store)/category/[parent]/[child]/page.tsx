import type { CategoryDetail } from '@/types/api';
import { SeoContent } from '@/components/shop/category-blocks';
import { listingMetadata, ListingPage, loadListing } from '@/components/shop/listing';
import type { SearchParams } from '@/components/shop/listing-query';
import { PageHeader } from '@/components/shop/page-header';
import { Pill } from '@/components/ui/badge';
import { Icon } from '@/components/ui/icon';
import { MediaImage } from '@/components/ui/media-image';
import { apiGet, apiGetOr } from '@/lib/api-server';
import { TName } from '@/lib/i18n';
import { notFoundOrRedirect } from '@/lib/redirects';
import { routes } from '@/lib/urls';

type Props = PageProps<'/category/[parent]/[child]'>;

async function load(params: Props['params'], searchParams: SearchParams) {
  const { parent, child } = await params;
  const category = await apiGet<CategoryDetail>(`/categories/${encodeURIComponent(child)}`);
  if (!category || category.parent?.slug !== parent) return notFoundOrRedirect(routes.category(parent, child));
  const listing = await loadListing({ base: category.url, fixed: { category: category.slug } }, searchParams);
  return { category, parent: category.parent, listing };
}

export async function generateMetadata({ params, searchParams }: Props) {
  const { category, parent, listing } = await load(params, searchParams);
  return listingMetadata(listing, {
    title: category.seo_title ?? category.name,
    description: category.seo_description ?? category.description ?? category.tagline ?? `${category.name} from ${parent.name} on GIMT.Store.`,
    image: category.image,
  });
}

export default async function ChildCategoryPage({ params, searchParams }: Props) {
  const { category, parent, listing } = await load(params, searchParams);
  const family = await apiGetOr<CategoryDetail | null>(`/categories/${parent.slug}`, null);
  return (
    <ListingPage
      listing={listing}
      name={category.name}
      breadcrumbs={[parent, category]}
      header={
        <>
          <PageHeader
            title={<TName slug={category.slug}>{category.name}</TName>}
            description={category.description ?? category.tagline}
            total={listing.filtered ? category.product_count : listing.total}
            tint={category.tint ?? family?.tint ?? '#f7eefc'}
            media={
              <span className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-surface text-brand-600 shadow-card sm:size-20">
                {category.image ? <MediaImage src={category.image} alt="" width={80} height={80} preload className="size-10 object-contain sm:size-16" /> : <Icon slug={category.slug} name={category.icon} size={32} />}
              </span>
            }
          />
          {family && family.children.length > 1 && (
            <nav aria-label={`More in ${parent.name}`} className="scrollbar-none -mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0">
              <Pill href={parent.url}>All {family.short_name ?? parent.name}</Pill>
              {family.children.map((c) => (
                <Pill key={c.id} href={c.url} active={c.id === category.id}>
                  <TName slug={c.slug}>{c.name}</TName>
                </Pill>
              ))}
            </nav>
          )}
        </>
      }
      footer={<SeoContent html={category.seo_content} />}
    />
  );
}
