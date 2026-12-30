/**
 * Types of the shop's own visitor statistics: POST /visits for the storefront, /admin/analytics/* for the panel.
 * Kept in step by backend/tests/analytics_contract_test.php.
 *
 * No cookie, no name, no account and no internet address is stored. A visit is a random number the browser made up; the
 * number of the visitor is a new one every day unless the owner switched on "Recognise returning visitors" and the visitor
 * agreed to statistics.
 */

// ── Storefront ──────────────────────────────────────────────

export type PageKind = 'home' | 'product' | 'category' | 'listing' | 'search' | 'cart' | 'checkout' | 'account' | 'content' | 'other';
export type WebVital = 'lcp' | 'inp' | 'cls' | 'fcp' | 'ttfb';

/** Goals the shop counts by itself. Names are those of lib/analytics.ts where both exist. */
export type GoalName =
  | 'view_item' | 'add_to_cart' | 'remove_from_cart' | 'begin_checkout' | 'add_payment_info' | 'purchase'
  | 'search' | 'sign_up' | 'login' | 'generate_lead' | 'newsletter' | 'whatsapp_click' | 'phone_click' | 'email_click' | 'download' | 'outbound';

/**
 * POST /visits, sent with `keepalive` when a page opens, after 10, 30, 60, 120, 240 … seconds in view, and when it is left.
 * Everything besides the ids may be sent again: the server keeps the highest value. Answers 204, whatever was in it.
 */
export interface VisitBatch {
  /** Random, 22 letters and digits. New after 30 minutes without a sign of life, on a new day and with a new campaign. */
  visit: string;
  visitor: string;
  is_returning: boolean;
  /** Only with the first page of a visit. */
  arrival?: {
    /** Address of the page before, without its query; never one of this shop. */
    referrer: string;
    /** utm_source, utm_medium, utm_campaign, utm_term, utm_content, and gclid, gbraid, wbraid, fbclid, msclkid as "1". */
    tags: Record<string, string>;
    /** Width of the screen in CSS pixels. */
    screen: number;
    /** "hi-IN" */
    language: string;
    /** "Asia/Kolkata": the country, when no location file is installed. */
    timezone: string;
  };
  view: {
    /** Random, 22 letters and digits, one per opened page. */
    id: string;
    /** Path without query. */
    path: string;
    title: string;
    kind: PageKind;
    /** The page said "not found". */
    is_missing: boolean;
  };
  /** Seconds this page was in view and in use so far. */
  seconds: number;
  /** Deepest point seen so far, 0 to 100. */
  scroll: number;
  /** Milliseconds; cls times 1000. Only what the browser could measure. */
  vitals?: Partial<Record<WebVital, number>>;
  events?: VisitEvent[];
  clicks?: VisitClick[];
}
export interface VisitEvent {
  /** Random, so that an event that is sent twice counts once. */
  id: string;
  name: GoalName;
  /** Search words, name of the file, host of the other website, kind of the enquiry … never what somebody typed into a form. */
  label?: string;
  product_id?: number;
  /** Only with `purchase`: the server looks up the amount itself and counts an order once. */
  order_number?: string;
}
/**
 * Only what is new since the last message: clicks have no id and are added up.
 * `target`: words on the button or link, else its label, else its kind ("picture"). Never a value of a field.
 */
export interface VisitClick {
  target: string;
  /** rage = three or more fast clicks on one spot; dead = nothing there reacts. */
  kind: 'click' | 'rage' | 'dead';
  count: number;
}

// ── Panel: what all reports share ───────────────────────────

/** Where visits come from. */
export type Channel = 'direct' | 'search' | 'ads' | 'social' | 'messaging' | 'ai' | 'email' | 'referral' | 'campaign';
export type DeviceKind = 'phone' | 'tablet' | 'computer';

/**
 * Every report below takes ?from=&to= (Indian days, 30 by default, 400 at most) and the filters
 * channel, source, campaign, device, browser, os, country, region, city, landing, path (a page), visitor (new | returning).
 * The page is filtered with `path`, because `page` is the number of the page in lists. "-" means visits of which the value is
 * not known; a region is written "Bihar, IN" and a city "Patna, Bihar, IN", as in the `key` of a row.
 * Numbers of the period of the same length before stand beside them; they are 0 when counting began too late to compare, or when
 * they come from single visits and some of that time are deleted already.
 */
export interface AnalyticsRange {
  from: string;
  to: string;
}
/** Rates are percentages, revenue is in rupees. */
export interface TrafficNumbers {
  visitors: number;
  sessions: number;
  views: number;
  /** null when there was no visit. */
  views_per_session: number | null;
  /** Visits with one page and no goal reached. */
  bounce_rate: number | null;
  /** Average seconds of a visit; in rows of pages, kinds of pages and products those of one look at the page. */
  seconds: number | null;
  /** null also while returning visitors are not recognised. */
  returning_rate: number | null;
  orders: number;
  revenue: number;
  /** Visits with an order. */
  conversion_rate: number | null;
}
export interface TrafficPoint {
  /** First day of the bucket; for a single day the hour as "2026-12-28T14". */
  date: string;
  /** Below the axis. */
  label: string;
  /** In the tooltip. */
  title: string;
  visitors: number;
  sessions: number;
  views: number;
  orders: number;
  revenue: number;
  before: { visitors: number; sessions: number; views: number; orders: number; revenue: number } | null;
}

/** What a report can be split by. */
export type Dimension =
  | 'channel' | 'source' | 'referrer' | 'campaign' | 'medium' | 'term' | 'content'
  | 'page' | 'landing' | 'exit' | 'kind' | 'product'
  | 'country' | 'region' | 'city' | 'language'
  | 'device' | 'browser' | 'os' | 'screen'
  | 'visitor' | 'day' | 'weekday' | 'hour';
export interface TrafficRow extends TrafficNumbers {
  /** Value for the filter of the same name; '' = not known. */
  key: string;
  /** Ready to show: "Google", "India", "Phone", "/product/…". */
  label: string;
  /** Second line: title of a page, address of a website, country of a city. */
  note: string | null;
  /** Part of all sessions of the report, percent. */
  share: number;
  /** Change of the sessions against the period before, percent; null = none then. */
  change: number | null;
  /** Second level of a custom report. */
  parts?: TrafficRow[];
}

// ── Panel: pages ────────────────────────────────────────────
// Reports of more than 31 days, or of very many visits, are made anew every five minutes at most.

/** State of the counting, in the meta of every report. */
export interface AnalyticsState {
  is_on: boolean;
  /** First visit ever counted; null = none yet. */
  since: string | null;
  /** False on a computer of the owner: the team's own visits are counted there, so that there is something to see. */
  is_public: boolean;
  skips_staff: boolean;
  /** Where countries come from: a file with cities, or only the time zone of the browser. */
  has_location_file: boolean;
  /** What the licence of that file asks us to show wherever places are shown. */
  credit: Credit | null;
  /** Single visits are kept from this day on. Older days have totals, but cannot be split or filtered. null = all are kept. */
  details_since: string | null;
}
export interface Credit {
  text: string;
  url: string;
}

/** GET /admin/analytics/overview */
export interface AnalyticsOverview {
  range: AnalyticsRange;
  previous: AnalyticsRange;
  totals: TrafficNumbers;
  before: TrafficNumbers;
  series: TrafficPoint[];
  /** People on the website in the last five minutes. */
  live: number;
  channels: TrafficRow[];
  sources: TrafficRow[];
  pages: TrafficRow[];
  countries: TrafficRow[];
  regions: TrafficRow[];
  devices: TrafficRow[];
  browsers: TrafficRow[];
  /** Sessions by weekday (Monday first) and hour. */
  hours: number[][];
  /** Short, true sentences about what changed, most important first; at most four. */
  insights: { tone: 'good' | 'bad' | 'info'; title: string; text: string; href: string | null }[];
}

/** GET /admin/analytics/live, asked again every ten seconds. */
export interface LiveTraffic {
  at: string;
  /** People in the last five minutes. */
  active: number;
  /** Pages opened per minute, oldest first, 30 values. */
  minutes: number[];
  /** Today so far, and yesterday until the same time. */
  today: { visitors: number; views: number; orders: number; revenue: number };
  yesterday: { visitors: number; views: number; orders: number; revenue: number };
  pages: { path: string; title: string; people: number }[];
  sources: { label: string; channel: Channel; people: number }[];
  places: { label: string; country: string; people: number }[];
  devices: Record<DeviceKind, number>;
  /** Visits that are going on, newest sign of life first, at most 30. */
  visits: LiveVisit[];
  /** The last 30 things that happened. */
  events: { id: number; at: string; name: GoalName | 'view'; label: string | null; path: string; place: string }[];
}
export interface LiveVisit {
  id: number;
  started_at: string;
  last_at: string;
  path: string;
  title: string;
  place: string;
  country: string;
  device: DeviceKind;
  browser: string;
  source: string;
  channel: Channel;
  views: number;
  seconds: number;
  /** Farthest step so far. */
  step: FunnelStep['key'];
}

/**
 * GET /admin/analytics/table?by=&q=&sort=&page=&per_page=: TrafficRow[] with TableMeta. `format=csv` downloads all rows.
 * `sort` is a ReportMetric, highest first; with "_asc" lowest first; "label" by name, days and hours in their order.
 */
export interface TableMeta {
  totals: TrafficNumbers;
  state: AnalyticsState;
}

/** GET /admin/analytics/page?path= */
export interface PageTraffic {
  path: string;
  title: string;
  kind: PageKind;
  totals: PageNumbers;
  before: PageNumbers;
  series: TrafficPoint[];
  sources: TrafficRow[];
  /** Pages opened right before and after; path '' = came from outside, or left the shop. */
  came_from: { path: string; title: string; count: number; share: number }[];
  went_to: { path: string; title: string; count: number; share: number }[];
  /** Percent of the visitors who saw the page down to 10, 20 … 100 %. */
  scroll: number[];
  clicks: ClickRow[];
  /** Clicks can only be filtered by device: with any other filter these are the clicks of all visitors. */
  clicks_of_everyone: boolean;
  vitals: VitalNumbers[];
}
export interface PageNumbers {
  views: number;
  visitors: number;
  /** Visits that began and ended here. */
  entries: number;
  exits: number;
  /** Exits per view, percent. */
  exit_rate: number | null;
  bounce_rate: number | null;
  seconds: number | null;
  scroll: number | null;
}

/** GET /admin/analytics/behaviour */
export interface AnalyticsBehaviour {
  totals: { rage: number; dead: number; clicks: number; scroll: number | null; seconds: number | null; searches: number };
  before: AnalyticsBehaviour['totals'];
  /** How far people scroll, by kind of page. */
  scroll: { kind: PageKind; label: string; views: number; reached: [number, number, number, number]; average: number }[];
  /** Pages with rage or dead clicks, worst first. */
  trouble: ClickRow[];
  /** What is clicked most. */
  clicks: ClickRow[];
  /** Clicks can only be filtered by device and page: with any other filter these are the clicks of all visitors. */
  clicks_of_everyone: boolean;
  /** Most frequent ways from one kind of page to the next; '' = left the shop. */
  paths: { from: PageKind; to: PageKind | ''; count: number; share: number }[];
  /** How long visits are: 0–10 s, 11–30 s, 31–60 s, 1–3 min, 3–10 min, more. */
  durations: { label: string; sessions: number; share: number }[];
  /** How many pages they have: 1, 2, 3, 4–6, 7 and more. */
  depths: { label: string; sessions: number; share: number }[];
}
export interface ClickRow {
  path: string;
  title: string;
  target: string;
  clicks: number;
  rage: number;
  dead: number;
}

/** GET /admin/analytics/conversions */
export interface AnalyticsConversions {
  totals: { orders: number; revenue: number; conversion_rate: number | null; average_order: number | null; cart_rate: number | null; abandoned_rate: number | null };
  before: AnalyticsConversions['totals'];
  funnel: FunnelStep[];
  goals: { name: GoalName; label: string; sessions: number; count: number; rate: number; change: number | null }[];
  series: TrafficPoint[];
  channels: TrafficRow[];
  devices: TrafficRow[];
  landings: TrafficRow[];
  /** Products that are looked at often and bought seldom. */
  missed: { product_id: number; name: string; image: string | null; views: number; carts: number; orders: number; rate: number }[];
}
export interface FunnelStep {
  key: 'visit' | 'product' | 'cart' | 'checkout' | 'purchase';
  label: string;
  sessions: number;
  /** Percent of all visits, and of the step before. */
  share: number;
  from_previous: number | null;
}

/** GET /admin/analytics/vitals: speed as real visitors felt it (p75). Also open to people with the resource seo. */
export interface VitalsReport {
  range: AnalyticsRange;
  samples: number;
  metrics: VitalNumbers[];
  devices: { device: DeviceKind; samples: number; metrics: VitalNumbers[] }[];
  kinds: { kind: PageKind; label: string; samples: number; lcp: number | null; inp: number | null; cls: number | null }[];
  /** Slowest pages with at least five visits. */
  pages: { path: string; title: string; samples: number; lcp: number | null; inp: number | null; cls: number | null }[];
  series: { date: string; label: string; title: string; lcp: number | null; inp: number | null; cls: number | null }[];
}
export interface VitalNumbers {
  name: WebVital;
  /** 75th percentile: milliseconds, cls as it is (0.08). null = not measured yet. */
  p75: number | null;
  rating: 'good' | 'middling' | 'poor' | null;
  /** Percent of the visits. */
  good: number;
  middling: number;
  poor: number;
  samples: number;
}

// ── Panel: custom reports and settings ──────────────────────

export type ReportMetric = keyof TrafficNumbers;
export type TrafficFilter = 'channel' | 'source' | 'campaign' | 'device' | 'browser' | 'os' | 'country' | 'region' | 'city' | 'landing' | 'path' | 'visitor';
export interface ReportConfig {
  by: Dimension;
  then: Dimension | null;
  metrics: ReportMetric[];
  filters: Partial<Record<TrafficFilter, string>>;
  sort: ReportMetric;
  /** Preset of lib/admin/dates, or fixed days. */
  period: string | AnalyticsRange;
  chart: 'none' | 'bars' | 'share' | 'line';
}
/** GET/POST /admin/analytics/reports, PUT/DELETE …/{id}. Shared by the whole team. */
export interface SavedReport {
  id: number;
  name: string;
  config: ReportConfig;
  created_by: string | null;
  updated_at: string;
}
/** GET /admin/analytics/report?by=&then=&sort=&limit= (50, at most 500); a row has at most 20 `parts`, and every one of days, weekdays and hours. `format=csv&metrics=` downloads it. */
export interface CustomReport {
  range: AnalyticsRange;
  totals: TrafficNumbers;
  before: TrafficNumbers;
  rows: TrafficRow[];
  /** More rows exist than were sent. */
  is_cut: boolean;
}

/**
 * GET/PUT /admin/analytics/settings. For a Super Admin also POST and DELETE …/location, POST …/location/fetch and DELETE …/visits
 * (all statistics); all of them answer the same.
 */
export interface AnalyticsSettings {
  is_on: boolean;
  /** Same number for a visitor for up to 13 months. Asks visitors for permission. */
  recognise_returning: boolean;
  /** Leaves out everybody who is signed in to the panel in the same browser. */
  skip_staff: boolean;
  /** Addresses or networks that are not counted, e.g. of the office: "203.0.113.7", "203.0.113.0/24". */
  skip_addresses: string[];
  /** Months single visits are kept; daily totals stay. */
  keep_months: number;
  location: LocationFile | null;
  /** Rows in the database, for the owner to see what is kept. */
  stored: { visits: number; views: number; since: string | null };
}
export interface LocationFile {
  /** "DB-IP City Lite" */
  name: string;
  built_at: string;
  size: number;
  has_cities: boolean;
  credit: Credit | null;
}
/** Part of /site for the storefront; null = not counted. */
export interface VisitCounting {
  recognise_returning: boolean;
  /** Browsers in which somebody is signed in to the panel are left out. Always false while the shop is not public. */
  skips_staff: boolean;
}
