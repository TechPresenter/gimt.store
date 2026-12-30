import { TicketPercent } from 'lucide-react';
import type { Collection, Deal, ProductCard, PublicCoupon } from '@/types/api';
import type { DesignDoc } from '@/types/design';
import { CollectionTiles } from '@/components/content/collection-tiles';
import { CouponTicket } from '@/components/content/coupon-ticket';
import { DealTile } from '@/components/content/deal-tile';
import { liveItems } from '@/components/sections/parts';
import { OffersTop } from '@/components/sections/offers-top';
import { PromoCards } from '@/components/sections/promo-cards';
import { DealCard } from '@/components/store/deal-card';
import { ProductRail } from '@/components/store/product-rail';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { SectionHeading } from '@/components/ui/section-heading';
import { apiGet, apiGetOr } from '@/lib/api-server';
import { DEFAULT_DOC } from '@/lib/design/defaults';
import { isOn } from '@/lib/design/features';
import { designTokens, fillLinks } from '@/lib/design/text';
import { liveLinks } from '@/lib/features';
import { buildMetadata } from '@/lib/seo';
import { getSite, requireFeature } from '@/lib/site';
import { listingUrl, routes } from '@/lib/urls';

type Offers = DesignDoc['offers'] & {
  coupons: PublicCoupon[];
  deals: Deal[];
  deal_of_day: Deal | null;
};

const BARGAINS = ['discount-store', 'under-99', 'under-199', 'under-499', 'combo-packs', 'back-to-school'];

export async function generateMetadata() {
  const hasCoupons = isOn((await getSite()).features, 'coupons');
  return buildMetadata({
    title: hasCoupons ? 'Offers, Coupons and Deals' : 'Offers and Deals',
    description: `${hasCoupons ? 'Coupon codes, deals' : 'Deals'} with a countdown, combo packs and budget picks on books, stationery and study gear at GIMT.Store.`,
    path: routes.offers,
  });
}

export default async function OffersPage() {
  await requireFeature('offers');
  const [offers, site, collections, discounted] = await Promise.all([
    apiGet<Offers>('/offers', { tags: ['home'] }),
    getSite(),
    apiGetOr<Collection[]>('/collections', []),
    apiGetOr<ProductCard[]>('/products', [], { query: { sort: 'discount', min_discount: '20', in_stock: '1', per_page: 14 } }),
  ]);
  const { coupons, deals, deal_of_day, title, subtitle, banners } = offers ?? { ...DEFAULT_DOC.offers, coupons: [], deals: [], deal_of_day: null };
  const hasCoupons = isOn(site.features, 'coupons');
  // The text the shop came with speaks of coupons and the cart.
  const intro = subtitle === DEFAULT_DOC.offers.subtitle && !hasCoupons ? 'Catch a deal before its time runs out.' : subtitle;
  const others = deals.filter((deal) => deal.id !== deal_of_day?.id);
  const bargains = BARGAINS.flatMap((slug) => collections.filter((c) => c.slug === slug));
  const empty = !coupons.length && !deals.length && !bargains.length && !discounted.length;
  return (
    <>
      <OffersTop offers={{ title, subtitle: intro }} />
      <div className="container-page space-y-10 py-7">
        {empty && <EmptyState icon={<TicketPercent />} title="No offers right now" text={`New ${hasCoupons ? 'coupons and deals' : 'deals'} appear here as soon as they start.`} action={<Button href={routes.shop}>See all products</Button>} />}
        {liveItems(banners).length > 0 && (
          <div data-edit="offers">
            <PromoCards banners={fillLinks(liveLinks(banners, site.features), designTokens(site.settings))} columns={4} path="banners" />
          </div>
        )}
        {coupons.length > 0 && (
          <section>
            <SectionHeading title="Coupon codes" icon="/images/icons/bolt.webp" subtitle="Enter the code in your cart. One coupon for each order." className="mb-4" />
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {coupons.map((coupon) => (
                <li key={coupon.code}>
                  <CouponTicket coupon={coupon} />
                </li>
              ))}
            </ul>
          </section>
        )}
        {(deal_of_day || others.length > 0) && (
          <section>
            <SectionHeading title="Deals ending soon" icon="/images/icons/fire.webp" className="mb-4" />
            <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
              {deal_of_day && (
                <li className="col-span-2 grid sm:max-lg:col-span-3">
                  <DealCard deal={deal_of_day} wide />
                </li>
              )}
              {others.map((deal) => (
                <li key={deal.id}>
                  <DealTile deal={deal} />
                </li>
              ))}
            </ul>
          </section>
        )}
        {bargains.length > 0 && (
          <section>
            <SectionHeading title="Shop by budget" icon="/images/icons/backpack.webp" viewAll={routes.collections} className="mb-4" />
            <CollectionTiles collections={bargains} />
          </section>
        )}
        <ProductRail label="Biggest discounts" title="Biggest discounts" icon="/images/icons/trophy.webp" products={discounted} viewAll={listingUrl(routes.shop, { sort: 'discount' })} />
      </div>
    </>
  );
}
