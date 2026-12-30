import { BadgePercent, Check, FileText, RotateCcw, ShieldCheck, Undo2, Zap } from 'lucide-react';
import type { Author, ProductCard, ProductDetail, PublicCoupon, Review, ReviewListMeta } from '@/types/api';
import { BoughtTogether } from '@/components/product/bought-together';
import { BuyBox } from '@/components/product/buy-box';
import { Coupons } from '@/components/product/coupons';
import { DealTimer } from '@/components/product/deal-timer';
import { Details } from '@/components/product/details';
import { Gallery } from '@/components/product/gallery';
import { PincodeCheck } from '@/components/product/pincode-check';
import { Reviews } from '@/components/product/reviews';
import { ViewTracker } from '@/components/product/view-tracker';
import { Feature } from '@/components/providers/features';
import { ProductRow } from '@/components/shop/product-row';
import { ProductRail } from '@/components/store/product-rail';
import { RecentlyViewedRail } from '@/components/store/recently-viewed-rail';
import { Badge } from '@/components/ui/badge';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { JsonLd } from '@/components/ui/json-ld';
import { LiveLink } from '@/components/ui/live-link';
import { Price } from '@/components/ui/price';
import { Rating } from '@/components/ui/stars';
import { apiGet, apiGetOr, apiGetWithMeta } from '@/lib/api-server';
import { isOn } from '@/lib/design/features';
import { fileSize, inr, plural } from '@/lib/format';
import { productLd } from '@/lib/json-ld';
import { paymentPromise } from '@/lib/payment-promise';
import { notFoundOrRedirect } from '@/lib/redirects';
import { buildMetadata, getStructuredData } from '@/lib/seo';
import { getSite } from '@/lib/site';
import { routes } from '@/lib/urls';

const REVIEWS_PER_PAGE = 4;

type Props = PageProps<'/product/[slug]'>;

/** Never from the cache: people buy at the price, deal and stock they read here. */
async function load(params: Props['params']): Promise<ProductDetail> {
  const { slug } = await params;
  return (await apiGet<ProductDetail>(`/products/${encodeURIComponent(slug)}`, { revalidate: 0 })) ?? notFoundOrRedirect(routes.product(slug));
}

export async function generateMetadata({ params }: Props) {
  const product = await load(params);
  return buildMetadata({
    title: product.seo_title ?? product.name,
    description: product.seo_description ?? product.short_description ?? product.subtitle ?? product.description,
    path: routes.product(product.slug),
    image: product.image,
  });
}

/** What the client components need, so the long texts are not sent twice. */
const pickSummary = ({ id, type, name, slug, image, price, mrp, discount_percent, in_stock, low_stock_left, max_per_order, rating_avg, rating_count, brand, category }: ProductDetail) => ({
  id, type, name, slug, image, price, mrp, discount_percent, in_stock, low_stock_left, max_per_order, rating_avg, rating_count, brand, category,
});

/** Edition, pages, format… the facts people compare first. */
function keyFacts({ book, digital }: ProductDetail): { label: string; value: string | number }[] {
  return [
    digital?.formats.length ? { label: 'Format', value: digital.formats.join(', ') } : book?.binding ? { label: 'Binding', value: book.binding } : null,
    digital?.total_bytes ? { label: 'Size', value: fileSize(digital.total_bytes) } : null,
    book?.edition ? { label: 'Edition', value: book.edition } : null,
    book?.pages ? { label: 'Pages', value: book.pages } : null,
    book?.language ? { label: 'Language', value: book.language } : null,
  ].filter((fact) => fact !== null);
}

export default async function ProductPage({ params }: Props) {
  const product = await load(params);
  const path = `/products/${product.slug}`;
  const { settings, features, design } = await getSite();
  const { details } = design.theme.layout.product;
  const [structured, related, together, reviews, coupons, authors] = await Promise.all([
    getStructuredData(),
    apiGetOr<ProductCard[]>(`${path}/related`, []),
    apiGetOr<ProductCard[]>(`${path}/bought-together`, []),
    isOn(features, 'reviews') ? apiGetWithMeta<Review[], ReviewListMeta>(`${path}/reviews`, { query: { page: 1, sort: 'newest', per_page: REVIEWS_PER_PAGE } }).catch(() => null) : null,
    apiGetOr<PublicCoupon[]>('/coupons', []),
    Promise.all(product.author_list.slice(0, 4).map((a) => apiGetOr<Author | null>(`/authors/${a.slug}`, null))),
  ]);
  const digital = product.type === 'digital';
  const summary = pickSummary(product);
  const facts = keyFacts(product);
  const separately = product.bundle_items.reduce((sum, item) => sum + item.price * item.qty, 0);
  const saving = product.mrp - product.price;
  const images = product.images.length ? product.images : [{ path: product.image, alt: product.name }];
  // Only buyers write reviews: while nobody can buy, a product without any has nothing to show.
  const hasReviews = isOn(features, 'buying') || Math.max(product.rating_count, reviews?.meta.rating_count ?? 0) > 0;
  const payment = paymentPromise(settings, digital);
  const promises = !isOn(features, 'buying') ? [] : [
    digital
      ? { Icon: FileText, text: 'E-books and other digital items cannot be returned' }
      : product.is_returnable && settings.return_window_days > 0
        ? { Icon: RotateCcw, text: `Return it within ${plural(settings.return_window_days, 'day')} of delivery` }
        : { Icon: Undo2, text: 'This item cannot be returned' },
    ...(payment ? [{ Icon: ShieldCheck, text: payment }] : []),
    { Icon: BadgePercent, text: settings.gst_registered ? 'GST invoice with every order' : 'Invoice with every order' },
  ];

  return (
    <div className="container-page pt-3 pb-14 sm:pt-4">
      <JsonLd data={productLd(product, structured, features)} />
      <ViewTracker product={summary} />
      <Breadcrumbs items={[...product.breadcrumbs, { name: product.name, url: routes.product(product.slug) }]} className="mb-3" />

      <div className="grid gap-x-8 gap-y-5 lg:grid-cols-2 lg:grid-rows-[auto_auto_1fr] xl:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)_330px] xl:grid-rows-[auto_1fr] 2xl:gap-x-10">
        <div className="min-w-0 self-start lg:sticky lg:top-(--head) lg:row-span-3 xl:row-span-2">
          <Gallery images={images} name={product.name}>
            {product.discount_percent > 0 && <span className="rounded-lg bg-badge px-2.5 py-1 text-[13px] font-bold text-white">{product.discount_percent}% off</span>}
          </Gallery>
        </div>

        <div className="min-w-0">
          <div className="mb-2 flex flex-wrap gap-1.5 empty:hidden">
            {product.is_bestseller && <Badge tone="amber">Bestseller</Badge>}
            {product.is_new && <Badge tone="mint">New</Badge>}
            {digital && <Badge tone="blue">{product.is_book ? 'E-book' : 'Digital'}</Badge>}
            {product.is_combo && <Badge>Combo pack</Badge>}
          </div>
          <h1 className="text-[22px] leading-tight font-extrabold text-ink-950 sm:text-[28px]">{product.name}</h1>
          {product.subtitle && <p className="mt-1 text-base text-ink-600">{product.subtitle}</p>}
          <p className="mt-2 text-sm">
            {product.author_list.length > 0 && (
              <>
                by{' '}
                {product.author_list.map((a, i) => (
                  <span key={a.slug}>
                    {i > 0 && ', '}
                    <LiveLink href={routes.author(a.slug)} className="font-semibold text-brand-700 hover:underline">
                      {a.name}
                    </LiveLink>
                  </span>
                ))}
              </>
            )}
            {product.author_list.length > 0 && product.brand && <span className="mx-2 text-line">|</span>}
            {product.brand && (
              <>
                {(product.brand_detail ? product.brand_detail.kind === 'publisher' : product.is_book) ? 'Publisher: ' : 'Brand: '}
                {product.brand_detail ? (
                  <LiveLink href={routes.brand(product.brand.slug)} className="font-semibold text-brand-700 hover:underline">
                    {product.brand.name}
                  </LiveLink>
                ) : (
                  // Hidden in the admin panel: no page to link to.
                  <span className="font-semibold text-ink-900">{product.brand.name}</span>
                )}
              </>
            )}
          </p>
          {hasReviews && (
            <Feature name="reviews">
              <a href="#reviews" className="mt-2 inline-flex min-h-8 items-center gap-2 text-[13px] font-medium text-brand-700 hover:underline">
                {product.rating_count > 0 ? <Rating value={product.rating_avg} count={product.rating_count} /> : 'No ratings yet'}
                {(reviews?.meta.rating_count ?? 0) > 0 && <span>Read {plural(reviews!.meta.rating_count, 'review')}</span>}
              </a>
            </Feature>
          )}

          <div className="mt-3 border-y border-line py-4">
            <Price price={product.price} mrp={product.mrp} discountPercent={product.discount_percent} size="lg" pill="off" />
            <p className="mt-2 text-[13px]">
              {saving > 0 && <span className="mr-2 font-semibold text-mint">You save {inr(saving)}</span>}
              <span className="text-ink-500">Inclusive of all taxes</span>
            </p>
            {product.deal_ends_at && (
              <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl bg-rose-soft/60 px-3.5 py-2 text-[13px] font-semibold text-ink-900">
                <span className="flex items-center gap-1.5 text-rose-ink">
                  <Zap size={16} fill="currentColor" aria-hidden /> Deal price
                </span>
                <Feature name="deal_timer">
                  <span className="flex items-center gap-2">
                    Ends in <DealTimer to={product.deal_ends_at} />
                  </span>
                </Feature>
              </p>
            )}
          </div>
        </div>

        <div data-buy-box-side className="min-w-0 self-start xl:sticky xl:top-(--head) xl:row-span-2">
          <BuyBox product={summary} hasSample={product.digital?.has_sample ?? false} bar={design.floating.sticky.add_to_cart}>
            {!digital && (
              <Feature name="pincode_check" block>
                <PincodeCheck price={product.price} freeAbove={settings.free_shipping_above} />
              </Feature>
            )}
            <ul className="mt-4 space-y-2 border-t border-line pt-4 text-[13px] empty:hidden">
              {promises.map(({ Icon, text }) => (
                <li key={text} className="flex gap-2.5">
                  <Icon size={17} aria-hidden className="mt-px shrink-0 text-brand-600" />
                  {text}
                </li>
              ))}
            </ul>
          </BuyBox>
        </div>

        <div className="min-w-0 space-y-5 xl:col-start-2">
          {facts.length > 0 && (
            <dl className="flex flex-wrap gap-2">
              {facts.map((fact) => (
                <div key={fact.label} className="min-w-22 rounded-xl bg-soft px-3.5 py-2 max-sm:min-w-0 xl:max-2xl:min-w-0">
                  <dt className="text-xs text-ink-500">{fact.label}</dt>
                  <dd className="text-sm font-semibold text-ink-900">{fact.value}</dd>
                </div>
              ))}
            </dl>
          )}
          {product.short_description && <p className="text-[15px] leading-7">{product.short_description}</p>}
          {product.highlights.length > 0 && (
            <section aria-labelledby="highlights-title">
              <h2 id="highlights-title" className="mb-2 text-sm">
                Highlights
              </h2>
              <ul className="space-y-1.5">
                {product.highlights.map((text) => (
                  <li key={text} className="flex gap-2.5 text-sm leading-6">
                    <Check size={17} strokeWidth={2.6} aria-hidden className="mt-1 shrink-0 text-mint" />
                    {text}
                  </li>
                ))}
              </ul>
            </section>
          )}
          <Feature name="product_coupons" block>
            <Coupons coupons={coupons} digital={digital} />
          </Feature>
        </div>
      </div>

      <div className="mt-10 space-y-10">
        {product.bundle_items.length > 0 && (
          <section>
            <h2 className="mb-1 text-lg sm:text-xl">What is in this pack</h2>
            <p className="mb-3 text-[13px] text-ink-500">
              {plural(product.bundle_items.reduce((n, item) => n + item.qty, 0), 'item')}
              {separately > product.price && `, ${inr(separately)} when bought one by one. The pack saves you ${inr(separately - product.price)}.`}
            </p>
            <ul className="grid gap-3 xl:grid-cols-2">
              {product.bundle_items.map((item) => (
                <li key={item.id} className="relative">
                  <ProductRow product={item} />
                  {item.qty > 1 && <Badge className="absolute top-3 left-3 z-10">{item.qty} pieces</Badge>}
                </li>
              ))}
            </ul>
          </section>
        )}
        <BoughtTogether current={summary} others={together} />
        <Details product={product} authors={authors.filter((a) => a !== null)} layout={details} />
        {hasReviews && (
          <Feature name="reviews">
            <Reviews product={summary} initial={reviews && { reviews: reviews.data, meta: reviews.meta }} perPage={REVIEWS_PER_PAGE} />
          </Feature>
        )}
        <Feature name="related_products" block>
          <ProductRail label="Similar products" title="You may also like" icon="/images/icons/target.webp" products={related} viewAll={product.category.url} />
        </Feature>
        <RecentlyViewedRail exclude={product.id} />
      </div>
    </div>
  );
}
