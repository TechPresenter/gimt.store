import type { BlogPost, FaqGroup, ProductCard, ProductDetail } from '@/types/api';
import type { SiteFeatures } from '@/types/appearance';
import type { JsonLdNode as JsonLd, SeoStructuredData } from '@/types/seo';
import { isOn } from './design/features';
import { absoluteUrl, SITE_URL } from './env';
import { absoluteMediaUrl } from './media';
import { excerpt } from './text';
import { routes } from './urls';

/** Structured data builders for pages. What describes the shop itself comes from getStructuredData(). Render with <JsonLd data={…} />. */
const OG_IMAGE = '/images/brand/og-default.jpg';
const ORG_ID = `${SITE_URL}/#organization`;
const context = (data: JsonLd): JsonLd => ({ '@context': 'https://schema.org', ...data });

export const breadcrumbLd = (items: { name: string; url: string }[]): JsonLd =>
  context({
    '@type': 'BreadcrumbList',
    itemListElement: [{ name: 'Home', url: '/' }, ...items].map((item, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: item.name,
      item: absoluteUrl(item.url),
    })),
  });

export const itemListLd = (products: ProductCard[], name: string, startAt = 1): JsonLd =>
  context({
    '@type': 'ItemList',
    name,
    numberOfItems: products.length,
    itemListElement: products.map((p, i) => ({ '@type': 'ListItem', position: startAt + i, url: absoluteUrl(routes.product(p.slug)), name: p.name })),
  });

function bookFormat({ type, book }: ProductDetail): string | undefined {
  if (type === 'digital') return 'https://schema.org/EBook';
  if (/hard/i.test(book?.binding ?? '')) return 'https://schema.org/Hardcover';
  return /paper|soft/i.test(book?.binding ?? '') ? 'https://schema.org/Paperback' : undefined;
}

/** Delivery and returns: products point to the terms of the shop, and state only what differs from them. */
function offerPolicies(p: ProductDetail, shop: SeoStructuredData | null): JsonLd {
  const services = shop?.policies?.hasShippingService as { '@id': string }[] | undefined;
  const returns = shop?.policies?.hasMerchantReturnPolicy as { '@id': string } | undefined;
  const final = p.type === 'digital' || !p.is_returnable;
  return {
    ...(p.type === 'physical' && services?.length && { shippingDetails: { '@type': 'OfferShippingDetails', hasShippingService: services.map((s) => ({ '@id': s['@id'] })) } }),
    ...(returns && {
      hasMerchantReturnPolicy: final
        ? { '@type': 'MerchantReturnPolicy', applicableCountry: 'IN', returnPolicyCategory: 'https://schema.org/MerchantReturnNotPermitted', merchantReturnLink: absoluteUrl(routes.returnsPolicy) }
        : { '@id': returns['@id'] },
    }),
  };
}

/** Product, or Product + Book. Ratings come only from structured_rating, never from demo numbers. Without a shop to buy it in there is no offer. */
export function productLd(p: ProductDetail, shop: SeoStructuredData | null, features: SiteFeatures): JsonLd {
  const hasAuthors = isOn(features, 'authors');
  const url = absoluteUrl(routes.product(p.slug));
  const images = p.images.length ? p.images.map((i) => i.path) : p.image ? [p.image] : [];
  const brand = p.brand?.name ?? shop?.default_brand;

  return context({
    '@type': p.is_book ? ['Product', 'Book'] : 'Product',
    '@id': `${url}#product`,
    name: p.name,
    url,
    sku: p.sku,
    description: excerpt(p.short_description ?? p.description ?? p.name, 500),
    image: images.map((path) => absoluteMediaUrl(path, 1280)),
    category: p.category.name,
    ...(brand && { brand: { '@type': 'Brand', name: brand } }),
    ...(p.book?.isbn13 && { gtin13: p.book.isbn13 }),
    ...(p.is_book && {
      isbn: p.book?.isbn13 ?? p.book?.isbn10 ?? undefined,
      author: p.author_list.map((a) => ({ '@type': 'Person', name: a.name, ...(hasAuthors && { url: absoluteUrl(routes.author(a.slug)) }) })),
      publisher: p.brand ? { '@type': 'Organization', name: p.brand.name } : undefined,
      bookEdition: p.book?.edition ?? undefined,
      numberOfPages: p.book?.pages ?? undefined,
      inLanguage: p.book?.language ?? undefined,
      bookFormat: bookFormat(p),
    }),
    ...(p.structured_rating && {
      aggregateRating: { '@type': 'AggregateRating', ratingValue: p.structured_rating.avg, reviewCount: p.structured_rating.count },
    }),
    ...(isOn(features, 'buying') && {
      offers: {
        '@type': 'Offer',
        url,
        priceCurrency: 'INR',
        price: p.price,
        priceValidUntil: p.deal_ends_at?.slice(0, 10),
        availability: `https://schema.org/${p.in_stock ? 'InStock' : 'OutOfStock'}`,
        itemCondition: 'https://schema.org/NewCondition',
        seller: { '@id': ORG_ID },
        ...offerPolicies(p, shop),
      },
    }),
  });
}

export const faqLd = (groups: FaqGroup[]): JsonLd =>
  context({
    '@type': 'FAQPage',
    mainEntity: groups.flatMap((g) => g.items).map((f) => ({
      '@type': 'Question',
      name: f.question,
      acceptedAnswer: { '@type': 'Answer', text: f.answer },
    })),
  });

export const blogPostLd = (post: BlogPost): JsonLd =>
  context({
    '@type': 'BlogPosting',
    headline: post.title,
    description: post.seo_description ?? post.excerpt ?? excerpt(post.body),
    image: post.cover ? absoluteMediaUrl(post.cover, 1280) : absoluteUrl(OG_IMAGE),
    datePublished: post.published_at,
    dateModified: post.updated_at,
    author: post.author_name ? { '@type': 'Person', name: post.author_name } : { '@id': ORG_ID },
    publisher: { '@id': ORG_ID },
    mainEntityOfPage: absoluteUrl(routes.post(post.slug)),
  });
