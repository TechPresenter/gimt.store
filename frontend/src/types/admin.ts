/** Canonical shapes for /api/v1/admin/*. Same conventions as api.ts. Lists return `meta: PageMeta`. */
import type { OwnSecurity } from './security';
import type {
  BlogPost,
  CategoryNode,
  Collection,
  OrderAddress,
  OrderDetail,
  OrderStatus,
  PaymentStatus,
  PublicCoupon,
  QuoteKind,
  QuoteStatus,
  ReturnRequest,
  SiteSettings,
  Term,
  TermType,
} from './api';

/** The roles the shop came with, and any other name: roles can be made in the shop. */
export type AdminRole = 'super_admin' | 'manager' | 'catalog' | 'orders' | 'accounts' | 'support' | (string & {});
/** Resource names; a role either may `view` or `edit` each one. */
export type AdminResource =
  | 'dashboard'
  | 'orders'
  | 'products'
  | 'categories'
  | 'books'
  | 'inventory'
  | 'customers'
  | 'marketing'
  | 'offers'
  | 'bulk_orders'
  | 'analytics'
  | 'reports'
  | 'payments'
  | 'shipping'
  | 'cms'
  /** The design of the shop. */
  | 'appearance'
  /** Switches of the shop's functions. */
  | 'features'
  | 'vendors'
  | 'reviews'
  | 'seo'
  | 'settings'
  | 'staff';
export type Permissions = Partial<Record<AdminResource, 'view' | 'edit'>>;

export interface AdminUser {
  id: number;
  name: string;
  email: string;
  role: AdminRole;
  role_label: string;
  avatar: string | null;
  permissions: Permissions;
}
export interface AdminMe {
  user: AdminUser;
  /** Sidebar badges. */
  counts: {
    orders_to_process: number;
    unread_notifications: number;
    new_bulk_quotes: number;
    pending_reviews: number;
    open_returns: number;
    low_stock: number;
    new_messages: number;
    vendor_applications: number;
  };
  /** Maintenance mode is on: every page of the panel says so. */
  shop_closed: boolean;
  /** Missing until the tables of the Security Center exist. */
  security?: OwnSecurity;
}

// ── Dashboard ───────────────────────────────────────────────
/** GET /admin/dashboard?from=YYYY-MM-DD&to=YYYY-MM-DD (default: last 30 days) */
export interface StatTile {
  value: number;
  previous: number;
  /** Percent change vs the previous equal period; null when previous = 0. */
  change_percent: number | null;
  spark: number[];
}
export interface DashboardData {
  range: { from: string; to: string };
  orders: StatTile;
  revenue: StatTile;
  /** value = all customers; spark/change = new customers in range */
  customers: StatTile;
  products: StatTile;
  /** One point per bucket: day when range <= 31 days, else week or month. */
  sales: { date: string; label: string; revenue: number; orders: number }[];
  top_categories: { name: string; slug: string; revenue: number; percent: number }[];
  recent_orders: AdminOrderRow[];
  best_sellers: { id: number; name: string; slug: string; image: string | null; category: string; term: string | null; sold: number; revenue: number }[];
  inventory: { in_stock: number; low_stock: number; out_of_stock: number; digital: number; total: number };
}

// ── Orders ──────────────────────────────────────────────────
/** GET /admin/orders?q=&status= (or to_pack: placed and processing)&payment_status=&payment_method=&from=&to=&sort=&page= */
export interface AdminOrderRow {
  id: number;
  order_number: string;
  customer: { id: number; name: string; email: string; phone: string; avatar: string | null };
  item_count: number;
  grand_total: number;
  status: OrderStatus;
  payment_status: PaymentStatus;
  payment_method: 'cashfree' | 'cod';
  /** Paid in the test mode of Cashfree: no money came in, and it is in no report. */
  is_test: boolean;
  city: string | null;
  created_at: string;
}
export interface AdminPayment {
  id: number;
  order_number: string;
  gateway: 'cashfree' | 'cod' | 'simulator';
  /** In the test mode of Cashfree. */
  is_test: boolean;
  gateway_order_id: string | null;
  gateway_payment_id: string | null;
  amount: number;
  status: 'created' | 'pending' | 'success' | 'failed' | 'expired' | 'refunded';
  method: string | null;
  error_message: string | null;
  paid_at: string | null;
  created_at: string;
  customer_name: string;
}
export interface AdminRefund {
  id: number;
  order_number: string;
  /** The return this refund completes. */
  return_id: number | null;
  refund_ref: string;
  gateway_refund_id: string | null;
  amount: number;
  reason: string | null;
  mode: 'gateway' | 'manual';
  status: 'pending' | 'success' | 'failed';
  created_at: string;
  created_by: string | null;
}
export interface AdminOrderDetail extends OrderDetail {
  id: number;
  customer: AdminOrderRow['customer'] & { order_count: number; total_spent: number };
  address: OrderAddress | null;
  admin_note: string | null;
  cancel_reason: string | null;
  payments: AdminPayment[];
  refunds: AdminRefund[];
  /** Statuses this order may move to next. */
  next_statuses: OrderStatus[];
  /** Where the parcel leaves and comes back to. */
  sender: DispatchAddress;
  refundable_amount: number;
  /** All events, including internal ones. */
  timeline: { status: string; message: string | null; is_public: boolean; by: string | null; created_at: string }[];
}
export interface DispatchAddress {
  name: string;
  phone: string;
  line1: string;
  line2: string;
  city: string;
  state: string;
  pincode: string;
}
export interface AdminReturnRow extends ReturnRequest {
  customer_name: string;
  refund_value: number;
}

// ── Products & catalogue ────────────────────────────────────
/** GET /admin/products?q=&category=&brand=&type=&status=&stock=in|low|out&flag=&sort=&page= */
export interface AdminProductRow {
  id: number;
  type: 'physical' | 'digital';
  is_book: boolean;
  sku: string;
  isbn13: string | null;
  name: string;
  slug: string;
  image: string | null;
  category: { id: number; name: string };
  brand: string | null;
  mrp: number;
  price: number;
  stock_qty: number;
  low_stock_threshold: number;
  status: 'draft' | 'active' | 'archived';
  sold_count: number;
  updated_at: string;
}
/** Body of POST /admin/products and PUT /admin/products/{id}; GET returns AdminProduct. */
export interface AdminProductInput {
  type: 'physical' | 'digital';
  is_book: boolean;
  is_combo: boolean;
  sku: string;
  name: string;
  /** Blank = generated from the name. */
  slug: string;
  subtitle: string | null;
  short_description: string | null;
  description: string | null;
  highlights: string[];
  category_id: number;
  brand_id: number | null;
  vendor_id: number | null;
  mrp: number;
  price: number;
  cost_price: number | null;
  gst_rate: number;
  hsn_code: string | null;
  /** Used on create only; afterwards stock changes go through /admin/inventory. */
  stock_qty: number;
  low_stock_threshold: number;
  max_per_order: number;
  weight_grams: number;
  image: string | null;
  images: { path: string; alt: string | null }[];
  specs: { label: string; value: string }[];
  status: 'draft' | 'active' | 'archived';
  is_featured: boolean;
  is_bestseller: boolean;
  is_trending: boolean;
  is_new: boolean;
  is_returnable: boolean;
  book: {
    isbn13: string | null;
    isbn10: string | null;
    edition: string | null;
    language: string | null;
    pages: number | null;
    binding: string | null;
    publication_year: number | null;
  } | null;
  author_ids: number[];
  term_ids: number[];
  bundle_items: { product_id: number; qty: number; name?: string }[];
  seo_title: string | null;
  seo_description: string | null;
}
export interface AdminProduct extends AdminProductInput {
  id: number;
  url: string;
  sold_count: number;
  view_count: number;
  rating_avg: number;
  rating_count: number;
  digital_files: DigitalFile[];
  created_at: string;
  updated_at: string;
}
export interface DigitalFile {
  id: number;
  product_id: number;
  product_name: string;
  title: string;
  original_name: string;
  mime: string;
  size_bytes: number;
  is_sample: boolean;
  is_active: boolean;
  download_count: number;
  created_at: string;
}
export interface AdminCategory extends Omit<CategoryNode, 'children'> {
  description: string | null;
  sort_order: number;
  is_active: boolean;
  show_in_menu: boolean;
  seo_title: string | null;
  seo_description: string | null;
  seo_content: string | null;
  children: AdminCategory[];
}
export interface AdminBrand {
  id: number;
  kind: 'brand' | 'publisher';
  name: string;
  slug: string;
  logo: string | null;
  description: string | null;
  website: string | null;
  is_featured: boolean;
  is_active: boolean;
  sort_order: number;
  product_count: number;
}
export interface AdminAuthor {
  id: number;
  name: string;
  slug: string;
  bio: string | null;
  photo: string | null;
  is_active: boolean;
  product_count: number;
}
export interface AdminTerm extends Omit<Term, 'type'> {
  type: TermType;
  description: string | null;
  is_active: boolean;
  sort_order: number;
  seo_title: string | null;
  seo_description: string | null;
}
export interface AdminCollection extends Collection {
  mode: 'rule' | 'manual';
  rules: Record<string, string | number | boolean> | null;
  sort_order: number;
  is_active: boolean;
  show_in_menu: boolean;
  /** Only on GET one. */
  products?: { id: number; name: string; image: string | null }[];
}
export interface IsbnRow {
  product_id: number;
  name: string;
  slug: string;
  isbn13: string | null;
  isbn10: string | null;
  /** false when the check digit is wrong */
  is_valid: boolean;
  publisher: string | null;
  authors: string[];
  edition: string | null;
  publication_year: number | null;
}

// ── Inventory, vendors, purchasing ──────────────────────────
export interface InventoryRow {
  product_id: number;
  sku: string;
  name: string;
  image: string | null;
  category: string;
  stock_qty: number;
  low_stock_threshold: number;
  state: 'in' | 'low' | 'out';
  cost_price: number | null;
  stock_value: number;
  sold_30d: number;
}
export interface StockMovement {
  id: number;
  product: { id: number; name: string; sku: string };
  type: 'opening' | 'purchase' | 'sale' | 'cancel' | 'return' | 'adjustment' | 'damage';
  qty: number;
  balance_after: number;
  ref: string | null;
  note: string | null;
  by: string | null;
  created_at: string;
}
export interface Vendor {
  id: number;
  company: string;
  contact_name: string;
  email: string;
  phone: string;
  gstin: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  supplies: string | null;
  message: string | null;
  status: 'applied' | 'approved' | 'rejected' | 'inactive';
  admin_note: string | null;
  product_count: number;
  purchased_total: number;
  paid_total: number;
  balance_due: number;
  created_at: string;
}
export interface Purchase {
  id: number;
  purchase_number: string;
  vendor: { id: number; company: string };
  bill_number: string | null;
  purchase_date: string;
  status: 'draft' | 'received' | 'cancelled';
  total: number;
  item_count: number;
  note: string | null;
  received_at: string | null;
  created_at: string;
  /** Only on GET one. */
  items?: { product_id: number; name: string; sku: string; qty: number; unit_cost: number }[];
}
export interface VendorPayout {
  id: number;
  vendor: { id: number; company: string };
  purchase_number: string | null;
  amount: number;
  paid_on: string;
  method: string;
  reference: string | null;
  note: string | null;
  created_at: string;
}
export interface Expense {
  id: number;
  expense_date: string;
  category: string;
  amount: number;
  note: string | null;
  created_at: string;
}

// ── Customers, reviews, enquiries ───────────────────────────
export interface CustomerRow {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  avatar: string | null;
  status: 'active' | 'blocked';
  order_count: number;
  total_spent: number;
  last_order_at: string | null;
  created_at: string;
}
export interface CustomerDetail extends CustomerRow {
  email_verified: boolean;
  marketing_opt_in: boolean;
  admin_note: string | null;
  addresses: import('./api').Address[];
  orders: AdminOrderRow[];
  wishlist_count: number;
  review_count: number;
}
export interface AdminReview {
  id: number;
  product: { id: number; name: string; slug: string; image: string | null };
  author_name: string;
  rating: number;
  title: string | null;
  body: string | null;
  status: 'pending' | 'approved' | 'rejected';
  is_verified: boolean;
  is_featured: boolean;
  is_demo: boolean;
  admin_reply: string | null;
  created_at: string;
}
export interface AdminQuote {
  id: number;
  quote_number: string;
  kind: QuoteKind;
  institution_name: string;
  institution_type: string;
  contact_name: string;
  designation: string | null;
  email: string;
  phone: string;
  city: string;
  state: string;
  pincode: string | null;
  gstin: string | null;
  requirement: string;
  estimated_qty: number | null;
  budget: number | null;
  needed_by: string | null;
  status: QuoteStatus;
  quoted_amount: number | null;
  quote_message: string | null;
  quote_valid_until: string | null;
  admin_note: string | null;
  created_at: string;
  items: { id: number; product_id: number | null; description: string; qty: number; quoted_price: number | null }[];
}
export interface ContactMessage {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  subject: string;
  message: string;
  order_number: string | null;
  status: 'new' | 'replied' | 'closed';
  admin_note: string | null;
  created_at: string;
}
export interface Subscriber {
  id: number;
  email: string;
  /** From a popup that asks for it. Typed by the visitor and checked by nobody. */
  name: string | null;
  status: 'subscribed' | 'unsubscribed';
  source: string | null;
  created_at: string;
}

// ── Offers ──────────────────────────────────────────────────
export interface AdminCoupon extends PublicCoupon {
  id: number;
  category_id: number | null;
  category_name: string | null;
  first_order_only: boolean;
  usage_limit: number | null;
  per_user_limit: number | null;
  used_count: number;
  discount_given: number;
  starts_at: string | null;
  is_public: boolean;
  is_active: boolean;
  /** Made by an e-mail flow for one person. Listed only with ?kind=personal or in a search. */
  is_personal: boolean;
}
export interface AdminDeal {
  id: number;
  product: { id: number; name: string; image: string | null; mrp: number; price: number };
  title: string | null;
  deal_price: number;
  starts_at: string;
  ends_at: string;
  is_deal_of_day: boolean;
  renews_daily: boolean;
  is_active: boolean;
}

// ── Shipping ────────────────────────────────────────────────
export interface AdminShippingMethod {
  id: number;
  code: string;
  name: string;
  description: string | null;
  base_charge: number;
  base_weight_grams: number;
  per_500g_charge: number;
  free_above: number | null;
  eta_min_days: number;
  eta_max_days: number;
  sort_order: number;
  is_active: boolean;
}
export interface PincodeRule {
  id: number;
  prefix: string;
  label: string | null;
  is_serviceable: boolean;
  cod_available: boolean;
  extra_charge: number;
  extra_days: number;
}
export interface AdminShipmentRow {
  id: number;
  order_id: number;
  order_number: string;
  customer_name: string;
  city: string | null;
  courier: string;
  tracking_number: string;
  tracking_url: string | null;
  status: string;
  eta: string | null;
  shipped_at: string | null;
  delivered_at: string | null;
}

// ── Shipping partners ───────────────────────────────────────
export type CourierPartnerName = 'shiprocket' | 'shipway' | 'shadowfax';
export type CourierStatus =
  | 'booking' | 'unclear' | 'refused' | 'booked' | 'picked_up' | 'in_transit' | 'out_for_delivery'
  | 'failed' | 'coming_back' | 'cancelling' | 'delivered' | 'returned' | 'cancelled' | 'lost';
export interface CourierPickup {
  id: string;
  name: string;
  address: string;
  pincode: string;
  is_default: boolean;
}
/** One company on the page "Shipping partners". Fields a company does not use are ''. */
export interface CourierPartner {
  name: CourierPartnerName;
  label: string;
  connection: Connection & { has_secret: boolean; secret_ending: string | null };
  settings: {
    /** Shiprocket and Shipway: the e-mail address that belongs to the password or licence key. */
    email: string;
    /** Shiprocket: nickname of the pickup address. Shipway: id of the warehouse. */
    pickup_id: string;
    pickup_name: string;
    pickup_pincode: string;
    /** Shadowfax only. */
    mode: 'test' | 'live';
  };
  /** Has keys, a pickup address and is switched on: parcels can be booked. */
  is_ready: boolean;
  /** What is still missing, in one sentence. */
  missing: string | null;
  webhook: {
    url: string;
    is_reachable: boolean;
    /** Only for super admins; null before the first save. */
    token: string | null;
    last_at: string | null;
    refused_at: string | null;
  };
  /** Parcels that are booked and not finished. The keys cannot be removed before. */
  open_bookings: number;
}
/** GET /admin/shipping/partners. The parcel defaults are saved with PUT /admin/settings { parcel }. */
export interface CourierPartners {
  partners: CourierPartner[];
  parcel: ParcelDefaults;
  dispatch: DispatchAddress;
  /** Is the dispatch address complete enough for a courier? */
  dispatch_missing: string | null;
}
export interface ParcelDefaults {
  length_cm: number;
  breadth_cm: number;
  height_cm: number;
  /** Weight of box and filling, added to the weight of the products. */
  packaging_grams: number;
  /** Weight of a product without one. */
  item_grams: number;
  /** When the order becomes "Shipped" and the customer gets the tracking number. */
  ship_when: 'picked_up' | 'booked';
}
/** POST /admin/shipping/partners/{name}/check */
export interface CourierCheck extends CheckResult {
  pickups: CourierPickup[];
}
export interface CourierRate {
  courier_id: string | null;
  courier_name: string;
  /** Rupees; null = the partner names no price. */
  price: number | null;
  days: number | null;
  note: string | null;
}
export interface CourierEvent {
  text: string;
  location: string | null;
  at: string;
}
/** Also the row of GET /admin/courier-bookings. */
export interface CourierBooking {
  id: number;
  order_id: number;
  order_number: string;
  customer_name: string;
  city: string | null;
  partner: CourierPartnerName;
  partner_label: string;
  courier_name: string | null;
  status: CourierStatus;
  /** The partner's own words. */
  last_text: string | null;
  /** What staff should know or do. */
  problem: string | null;
  awb: string | null;
  tracking_url: string | null;
  has_label: boolean;
  /** Page of the partner with the label, when the server could not fetch it. */
  label_url: string | null;
  weight_grams: number;
  cod_amount: number;
  charge: number | null;
  is_test: boolean;
  pickup_at: string | null;
  eta: string | null;
  booked_at: string | null;
  checked_at: string | null;
  created_at: string;
  can_cancel: boolean;
  can_request_pickup: boolean;
  /** Booked, but the order does not count as shipped yet. */
  can_mark_shipped: boolean;
  can_refresh: boolean;
}
/** GET /admin/orders/{id}/courier */
export interface CourierDesk {
  can_book: boolean;
  /** Why not, in one sentence; null when it can be booked. */
  reason: string | null;
  partners: { name: CourierPartnerName; label: string; is_ready: boolean; missing: string | null; is_test: boolean }[];
  /** Suggested values for the form. */
  parcel: { weight_grams: number; length_cm: number; breadth_cm: number; height_cm: number; cod_amount: number; value: number; items_without_weight: number };
  /** Newest first. */
  bookings: (CourierBooking & { events: CourierEvent[] })[];
}

// ── Reports (all take ?from=&to=; add &format=csv for a file) ──
export interface SalesReport {
  summary: {
    orders: number;
    units: number;
    gross_sales: number;
    discounts: number;
    shipping: number;
    refunds: number;
    net_sales: number;
    tax: number;
    average_order: number;
  };
  by_day: { date: string; orders: number; units: number; revenue: number }[];
  by_category: { name: string; units: number; revenue: number }[];
  /** The 100 with the highest revenue, of product_count. */
  by_product: { id: number; name: string; sku: string; units: number; revenue: number; profit: number | null }[];
  product_count: number;
  by_payment: { method: string; orders: number; revenue: number }[];
  by_state: { state: string; orders: number; revenue: number }[];
  /** Part of the refunds that was paid after the period: refunds count in the month of the order. */
  refunded_later: number;
}
export interface TaxReport {
  rows: { gst_rate: number; hsn_code: string | null; taxable: number; cgst: number; sgst: number; igst: number; total: number }[];
  total_taxable: number;
  total_tax: number;
  refunded_later: number;
}
/** Simple accrual P&L. */
export interface AccountingReport {
  net_sales_ex_tax: number;
  shipping_income: number;
  cost_of_goods: number;
  gross_profit: number;
  expenses: { category: string; amount: number }[];
  expenses_total: number;
  net_profit: number;
  purchases_total: number;
  vendor_paid: number;
  vendor_due: number;
  /** Units sold with no cost price on record; the profit figure ignores their cost. */
  units_without_cost: number;
  refunded_later: number;
}
export interface SearchReport {
  top_terms: { term: string; hits: number; results: number }[];
  no_result_terms: { term: string; hits: number }[];
}

// ── CMS, SEO, settings, staff ───────────────────────────────
export interface AdminPage {
  id: number;
  slug: string;
  title: string;
  body: string;
  seo_title: string | null;
  seo_description: string | null;
  is_active: boolean;
  updated_at: string;
}
export interface AdminBlogPost extends Omit<BlogPost, 'related' | 'read_minutes' | 'published_at'> {
  id: number;
  status: 'draft' | 'published';
  published_at: string | null;
}
export interface AdminFaq {
  id: number;
  topic: string;
  question: string;
  answer: string;
  sort_order: number;
  is_active: boolean;
}
export interface MediaItem {
  id: number;
  path: string;
  original_name: string | null;
  alt: string | null;
  width: number | null;
  height: number | null;
  size_bytes: number;
  created_at: string;
}
/** GET/PUT /admin/settings: every public setting plus the private ones below. Keys and passwords have their own pages. */
export interface AdminSettings extends Omit<SiteSettings, 'online_payment_enabled' | 'payment_methods' | 'payment_simulator' | 'whatsapp_updates' | 'gst_registered' | 'counting'> {
  cod_fee: number;
  cod_max_order: number;
  cod_min_order: number;
  unpaid_order_minutes: number;
  max_downloads: number;
  order_alert_email: string;
  seller: { name: string; address: string; gstin: string; state: string };
  /** Where parcels leave and come back to. An empty line1 = the address of the store. */
  dispatch: DispatchAddress;
  /** Usual box and what a courier booking starts with. */
  parcel: ParcelDefaults;
  /** Notice while the shop is closed, see FeatureCenter. */
  maintenance: { title: string; text: string; until: string | null };
  /** Read-only status of what is configured on the server. */
  integrations: {
    /** configured = in use; is_saved = there are keys, switched on or not; is_refused = in use, but the last check failed. */
    cashfree: { configured: boolean; mode: 'sandbox' | 'production'; is_saved: boolean; is_simulated: boolean; is_refused: boolean };
    mail: { driver: 'log' | 'smtp' | 'mail'; from: string; is_refused: boolean };
    whatsapp: { configured: boolean; is_saved: boolean; is_refused: boolean };
    /** The shipping partners; is_ready as in CourierPartner. */
    couriers: Record<CourierPartnerName, { is_ready: boolean; is_saved: boolean; is_active: boolean; is_refused: boolean; is_test: boolean; missing: string | null }>;
    search: { driver: 'mysql' | 'meilisearch'; healthy: boolean; documents: number | null };
    /** Only on once there is a key and the shop is online. */
    indexnow: { configured: boolean };
    /** Product list for Google Merchant Center; is_on = its switch under Website Features Control. */
    feed: { is_on: boolean; url: string; is_public: boolean };
    /** The switch of all visitor statistics. Without it no id below `analytics` is used. */
    analytics: { is_on: boolean };
  };
}

// ── Integrations: e-mail server, Cashfree, WhatsApp ─────────

/** What the panel may know about stored keys. `*_ending` (last four characters) is for super admins only. */
export interface Connection {
  /** What is in force now: an entry of this panel, backend/.env, or nothing. */
  source: 'panel' | 'env' | 'none';
  is_saved: boolean;
  is_active: boolean;
  check: { at: string; ok: boolean; message: string } | null;
}
/** Answer of every "check" and "test" button. */
export interface CheckResult {
  ok: boolean;
  message: string;
}
export type MailProvider = 'gmail' | 'zoho' | 'hostinger' | 'outlook' | 'ses' | 'brevo' | 'custom';
/** GET/PUT /admin/settings/email */
export interface EmailServer {
  connection: Connection & { has_pass: boolean; pass_ending: string | null };
  settings: {
    provider: MailProvider;
    host: string;
    port: number;
    encryption: 'tls' | 'ssl' | 'none';
    user: string;
    from: string;
    from_name: string;
    reply_to: string;
  };
  in_force: { driver: 'log' | 'smtp' | 'mail'; host: string; from: string; from_name: string; reply_to: string };
  queue: { waiting: number; sent_today: number; failed: number; waiting_since: string | null; is_stuck: boolean };
}
/** GET /admin/settings/email/dns */
export interface MailDnsReport {
  domain: string;
  records: {
    key: 'spf' | 'dkim' | 'dmarc';
    label: string;
    state: 'ok' | 'warning' | 'missing';
    found: string | null;
    advice: string;
    record: { type: string; name: string; value: string } | null;
  }[];
}
/** GET /admin/settings/email/queue */
export interface QueuedMail {
  id: number;
  to: string;
  subject: string;
  status: 'queued' | 'sent' | 'failed';
  attempts: number;
  error: string | null;
  created_at: string;
  sent_at: string | null;
}
export type PaymentMethod = 'upi' | 'cards' | 'netbanking' | 'wallets' | 'paylater' | 'emi';
/** GET/PUT /admin/settings/payments */
export interface PaymentSettings {
  connection: Connection & { has_secret_key: boolean; secret_key_ending: string | null };
  settings: { app_id: string; mode: 'sandbox' | 'production'; methods: PaymentMethod[] };
  cod: Pick<AdminSettings, 'cod_enabled' | 'cod_fee' | 'cod_min_order' | 'cod_max_order'>;
  is_simulated: boolean;
  webhook: {
    url: string;
    is_reachable: boolean;
    last: { at: string; type: string | null; ok: boolean; message: string } | null;
    refused_at: string | null;
  };
  stats: { days: number; orders: number; paid: number; success_rate: number | null; failures: { reason: string; count: number }[] };
}
/** GET /admin/whatsapp */
export interface WhatsAppOverview {
  connection: Connection & { has_api_key: boolean; api_key_ending: string | null; has_webhook_secret: boolean; webhook_secret_ending: string | null };
  settings: { phone_number_id: string; staff_phones: string[] };
  webhook: { url: string; is_reachable: boolean; last: { at: string; type: string } | null; refused_at: string | null };
  messages: { waiting: number; sent_today: number; sent: number; failed: number; skipped: number };
  consents: { orders: number; marketing: number; opt_outs: number };
  active_rules: number;
}
/** Snapkio publishes only name and language; the rest is there when Snapkio sends it. */
export interface WhatsAppTemplate {
  name: string;
  language: string;
  status: string | null;
  category: string | null;
  body: string | null;
}
export interface WhatsAppParam {
  type: 'value' | 'text';
  value: string;
}
/** GET /admin/whatsapp/rules, PUT /admin/whatsapp/rules/{event} */
export interface WhatsAppRule {
  event: string;
  label: string;
  help: string;
  purpose: 'order' | 'marketing' | 'staff';
  values: { key: string; label: string; sample: string }[];
  is_active: boolean;
  template: string;
  language: string;
  params: WhatsAppParam[];
  delay_hours: number | null;
  suggestion: { name: string; category: string; language: string; text: string; params: string[] };
}
/** GET /admin/whatsapp/log */
export interface WhatsAppMessage {
  id: number;
  label: string;
  purpose: 'order' | 'marketing' | 'staff' | 'test';
  phone: string;
  customer: { id: number; name: string } | null;
  order: { id: number; order_number: string } | null;
  template: string;
  language: string;
  body: string[];
  status: 'queued' | 'sent' | 'failed' | 'skipped';
  reason: string | null;
  attempts: number;
  can_retry: boolean;
  next_at: string | null;
  sent_at: string | null;
  created_at: string;
}
/** GET /admin/whatsapp/consents */
export interface WhatsAppConsentEntry {
  id: number;
  phone: string;
  customer: { id: number; name: string } | null;
  kind: 'orders' | 'marketing';
  is_granted: boolean;
  source: string;
  created_at: string;
}
/** GET /admin/whatsapp/opt-outs */
export interface WhatsAppOptOut {
  phone: string;
  note: string | null;
  added_by: string | null;
  created_at: string;
}

// ── Staff, audit, notifications ─────────────────────────────

export interface StaffMember {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  role: AdminRole;
  status: 'active' | 'blocked';
  last_login_at: string | null;
  created_at: string;
}
export interface AuditEntry {
  id: number;
  user: string | null;
  action: string;
  entity: string | null;
  entity_id: string | null;
  summary: string | null;
  ip: string | null;
  created_at: string;
}
export interface AdminNotification {
  id: number;
  type: string;
  title: string;
  body: string | null;
  link: string | null;
  read: boolean;
  created_at: string;
}
/** GET /admin/search?q= : topbar search */
export interface AdminSearchResult {
  orders: { id: number; order_number: string; customer: string; grand_total: number; status: OrderStatus }[];
  products: { id: number; name: string; sku: string; isbn13: string | null; image: string | null }[];
  customers: { id: number; name: string; email: string; phone: string | null }[];
}
