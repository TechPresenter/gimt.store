import type { Brand, CategoryDetail, ProductCard, Term } from '@/types/api';
import { BrandStrip, BulkOrderBanner, EbookSteps, SeoContent, SubcategoryTiles, TermLinks } from '@/components/shop/category-blocks';
import { CategoryBanner } from '@/components/shop/category-banner';
import { LANDINGS } from '@/components/shop/category-landings';
import { listingMetadata, ListingPage, loadListing } from '@/components/shop/listing';
import type { SearchParams } from '@/components/shop/listing-query';
import { QuickFilters } from '@/components/shop/quick-filters';
import { ProductRail } from '@/components/store/product-rail';
import { apiGet, apiGetOr } from '@/lib/api-server';
import { notFoundOrRedirect } from '@/lib/redirects';
import { routes } from '@/lib/urls';

type Props = PageProps<'/category/[parent]'>;

async function load(params: Props['params'], searchParams: SearchParams) {
  const { parent } = await params;
  const category = await apiGet<CategoryDetail>(`/categories/${encodeURIComponent(parent)}`);
  // A subcategory lives under its parent; its short address is not a page.
  if (!category || category.parent) return notFoundOrRedirect(routes.category(parent));
  const childCategories = category.children.map((c) => c.slug);
  const listing = await loadListing({ base: category.url, fixed: { category: category.slug }, childCategories }, searchParams);
  return { category, listing };
}

export async function generateMetadata({ params, searchParams }: Props) {
  const { category, listing } = await load(params, searchParams);
  return listingMetadata(listing, {
    title: category.seo_title ?? category.name,
    description: category.seo_description ?? category.description ?? category.tagline,
    image: category.image,
  });
}

export default async function ParentCategoryPage({ params, searchParams }: Props) {
  const { category, listing } = await load(params, searchParams);
  const landing = LANDINGS[category.slug];
  const rail = (query: Record<string, string>) => apiGetOr<ProductCard[]>('/products', [], { query: { ...query, per_page: 14, in_stock: '1' } });
  const [bestsellers, special, brands, groups] = await Promise.all([
    rail({ category: category.slug, sort: 'popular' }),
    landing ? rail({ ...landing.rail.query }) : [],
    apiGetOr<Brand[]>('/brands', []),
    Promise.all((landing?.links ?? []).map(async (type) => ({ type, terms: (await apiGetOr<Term[]>('/terms', [], { query: { type } })).filter((t) => t.product_count > 0) }))),
  ]);
  const name = category.short_name ?? category.name;

  return (
    <ListingPage
      listing={listing}
      name={category.name}
      breadcrumbs={[{ name: category.name, url: category.url }]}
      heading={`All ${name}`}
      header={
        <CategoryBanner category={category} landing={landing}>
          {landing && <QuickFilters title={landing.quick.title} options={landing.quick.options} />}
        </CategoryBanner>
      }
      footer={<SeoContent html={category.seo_content} />}
    >
      <SubcategoryTiles items={category.children} />
      <TermLinks groups={groups} />
      <ProductRail label={`Bestselling: ${category.name}`} title={`Bestselling ${name}`} icon="/images/icons/fire.webp" products={bestsellers} viewAll="#products" />
      {landing?.extra === 'ebooks' && <EbookSteps />}
      {landing?.extra === 'bulk' && <BulkOrderBanner />}
      {landing && special.length >= 4 && <ProductRail label={landing.rail.title} title={landing.rail.title} icon={landing.rail.icon} products={special} viewAll={landing.rail.viewAll} />}
      <BrandStrip options={listing.facets.brands} brands={brands} title={category.slug === 'books-textbooks' ? 'Top publishers' : 'Popular brands'} />
    </ListingPage>
  );
}
