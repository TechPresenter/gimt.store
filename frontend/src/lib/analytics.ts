'use client';

import type { Cart, OrderDetail, ProductCard, SiteSettings } from '@/types/api';
import type { ConsentGroup } from './consent';
import { countGoal, type Goal } from './visits';

type Ids = SiteSettings['analytics'];
type Args = Record<string, unknown>;
/** The fields events need; ProductCard and search suggestions both fit. */
type TrackedProduct = Pick<ProductCard, 'id' | 'name' | 'price' | 'mrp'> & Partial<Pick<ProductCard, 'brand' | 'category'>>;

export interface TrackEvents {
  view_item_list: { list: string; items: TrackedProduct[] };
  view_item: { product: TrackedProduct };
  add_to_cart: { product: TrackedProduct; qty: number };
  remove_from_cart: { product: TrackedProduct; qty: number };
  begin_checkout: { cart: Cart };
  add_shipping_info: { cart: Cart; method: string };
  add_payment_info: { cart: Cart; method: string };
  /** Sent once per order number, however often the page is opened. */
  purchase: { order: OrderDetail };
  search: { term: string; results: number };
  generate_lead: { kind: string };
  sign_up: undefined;
  login: undefined;
}

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    fbq?: ((...args: unknown[]) => void) & { queue?: unknown[][]; callMethod?: (...args: unknown[]) => void; loaded?: boolean; version?: string; push?: unknown };
    clarity?: ((...args: unknown[]) => void) & { q?: unknown[][] };
  }
}

/** Set once consent is given; until then no track() call reaches the services. */
let active: Ids | null = null;

const META_EVENTS: Partial<Record<keyof TrackEvents, string>> = {
  view_item: 'ViewContent',
  add_to_cart: 'AddToCart',
  begin_checkout: 'InitiateCheckout',
  add_payment_info: 'AddPaymentInfo',
  purchase: 'Purchase',
  search: 'Search',
  generate_lead: 'Lead',
  sign_up: 'CompleteRegistration',
};

const item = (p: TrackedProduct, qty = 1, index?: number) => ({
  item_id: String(p.id),
  item_name: p.name,
  item_brand: p.brand?.name,
  item_category: p.category?.name,
  price: p.price,
  discount: Math.max(0, p.mrp - p.price),
  quantity: qty,
  index,
});

const money = (value: number, items: object[], extra: Args = {}): Args => ({ currency: 'INR', value: Math.round(value * 100) / 100, items, ...extra });
const cartPayload = (cart: Cart, extra: Args = {}) =>
  money(cart.totals.grand_total, cart.items.map((i) => item(i.product, i.qty)), { coupon: cart.coupon?.code, ...extra });

const payloads: { [K in keyof TrackEvents]: (e: TrackEvents[K]) => Args } = {
  view_item_list: ({ list, items }) => ({ item_list_name: list, items: items.map((p, i) => ({ ...item(p, 1, i), item_list_name: list })) }),
  view_item: ({ product }) => money(product.price, [item(product)]),
  add_to_cart: ({ product, qty }) => money(product.price * qty, [item(product, qty)]),
  remove_from_cart: ({ product, qty }) => money(product.price * qty, [item(product, qty)]),
  begin_checkout: ({ cart }) => cartPayload(cart),
  add_shipping_info: ({ cart, method }) => cartPayload(cart, { shipping_tier: method }),
  add_payment_info: ({ cart, method }) => cartPayload(cart, { payment_type: method }),
  purchase: ({ order }) =>
    money(
      order.grand_total,
      order.items.map((i) => ({ item_id: String(i.product_id ?? i.sku ?? i.id), item_name: i.name, price: i.price, discount: Math.max(0, i.mrp - i.price), quantity: i.qty })),
      { transaction_id: order.order_number, tax: order.tax_total, shipping: order.shipping_total, coupon: order.coupon_code ?? undefined },
    ),
  search: ({ term, results }) => ({ search_term: term, results }),
  generate_lead: ({ kind }) => ({ lead_source: kind }),
  sign_up: () => ({ method: 'email' }),
  login: () => ({ method: 'email' }),
};

/** What the shop's own counter keeps of an event. Lists and steps that no report asks for are missing. */
const goals: { [K in keyof TrackEvents]?: (e: TrackEvents[K]) => Goal } = {
  view_item: ({ product }) => ({ name: 'view_item', product_id: product.id }),
  add_to_cart: ({ product }) => ({ name: 'add_to_cart', product_id: product.id }),
  remove_from_cart: ({ product }) => ({ name: 'remove_from_cart', product_id: product.id }),
  begin_checkout: () => ({ name: 'begin_checkout' }),
  add_payment_info: ({ method }) => ({ name: 'add_payment_info', label: method }),
  purchase: ({ order }) => ({ name: 'purchase', order_number: order.order_number }),
  search: ({ term }) => ({ name: 'search', label: term }),
  generate_lead: ({ kind }) => ({ name: /^(newsletter|popup)$/.test(kind) ? 'newsletter' : 'generate_lead', label: kind }),
  sign_up: () => ({ name: 'sign_up' }),
  login: () => ({ name: 'login' }),
};

function alreadySent(orderNumber: string): boolean {
  const key = `gimt_purchase_${orderNumber}`;
  try {
    if (localStorage.getItem(key)) return true;
    localStorage.setItem(key, '1');
  } catch {
    // Storage blocked: better to report the sale than to lose it.
  }
  return false;
}

/** Tells the shop's own counter at once, and Google, Meta and Clarity as soon as the visitor has agreed to them. */
export function track<K extends keyof TrackEvents>(event: K, ...[data]: TrackEvents[K] extends undefined ? [] : [TrackEvents[K]]): void {
  const goal = goals[event]?.(data as TrackEvents[K]);
  if (goal) countGoal(goal);
  if (!active) return;
  if (event === 'purchase' && alreadySent((data as TrackEvents['purchase']).order.order_number)) return;
  const payload = payloads[event](data as TrackEvents[K]);

  if (active.ga4_id) window.gtag?.('event', event, payload);
  if (active.gtm_id) window.dataLayer?.push({ ecommerce: null }, { event, ecommerce: payload });
  const metaEvent = META_EVENTS[event];
  if (active.meta_pixel_id && metaEvent) {
    const items = payload.items as { item_id: string; quantity: number }[] | undefined;
    window.fbq?.('track', metaEvent, {
      ...(payload.value !== undefined && { value: payload.value, currency: 'INR' }),
      ...(items && { content_type: 'product', content_ids: items.map((i) => i.item_id), contents: items.map((i) => ({ id: i.item_id, quantity: i.quantity })) }),
      ...(event === 'search' && { search_string: payload.search_term }),
    });
  }
  if (active.clarity_id) window.clarity?.('event', event);
}

function addScript(src: string) {
  const script = document.createElement('script');
  script.async = true;
  script.src = src;
  document.head.append(script);
}

/** Marks the recording in Clarity, so that it can be found by them. Never a name, a number or an address. */
export function tagClarity(tags: Record<string, string>): void {
  if (active?.clarity_id) for (const [name, value] of Object.entries(tags)) window.clarity?.('set', name, value);
}

/** Loads the configured tags. Called by ConsentProvider after the visitor accepts; safe to call twice. */
export function startAnalytics(ids: Ids, allowed: ConsentGroup[]): void {
  if (active || !Object.values(ids).some(Boolean)) return;
  active = ids;
  window.dataLayer ??= [];

  if (ids.ga4_id) {
    // gtag.js only understands `arguments` objects, not arrays.
    window.gtag = function gtag() {
      window.dataLayer?.push(arguments);
    };
    window.gtag('js', new Date());
    window.gtag('config', ids.ga4_id);
    addScript(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(ids.ga4_id)}`);
  }
  if (ids.gtm_id) {
    window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
    addScript(`https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(ids.gtm_id)}`);
  }
  if (ids.meta_pixel_id) {
    const fbq: NonNullable<Window['fbq']> = (...args: unknown[]) => {
      if (fbq.callMethod) fbq.callMethod(...args);
      else fbq.queue?.push(args);
    };
    Object.assign(fbq, { queue: [], loaded: true, version: '2.0', push: fbq });
    window.fbq = fbq;
    fbq('init', ids.meta_pixel_id);
    fbq('track', 'PageView');
    addScript('https://connect.facebook.net/en_US/fbevents.js');
  }
  if (ids.clarity_id) {
    const clarity: NonNullable<Window['clarity']> = (...args: unknown[]) => void (clarity.q ??= []).push(args);
    window.clarity = clarity;
    // Clarity's consent API v2. Without it Clarity sets no cookie and sees every page as a new visit.
    const answer = (group: ConsentGroup) => (allowed.includes(group) ? 'granted' : 'denied');
    clarity('consentv2', { ad_Storage: answer('marketing'), analytics_Storage: answer('analytics') });
    addScript(`https://www.clarity.ms/tag/${encodeURIComponent(ids.clarity_id)}`);
  }
}
