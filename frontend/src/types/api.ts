import type { VisitCounting } from './analytics';
import type { MaintenanceNotice, SiteFeatures } from './appearance';
import type { SiteDesign } from './design';

/**
 * Canonical API shapes. The PHP API returns exactly these field names (snake_case).
 * Money: number, INR, GST-inclusive, max 2 decimals. Dates: ISO 8601 with +05:30, or null.
 * Image fields: "/images/..." = static file served by Next; anything else = media path, use mediaUrl().
 */

// ── Envelope ────────────────────────────────────────────────
export interface ApiOk<T, M = undefined> {
  data: T;
  meta: M;
}
export interface ApiErrorBody {
  error: { code: string; message: string; fields?: Record<string, string> };
}
export interface PageMeta {
  page: number;
  per_page: number;
  total: number;
  total_pages: number;
}

// ── Catalogue ───────────────────────────────────────────────
export type TermType = 'class' | 'course' | 'exam' | 'subject' | 'board' | 'language';

export interface CategoryNode {
  id: number;
  parent_id: number | null;
  name: string;
  short_name: string | null;
  slug: string;
  /** "/category/books-textbooks" or "/category/books-textbooks/school-books" */
  url: string;
  tagline: string | null;
  icon: string | null;
  image: string | null;
  tint: string | null;
  product_count: number;
  children: CategoryNode[];
}

export interface CategoryDetail extends CategoryNode {
  description: string | null;
  seo_title: string | null;
  seo_description: string | null;
  seo_content: string | null;
  parent: { name: string; slug: string; url: string } | null;
}

export interface Term {
  id: number;
  type: TermType;
  name: string;
  slug: string;
  tagline: string | null;
  icon: string | null;
  tint: string | null;
  is_popular: boolean;
  product_count: number;
}
export interface TermDetail extends Term {
  description: string | null;
  seo_title: string | null;
  seo_description: string | null;
}

export interface Brand {
  id: number;
  kind: 'brand' | 'publisher';
  name: string;
  slug: string;
  logo: string | null;
  description: string | null;
  product_count: number;
}
export interface Author {
  id: number;
  name: string;
  slug: string;
  bio: string | null;
  photo: string | null;
  product_count: number;
}

export interface Collection {
  id: number;
  name: string;
  slug: string;
  tagline: string | null;
  description: string | null;
  image: string | null;
  icon: string | null;
  tint: string | null;
  product_count: number;
  seo_title: string | null;
  seo_description: string | null;
}

/** Used in every grid / rail / cart suggestion. */
export interface ProductCard {
  id: number;
  type: 'physical' | 'digital';
  is_book: boolean;
  is_combo: boolean;
  name: string;
  subtitle: string | null;
  slug: string;
  image: string | null;
  mrp: number;
  /** Effective selling price (deal price while a deal is active). */
  price: number;
  /** Whole percent off MRP, 0 when none. */
  discount_percent: number;
  deal_ends_at: string | null;
  in_stock: boolean;
  /** Only set when 1..low_stock_threshold units remain. */
  low_stock_left: number | null;
  max_per_order: number;
  rating_avg: number;
  rating_count: number;
  is_bestseller: boolean;
  is_new: boolean;
  brand: { name: string; slug: string } | null;
  authors: string[];
  category: { name: string; slug: string; url: string };
}

export interface ProductDetail extends ProductCard {
  sku: string;
  short_description: string | null;
  /** Sanitised HTML */
  description: string | null;
  highlights: string[];
  images: { path: string; alt: string | null }[];
  specs: { label: string; value: string }[];
  book: {
    isbn13: string | null;
    isbn10: string | null;
    edition: string | null;
    language: string | null;
    pages: number | null;
    binding: string | null;
    publication_year: number | null;
  } | null;
  author_list: { name: string; slug: string }[];
  brand_detail: Brand | null;
  terms: { type: TermType; name: string; slug: string }[];
  breadcrumbs: { name: string; url: string }[];
  bundle_items: (ProductCard & { qty: number })[];
  /** Active files, no paths. has_sample = a free preview exists. */
  digital: { file_count: number; total_bytes: number; formats: string[]; has_sample: boolean } | null;
  is_returnable: boolean;
  weight_grams: number;
  gst_rate: number;
  /** Real, approved, non-demo reviews only: use this (never rating_avg) for structured data. */
  structured_rating: { avg: number; count: number } | null;
  seo_title: string | null;
  seo_description: string | null;
  updated_at: string;
}

export type ProductSort = 'relevance' | 'popular' | 'newest' | 'price_asc' | 'price_desc' | 'rating' | 'discount';

/** Query string of GET /products. Multi-value filters are comma-separated slugs. */
export interface ProductQuery {
  q?: string;
  category?: string;
  brand?: string;
  author?: string;
  class?: string;
  course?: string;
  exam?: string;
  subject?: string;
  board?: string;
  language?: string;
  type?: 'physical' | 'digital';
  collection?: string;
  is_combo?: '1';
  min_price?: string;
  max_price?: string;
  min_rating?: string;
  min_discount?: string;
  in_stock?: '1';
  sort?: ProductSort;
  page?: string;
  per_page?: string;
}

export interface FacetOption {
  slug: string;
  name: string;
  count: number;
}
export interface Facets {
  categories: FacetOption[];
  brands: FacetOption[];
  authors: FacetOption[];
  classes: FacetOption[];
  courses: FacetOption[];
  exams: FacetOption[];
  subjects: FacetOption[];
  boards: FacetOption[];
  languages: FacetOption[];
  types: FacetOption[];
  price: { min: number; max: number };
  /** Has any product of the shop been rated yet? */
  has_ratings: boolean;
}
export interface ProductListMeta extends PageMeta {
  facets: Facets;
  sort: ProductSort;
  /** Set when q matched nothing and close alternatives are returned instead. */
  did_you_mean: string | null;
  /** No product has all the words of q; the products returned have some of them. */
  partial: boolean;
}

export interface SearchSuggest {
  products: Pick<ProductCard, 'id' | 'name' | 'slug' | 'image' | 'price' | 'mrp' | 'authors' | 'type'>[];
  categories: { name: string; url: string }[];
  authors: { name: string; slug: string }[];
  brands: { name: string; slug: string }[];
  popular: string[];
}

export interface Review {
  id: number;
  author_name: string;
  rating: number;
  title: string | null;
  body: string | null;
  is_verified: boolean;
  admin_reply: string | null;
  created_at: string;
  /** only in the author's own list: /account/reviews and the answer to a new review */
  status?: 'pending' | 'approved' | 'rejected';
  product?: { name: string; slug: string; image: string | null };
}
export interface ReviewListMeta extends PageMeta {
  rating_avg: number;
  rating_count: number;
  /** index 0 = 5 stars … index 4 = 1 star */
  histogram: [number, number, number, number, number];
}

// ── Homepage & site ─────────────────────────────────────────
export interface Deal {
  id: number;
  title: string | null;
  product: ProductCard;
  /** Countdown target. */
  ends_at: string;
}

export interface PublicCoupon {
  code: string;
  title: string;
  description: string | null;
  type: 'percent' | 'fixed' | 'free_shipping';
  value: number;
  max_discount: number | null;
  min_subtotal: number;
  ends_at: string | null;
}

export interface SiteSettings {
  store_name: string;
  tagline: string;
  legal_line: string;
  support_phone: string;
  support_email: string;
  support_hours: string;
  whatsapp: string | null;
  address: { line1: string; city: string; state: string; pincode: string; country: string };
  free_shipping_above: number;
  cod_enabled: boolean;
  online_payment_enabled: boolean;
  /** Ways to pay online that are switched on; empty without online payment. */
  payment_methods: PaymentOption['methods'];
  /** Local development only: pay without a gateway. */
  payment_simulator: boolean;
  /** Can the store send order updates on WhatsApp? Only then customers are asked for their consent. */
  whatsapp_updates: boolean;
  /** The seller has a GSTIN. Without one nothing may be shown as GST and there are no GST invoices. */
  gst_registered: boolean;
  social: { youtube: string; linkedin: string; instagram: string; facebook: string; x: string };
  apps: { google_play: string; app_store: string };
  analytics: { ga4_id: string; gtm_id: string; meta_pixel_id: string; clarity_id: string };
  verification: { google: string; bing: string; facebook: string };
  indexnow_key: string;
  return_window_days: number;
  /** The shop's own visitor statistics; null = nobody is counted. */
  counting: VisitCounting | null;
}

export interface SiteBootstrap {
  settings: SiteSettings;
  categories: CategoryNode[];
  collections: Pick<Collection, 'name' | 'slug' | 'icon' | 'tagline'>[];
  popular_exams: Pick<Term, 'name' | 'slug' | 'icon'>[];
  /** The published design: theme, header, footer, floating elements, popups and Hindi texts. */
  design: SiteDesign;
  features: SiteFeatures;
  /** Filled while the shop is closed (feature "shop_open"). */
  maintenance: MaintenanceNotice | null;
}

// ── Content ─────────────────────────────────────────────────
export interface ContentPage {
  slug: string;
  title: string;
  body: string;
  seo_title: string | null;
  seo_description: string | null;
  updated_at: string;
}
export interface BlogPostCard {
  slug: string;
  title: string;
  excerpt: string | null;
  cover: string | null;
  topic: string | null;
  author_name: string | null;
  published_at: string;
  read_minutes: number;
}
export interface BlogPost extends BlogPostCard {
  body: string;
  seo_title: string | null;
  seo_description: string | null;
  updated_at: string;
  related: BlogPostCard[];
}
export interface FaqGroup {
  topic: string;
  items: { id: number; question: string; answer: string }[];
}

// ── Auth & account ──────────────────────────────────────────
export interface User {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  avatar: string | null;
  email_verified: boolean;
  marketing_opt_in: boolean;
  whatsapp_opt_in: boolean;
  whatsapp_marketing_opt_in: boolean;
  created_at: string;
}
export interface AuthState {
  user: User | null;
  cart_count: number;
  wishlist_ids: number[];
}
export interface Address {
  id: number;
  label: string;
  name: string;
  phone: string;
  line1: string;
  line2: string | null;
  landmark: string | null;
  city: string;
  state: string;
  pincode: string;
  is_default: boolean;
}
export type AddressInput = Omit<Address, 'id'>;

export interface AccountOverview {
  user: User;
  order_count: number;
  active_order_count: number;
  wishlist_count: number;
  library_count: number;
  recent_orders: OrderCard[];
}

// ── Cart & checkout ─────────────────────────────────────────
export interface CartItem {
  id: number;
  product: ProductCard;
  qty: number;
  line_mrp: number;
  line_total: number;
  /** e.g. "Only 2 left" / "Out of stock"; null = fine. */
  issue: string | null;
  /** Number of an order of this customer that contains the product and is not paid yet. */
  unpaid_order: string | null;
  /** The customer already owns this e-book. */
  in_library: boolean;
}
export interface CartTotals {
  item_count: number;
  mrp_total: number;
  subtotal: number;
  product_discount: number;
  coupon_discount: number;
  /** Known only at checkout (needs a pincode); the cart shows an estimate for the standard method. */
  shipping_total: number;
  cod_fee: number;
  tax_total: number;
  grand_total: number;
  you_save: number;
  /** Amount still needed for free delivery, 0 when reached or nothing to ship. */
  free_shipping_gap: number;
}
export interface Cart {
  items: CartItem[];
  coupon: { code: string; title: string; discount: number } | null;
  /** Why a stored coupon no longer applies. */
  coupon_message: string | null;
  has_physical: boolean;
  has_digital: boolean;
  totals: CartTotals;
}

export interface PincodeCheck {
  pincode: string;
  serviceable: boolean;
  cod_available: boolean;
  eta_from: string | null;
  eta_to: string | null;
  message: string;
}

export interface ShippingOption {
  code: string;
  name: string;
  description: string | null;
  charge: number;
  eta_from: string;
  eta_to: string;
}
export interface PaymentOption {
  code: 'cashfree' | 'cod';
  name: string;
  description: string;
  available: boolean;
  /** Why it is unavailable, shown to the customer. */
  reason: string | null;
  fee: number;
  /** Ways to pay online that are switched on in the payment settings; empty for cash. */
  methods: ('upi' | 'cards' | 'netbanking' | 'wallets' | 'paylater' | 'emi')[];
}
/** POST /checkout/quote: the one place totals are computed before ordering. */
export interface CheckoutQuote {
  cart: Cart;
  serviceable: boolean;
  message: string | null;
  shipping_options: ShippingOption[];
  payment_options: PaymentOption[];
}
export interface CheckoutInput {
  /** Required when the cart has physical items. */
  address_id?: number;
  shipping_method?: string;
  payment_method: 'cashfree' | 'cod';
  gstin?: string;
  business_name?: string;
  customer_note?: string;
  whatsapp_opt_in?: boolean;
  /** Grand total the customer saw; the server rejects with `price_changed` when it differs. */
  expected_total: number;
  /** UUID per checkout attempt; a retry with the same key returns the same order. */
  idempotency_key: string;
}
export interface CheckoutResult {
  order_number: string;
  payment_method: 'cashfree' | 'cod';
  payment: PaymentStart | null;
}
export interface PaymentStart {
  gateway: 'cashfree' | 'simulator';
  mode: 'sandbox' | 'production' | 'simulator';
  payment_session_id: string | null;
  amount: number;
}

// ── Orders ──────────────────────────────────────────────────
export type OrderStatus =
  | 'pending_payment'
  | 'placed'
  | 'processing'
  | 'packed'
  | 'shipped'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled'
  | 'returned';
export type PaymentStatus = 'unpaid' | 'paid' | 'failed' | 'partially_refunded' | 'refunded';

export interface OrderCard {
  order_number: string;
  status: OrderStatus;
  payment_status: PaymentStatus;
  payment_method: 'cashfree' | 'cod';
  grand_total: number;
  item_count: number;
  created_at: string;
  items: { name: string; slug: string | null; image: string | null; qty: number }[];
}
export interface OrderItem {
  id: number;
  product_id: number | null;
  type: 'physical' | 'digital';
  /** null: the product is gone. */
  category: { slug: string } | null;
  name: string;
  slug: string | null;
  sku: string | null;
  image: string | null;
  mrp: number;
  price: number;
  qty: number;
  discount: number;
  line_total: number;
  gst_rate: number;
  tax_amount: number;
  hsn_code: string | null;
  returned_qty: number;
  can_review: boolean;
  can_return: boolean;
  /** Pieces a new return request may still name. */
  returnable_qty: number;
}
export interface OrderEvent {
  status: string;
  message: string | null;
  created_at: string;
}
export interface Shipment {
  id: number;
  courier: string;
  tracking_number: string;
  tracking_url: string | null;
  status: 'packed' | 'shipped' | 'in_transit' | 'out_for_delivery' | 'delivered' | 'failed' | 'returned';
  eta: string | null;
  shipped_at: string | null;
  delivered_at: string | null;
}
export interface OrderAddress {
  name: string;
  phone: string;
  line1: string;
  line2: string | null;
  landmark: string | null;
  city: string;
  state: string;
  pincode: string;
}
export interface OrderDetail extends Omit<OrderCard, 'items'> {
  invoice_number: string | null;
  items: OrderItem[];
  contact_email: string;
  contact_phone: string;
  contact_name: string;
  /** null for digital-only orders */
  address: OrderAddress | null;
  gstin: string | null;
  business_name: string | null;
  customer_note: string | null;
  mrp_total: number;
  subtotal: number;
  coupon_code: string | null;
  coupon_discount: number;
  shipping_method: string | null;
  shipping_total: number;
  cod_fee: number;
  tax_total: number;
  refunded_total: number;
  events: OrderEvent[];
  shipments: Shipment[];
  returns: ReturnRequest[];
  can_cancel: boolean;
  can_pay: boolean;
  /** Why an order that waits for its payment cannot be paid: its time is over, or online payment is switched off. */
  pay_problem: 'expired' | 'unavailable' | null;
  has_digital: boolean;
  placed_at: string | null;
  delivered_at: string | null;
}
/** Public tracking: order number + phone or e-mail. No address, no prices beyond the total. */
export interface TrackingResult {
  order_number: string;
  status: OrderStatus;
  payment_status: PaymentStatus;
  payment_method: 'cashfree' | 'cod';
  grand_total: number;
  item_count: number;
  created_at: string;
  ship_city: string | null;
  items: { name: string; image: string | null; qty: number }[];
  events: OrderEvent[];
  shipments: Shipment[];
}
export interface ReturnRequest {
  id: number;
  order_number: string;
  order_item_id: number;
  item_name: string;
  qty: number;
  reason: string;
  details: string | null;
  status: 'requested' | 'approved' | 'rejected' | 'received' | 'refunded';
  admin_note: string | null;
  created_at: string;
}
export interface InvoiceData {
  order: OrderDetail;
  seller: { name: string; address: string; gstin: string; email: string; phone: string; state: string };
  /** true when ship state = seller state → CGST + SGST, else IGST */
  intra_state: boolean;
  tax_summary: { gst_rate: number; taxable: number; cgst: number; sgst: number; igst: number }[];
}

// ── Digital library ─────────────────────────────────────────
export interface LibraryItem {
  entitlement_id: number;
  product: { name: string; slug: string; image: string | null; authors: string[] };
  order_number: string;
  purchased_at: string;
  downloads_left: number;
  max_downloads: number;
  files: { id: number; title: string; format: string; size_bytes: number }[];
}
export interface DownloadLink {
  /** Relative, single use, valid 10 minutes: /api/v1/downloads/{token} */
  url: string;
  expires_at: string;
}

// ── Enquiries ───────────────────────────────────────────────
export type QuoteKind = 'bulk_order' | 'partnership' | 'custom_book_sets' | 'lab_stem_kits';
export type QuoteStatus = 'new' | 'reviewing' | 'quoted' | 'accepted' | 'fulfilled' | 'rejected' | 'closed';
export interface BulkQuoteInput {
  kind: QuoteKind;
  institution_name: string;
  institution_type: string;
  contact_name: string;
  designation?: string;
  email: string;
  phone: string;
  city: string;
  state: string;
  pincode?: string;
  gstin?: string;
  requirement: string;
  estimated_qty?: number;
  budget?: number;
  needed_by?: string;
  whatsapp_opt_in?: boolean;
  items?: { product_id?: number; description: string; qty: number }[];
}
export interface BulkQuoteSummary {
  quote_number: string;
  kind: QuoteKind;
  status: QuoteStatus;
  institution_name: string;
  requirement: string;
  quoted_amount: number | null;
  quote_message: string | null;
  quote_valid_until: string | null;
  created_at: string;
  items: { description: string; qty: number; quoted_price: number | null }[];
}
export interface VendorInput {
  company: string;
  contact_name: string;
  email: string;
  phone: string;
  gstin?: string;
  address?: string;
  city: string;
  state: string;
  supplies: string;
  message?: string;
}
export interface ContactInput {
  name: string;
  email: string;
  phone?: string;
  subject: string;
  message: string;
  order_number?: string;
}
