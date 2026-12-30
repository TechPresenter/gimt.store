import type { ProductQuery, QuoteKind, TermType } from '@/types/api';
import { toQuery } from './query';

export const routes = {
  home: '/',
  shop: '/shop',
  categories: '/categories',
  ebooks: '/ebooks',
  exams: '/exams',
  collections: '/collections',
  brands: '/brands',
  offers: '/offers',
  cart: '/cart',
  checkout: '/checkout',
  wishlist: '/wishlist',
  trackOrder: '/track-order',
  login: '/login',
  register: '/register',
  forgotPassword: '/forgot-password',
  account: '/account',
  orders: '/account/orders',
  library: '/account/library',
  addresses: '/account/addresses',
  profile: '/account/profile',
  accountReviews: '/account/reviews',
  accountQuotes: '/account/quotes',
  vendor: '/become-a-vendor',
  about: '/about',
  contact: '/contact',
  help: '/help',
  blog: '/blog',
  partnership: '/partnership',
  terms: '/policies/terms',
  privacy: '/policies/privacy',
  shippingPolicy: '/policies/shipping',
  returnsPolicy: '/policies/returns',

  category: (parent: string, child?: string) => `/category/${parent}${child ? `/${child}` : ''}`,
  product: (slug: string) => `/product/${slug}`,
  collection: (slug: string) => `/collection/${slug}`,
  brand: (slug: string) => `/brand/${slug}`,
  author: (slug: string) => `/author/${slug}`,
  exam: (slug: string) => `/exam/${slug}`,
  post: (slug: string) => `/blog/${slug}`,
  /** Page made in the visual editor. */
  landing: (slug: string) => `/p/${slug}`,
  order: (number: string) => `/account/orders/${number}`,
  invoice: (number: string) => `/account/orders/${number}/invoice`,
  checkoutResult: (number: string) => `/checkout/result?order=${encodeURIComponent(number)}`,
  bulkOrder: (kind?: QuoteKind) => `/bulk-order${kind ? `?kind=${kind}` : ''}`,
  search: (q: string) => `/search?q=${encodeURIComponent(q.trim())}`,
};

/** Exams, classes and courses have pages of their own; other terms are filters on /shop. */
export const termUrl = (type: TermType, slug: string) =>
  type === 'exam' || type === 'class' || type === 'course' ? `/${type}/${slug}` : `/shop?${type}=${slug}`;

/** A listing URL with filters. Page 1 and empty values are left out so clean URLs stay canonical. */
export const listingUrl = (base: string, query: ProductQuery = {}) =>
  base + toQuery({ ...query, page: query.page === '1' ? undefined : query.page });

/** Only same-site paths survive, so ?next= cannot send people to another website. */
export function safeNext(next: string | null | undefined, fallback: string = routes.account): string {
  if (!next || !next.startsWith('/') || /^\/[/\\]/.test(next) || /[\\\u0000-\u001f]/.test(next)) return fallback;
  return /^\/(login|register|forgot-password|reset-password)(?![\w-])/.test(next) ? fallback : next;
}

export const loginUrl = (next?: string) => {
  const target = safeNext(next, '');
  return target && target !== '/' ? `${routes.login}?next=${encodeURIComponent(target)}` : routes.login;
};

export const phoneHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, '')}`;
export const whatsappHref = (phone: string, text?: string) => `https://wa.me/${phone.replace(/\D/g, '')}${toQuery({ text })}`;
