/** Types of the SEO suite: /seo/* for the storefront, /admin/seo/* for the panel. Kept in step by backend/tests/seo_contract_test.php. */
import type { CheckResult, Connection } from './admin';
import type { WebVital } from './analytics';

// ── Storefront ──────────────────────────────────────────────

/** GET /seo/meta?path= — ready to print, store name included. null = the page uses its own text. */
export interface SeoMeta {
  title: string | null;
  description: string | null;
  /** Share image: media path or site path. */
  image: string | null;
  noindex: boolean;
}
export type JsonLdNode = Record<string, unknown>;
/** GET /seo/structured */
export interface SeoStructuredData {
  organization: JsonLdNode;
  website: JsonLdNode;
  /** Delivery and returns of the shop, for the homepage. */
  policies: JsonLdNode | null;
  local_business: JsonLdNode | null;
  /** Brand of products without one; '' = none. */
  default_brand: string;
}

// ── Overview and product data ───────────────────────────────

export type Severity = 'high' | 'medium' | 'low';
export interface SeoProblem {
  code: string;
  severity: Severity;
  title: string;
  why: string;
  fix: string;
}
export interface SeoProblemCount extends SeoProblem {
  count: number;
  /** Compared with the check before. */
  new: number;
  fixed: number;
}
/** GET /admin/seo/overview?days=7|28|90: everything on one page, from stored data. `days` counts for `organic` and `google`. */
export interface SeoOverview {
  /** False on a developer's computer, where no search engine can visit the shop. */
  is_public: boolean;
  shop_url: string;
  audit: SeoAuditSummary | null;
  running: SeoAuditSummary | null;
  trend: { id: number; at: string; score: number | null }[];
  problems: SeoProblemCount[];
  sitemap_pages: number;
  hidden_pages: number;
  robots: { rules: number; blocked_bots: number; is_open: boolean };
  misses: { addresses: number; hits: number };
  redirects: number;
  indexnow: { is_on: boolean; has_key: boolean; sent_30d: number; failed_30d: number };
  search_console: { is_connected: boolean; site: string | null };
  pagespeed: { has_key: boolean; last: { path: string; score: number; at: string } | null };
  /** 0–100, null while there is no data. How they are worked out stands in docs/BACKEND.md, "SEO". */
  scores: Record<'technology' | 'content' | 'speed' | 'visibility' | 'all', number | null>;
  days: number;
  /** Visits from search engines, whole Indian days up to yesterday. null = the shop has not counted a whole day yet. */
  organic: (SeoPeriod<{ visits: number; orders: number; revenue: number }> & { series: { day: string; visits: number }[] }) | null;
  /** Google's own numbers up to its last finished day. null = Search Console is not connected, or nothing was fetched yet. */
  google: (SeoPeriod<{ clicks: number; impressions: number; position: number | null } | null> & { series: { day: string; clicks: number; impressions: number }[] }) | null;
  /** null = no words are followed. */
  rankings: {
    words: number;
    until: string | null;
    totals: SeoRankingTotals;
    week_before: SeoRankingTotals | null;
    /** Words that moved within 7 days. */
    better: number;
    worse: number;
    warnings: number;
    /** Words on places 4 to 20, and the five of them that are shown most often. */
    near: number;
    near_words: { id: number; phrase: string; position: number | null; impressions: number }[];
  } | null;
  /** null = no page was checked yet. `states`: the reasons why pages are missing, at most four, the most serious first. */
  indexing: { pages: number; checked: number; indexed: number; states: SeoIndexStateCount[] } | null;
  /** null = no link is known. */
  backlinks: { links: number; websites: number; new_30d: number; lost_30d: number } | null;
  /** What visitors with a phone measured on the whole shop: lcp, inp, cls. null = no data. */
  vitals: { to: string | null; metrics: SeoFieldNumber[] } | null;
  broken: {
    /** Links inside the shop that lead nowhere, from the last site audit; null = no audit yet. */
    links: number | null;
    /** Links of other websites to pages that no longer exist. */
    backlinks: number;
  };
  /** What to do next, the largest effect first. Empty = nothing to do. */
  tasks: SeoTask[];
}
/** `before` = the period of the same length before; null when there is no complete one. */
export interface SeoPeriod<T> {
  from: string;
  to: string;
  now: T;
  before: T | null;
}
export interface SeoTask {
  /** Stable name, for keys. */
  code: string;
  area: 'technology' | 'content' | 'speed' | 'visibility' | 'links';
  title: string;
  why: string;
  /** Page of the panel where it is done. */
  href: string;
  effect: Severity;
  /** Pages, words, links or products concerned; null = does not apply. */
  count: number | null;
}
/** GET /admin/seo/health */
export interface SeoHealth {
  products_missing_description: number;
  products_missing_image: number;
  products_missing_isbn: number;
  products_long_title: number;
  categories_missing_description: number;
  /** Up to 50 products with at least one problem. */
  issues: { product_id: number; name: string; problems: string[] }[];
}

// ── Site audit ──────────────────────────────────────────────

export type SeoAuditStatus = 'queued' | 'crawling' | 'images' | 'finished' | 'stopped' | 'failed';
export interface SeoAuditSummary {
  id: number;
  status: SeoAuditStatus;
  is_running: boolean;
  /** null = started by itself, once a week. */
  started_by: string | null;
  max_pages: number;
  pages_done: number;
  pages_waiting: number;
  score: number | null;
  indexable: number;
  high: number;
  medium: number;
  low: number;
  message: string | null;
  created_at: string;
  finished_at: string | null;
}
export interface SeoAuditSettings {
  weekly: boolean;
  max_pages: number;
  delay_ms: number;
}
/** GET /admin/seo/audits/{id} */
export interface SeoAudit extends SeoAuditSummary {
  problems: SeoProblemCount[];
  sitemap: { ok: boolean; urls: number };
  before: SeoAuditSummary | null;
  /** Lists of pages and problems are kept for the newest checks only. */
  has_details: boolean;
}
export interface SeoAuditPage {
  id: number;
  path: string;
  state: 'done' | 'blocked';
  status: number | null;
  redirect_to: string | null;
  title: string | null;
  score: number | null;
  indexable: boolean;
  in_sitemap: boolean;
  /** Clicks from the homepage; null = not reachable by clicking. */
  depth: number | null;
  inlinks: number;
  words: number | null;
  answer_ms: number | null;
  bytes: number | null;
  /** Problem codes. */
  problems: string[];
}
export interface SeoFinding {
  type: string;
  level: 'missing' | 'advice';
  text: string;
}
export interface SeoAuditPageDetail extends SeoAuditPage {
  issues: (SeoProblem & { detail: string | null; is_new: boolean })[];
  facts: {
    description: string | null;
    canonical: string | null;
    robots: string;
    headings: { level: number; text: string }[];
    types: string[];
    findings: SeoFinding[];
    og: { title?: string; description?: string; image?: string };
    images: number;
    without_alt: string[];
  } | null;
  linked_from: string[];
}
export interface SeoAuditIssue {
  id: number;
  code: string;
  page_id: number | null;
  /** null = the whole site. */
  path: string | null;
  detail: string | null;
  is_new: boolean;
}

// ── Meta editor ─────────────────────────────────────────────

export type SeoRecordType = 'product' | 'category' | 'collection' | 'exam' | 'class' | 'course' | 'brand' | 'publisher' | 'author' | 'page' | 'post' | 'route';
export type SeoPatternType = Exclude<SeoRecordType, 'route'>;
export type SeoTextSource = 'override' | 'own' | 'pattern' | 'page';
export interface SeoRecord {
  type: SeoRecordType;
  key: string;
  name: string;
  path: string;
  /** Admin page of the record. */
  edit_url: string | null;
  /** What search engines see, store name included; null = written in the page and not read by a site check yet. */
  title: string | null;
  title_px: number;
  title_from: SeoTextSource;
  description: string | null;
  description_px: number;
  description_from: SeoTextSource;
  seo_title: string | null;
  seo_description: string | null;
  focus_keyword: string | null;
  og_image: string | null;
  /** Share picture in use: the own one, or the picture of the record. */
  image: string | null;
  noindex: boolean;
  is_hidden: boolean;
}
/** GET /admin/seo/record?type=&key= */
export interface SeoRecordDetail extends SeoRecord {
  /** What is shown when the own texts are empty. */
  inherited: { title: string | null; description: string | null; image: string | null };
  /** An entry in "Special addresses" that wins over everything here. */
  override_id: number | null;
  /** Plain text of the record, for the checks with the focus keyword. */
  text: string;
}
export type SeoRecordInput = Pick<SeoRecord, 'type' | 'key'> & Partial<Pick<SeoRecord, 'seo_title' | 'seo_description' | 'focus_keyword' | 'og_image' | 'noindex'>>;
export interface SeoPatternText {
  title: string;
  description: string;
}
export interface SeoPattern extends SeoPatternText {
  type: SeoPatternType;
  label: string;
  variables: string[];
  defaults: SeoPatternText;
  pages: number;
  /** Pages without an own title. */
  used: number;
}
export interface SeoPatternPreview extends SeoPatternText {
  name: string;
  path: string;
  title_px: number;
  description_px: number;
}
export interface AdminSeoOverride {
  id: number;
  path: string;
  title: string | null;
  description: string | null;
  og_image: string | null;
  noindex: boolean;
  updated_at: string;
}

// ── Redirects and 404 ───────────────────────────────────────

export interface AdminRedirect {
  id: number;
  from_path: string;
  to_path: string;
  code: 301 | 302 | 307 | 308;
  hits: number;
}
export interface SeoRedirectImport {
  added: number;
  changed: number;
  unchanged: number;
  errors: { line: number; message: string }[];
  is_test: boolean;
}
export interface SeoMiss {
  id: number;
  path: string;
  hits: number;
  referrer: string | null;
  is_ignored: boolean;
  first_seen_at: string;
  last_seen_at: string;
  /** The page that was probably meant. */
  suggestion: { path: string; name: string } | null;
}

// ── Structured data and files ───────────────────────────────

export interface SeoOpeningHours {
  days: string[];
  opens: string;
  closes: string;
}
export interface SeoStructuredSettings {
  organization: { legal_name: string; alternate_name: string; founding_date: string | null; logo: string | null; links: string[]; show_gstin: boolean };
  local: { is_active: boolean; type: string; name: string; price_range: string; latitude: number | null; longitude: number | null; hours: SeoOpeningHours[] };
  search_box: boolean;
  shipping: { is_active: boolean; handling_min: number; handling_max: number };
  returns: { is_active: boolean; method: 'ByMail' | 'InStore' | 'AtKiosk'; fees: '' | 'FreeReturn' | 'ReturnFeesCustomerResponsibility' };
  default_brand: string;
}
export interface SeoStructured {
  settings: SeoStructuredSettings;
  nodes: { name: string; json: JsonLdNode; findings: SeoFinding[] }[];
  local_types: { value: string; label: string }[];
  days: string[];
}
export interface SeoRobotsRule {
  agent: string;
  type: 'allow' | 'disallow';
  path: string;
}
export interface SeoRobotsSettings {
  rules: SeoRobotsRule[];
  blocked_bots: string[];
}
export interface SeoRobots {
  settings: SeoRobotsSettings;
  text: string;
  fixed: { allow: string[]; disallow: string[] };
  bots: { name: string; company: string; purpose: string; brings_visitors: boolean }[];
}
export interface SeoRobotsTest {
  text: string;
  agent: string;
  path: string;
  allowed: boolean;
}
export interface SeoLlms {
  settings: { is_active: boolean; intro: string; notes: string };
  text: string;
}
export interface SeoSitemap {
  total: number;
  groups: { name: string; pages: number; files: string[]; with_image: number; changed_at: string | null }[];
}

// ── Links and images ────────────────────────────────────────

export interface SeoWeakPage {
  path: string;
  name: string;
  /** Links in texts and lists, without menu and footer. */
  links: number;
  all_links: number;
  depth: number | null;
  suggestions: { path: string; name: string; edit_url: string; reason: string }[];
}
export interface SeoImage {
  kind: 'product' | 'media';
  id: number;
  path: string;
  alt: string | null;
  name: string;
  edit_url: string;
  suggestion: string | null;
}

// ── Periodic work ───────────────────────────────────────────

/** Where a periodic task stands. */
export interface SeoSync {
  /** Last time it went through to the end; null = never. */
  done_at: string | null;
  next_at: string;
  /** Why it is waiting, in plain words: no more requests today, a wrong key … null = all is well. */
  message: string | null;
}
/**
 * POST /admin/seo/sync/rankings|indexing|links|bing|visits|vitals: works for up to 8 seconds; cron does the rest.
 * 409 with the reason when something has to be connected first. steps 0 = there was nothing to do.
 */
export interface SeoSyncResult extends SeoSync {
  steps: number;
}

// ── Rankings ────────────────────────────────────────────────

/** GET /admin/seo/rankings/overview?days=30|90|365 */
export interface SeoRankings {
  /** False: Search Console is not connected. Words can be entered all the same, their places come later. */
  is_connected: boolean;
  sync: SeoSync;
  /** Last finished day of Google (Pacific Time), usually two or three days ago; null = nothing fetched yet. */
  until: string | null;
  words: number;
  /** Words whose history is not fetched yet. */
  waiting: number;
  limit: number;
  tags: { tag: string; words: number }[];
  /** The last seven finished days. */
  totals: SeoRankingTotals;
  week_before: SeoRankingTotals | null;
  month_before: SeoRankingTotals | null;
  /** One entry a day; each looks at the seven days up to it. */
  series: (SeoRankingTotals & { day: string })[];
}
/** top3 is part of top10, and so on. */
export interface SeoRankingTotals {
  words: number;
  top3: number;
  top10: number;
  top20: number;
  top100: number;
  /** Not shown in Google at all during these seven days. */
  not_found: number;
  /** Average place of the words that were shown. */
  average: number | null;
  /** 0–100: a word counts 100 on place 1, 5 less for every place below and nothing from place 21; the average of all words. */
  visibility: number | null;
}
/**
 * GET /admin/seo/rankings?q=&tag=&state=&sort=&page=&per_page=: SeoKeyword[] with PageMeta; format=csv downloads all.
 * state: top3 | top10 | top20 | top100 | not_found | near (places 4 to 20) | warning | better | worse
 * sort: position (default) | change | clicks | impressions | phrase | newest
 * PATCH /admin/seo/rankings/{id} {wanted_page?, tag?} answers with it too. POST …/bulk {ids, action: 'delete' | 'tag', tag?}: {changed}
 */
export interface SeoKeyword {
  id: number;
  phrase: string;
  /** '' = none. */
  tag: string;
  /** The page of the shop that should be found. */
  wanted_page: string | null;
  /** True until its history has been fetched. */
  is_waiting: boolean;
  /** Average place of the last seven finished days; null = not found, or still waiting. */
  position: number | null;
  /** Places won since 7 or 28 days before; negative = lost; null = no comparison. */
  change_7d: number | null;
  change_28d: number | null;
  best: { position: number; day: string } | null;
  /** The last 28 finished days. */
  clicks: number;
  impressions: number;
  ctr: number;
  /** The page Google shows most, and the one seven days before. */
  page: string | null;
  page_before: string | null;
  /** other_page = Google shows another page than the wanted one; page_changed = another one than a week before. */
  warning: 'other_page' | 'page_changed' | null;
  /** Place on each of the last 30 finished days, oldest first; null = not shown on that day. */
  history: (number | null)[];
  created_at: string;
}
/** GET /admin/seo/rankings/{id}?days=30|90|365 */
export interface SeoKeywordDetail extends SeoKeyword {
  /** Days on which it was shown. page '' = Google did not say which. */
  days: { day: string; position: number; clicks: number; impressions: number; page: string }[];
  /** Pages shown for this word, with the number of days; several of them compete with each other. */
  pages: { page: string; days: number; last_day: string }[];
}
/** POST /admin/seo/rankings {text, tag?}: one word a line; "word, /page" or a table copied from Excel (word, page, tag) works too. */
export interface SeoKeywordsAdded {
  added: number;
  known: number;
  refused: { line: number; text: string; message: string }[];
  words: number;
  limit: number;
}
/** GET /admin/seo/rankings/suggestions?q=&page=&per_page=: words that people already find the shop with (28 days). 409 without Search Console. */
export interface SeoKeywordSuggestion {
  phrase: string;
  clicks: number;
  impressions: number;
  ctr: number;
  position: number | null;
  /** On places 4 to 20, where a better title or text helps most. These come first. */
  is_near: boolean;
}

// ── Indexing ────────────────────────────────────────────────

export type SeoIndexState =
  | 'indexed' | 'blocked' | 'missing' | 'server_error' | 'no_access' | 'redirect_error' | 'looks_empty'
  | 'hidden' | 'other_page' | 'unused' | 'unseen' | 'refused' | 'waiting';
export interface SeoIndexStateCount {
  state: SeoIndexState;
  /** null = nothing has to be done. */
  severity: Severity | null;
  title: string;
  meaning: string;
  /** '' when nothing has to be done. */
  fix: string;
  /** Page of the panel that helps. */
  href: string | null;
  count: number;
}
/** PUT /admin/seo/indexing/settings; per_day 1–1500, Google allows 2,000 a day including single checks */
export interface SeoIndexingSettings {
  is_on: boolean;
  per_day: number;
}
/** GET /admin/seo/indexing */
export interface SeoIndexing {
  is_connected: boolean;
  sync: SeoSync;
  settings: SeoIndexingSettings;
  /** Since Google's day began, at midnight in California. */
  today: { checked: number; left: number };
  /** Pages of the sitemap, those with a result, and those in the index. */
  pages: number;
  checked: number;
  indexed: number;
  /** Only states that occur, `indexed` first, then the most serious ones. */
  states: SeoIndexStateCount[];
  kinds: { kind: string; pages: number; checked: number; indexed: number }[];
  /** The last 90 days on which the work ran. */
  series: { day: string; pages: number; checked: number; indexed: number }[];
}
/**
 * GET /admin/seo/indexing/pages?state=&kind=&q=&sort=checked|crawled|path|state: SeoIndexPage[] with PageMeta; format=csv.
 * POST /admin/seo/indexing/pages/{id}/check asks Google now and answers with the page.
 */
export interface SeoIndexPage {
  id: number;
  path: string;
  name: string;
  /** Group of the sitemap: static, products, categories, terms, brands, authors, collections, posts, pages. */
  kind: string;
  state: SeoIndexState;
  /** What Google wrote: its verdict, its own sentence, and the parts of the answer. null = it said nothing about it. */
  verdict: string | null;
  coverage: string | null;
  robots: string | null;
  indexing: string | null;
  fetch: string | null;
  crawled_at: string | null;
  /** Full addresses: the page Google shows, and the one the shop names. */
  google_canonical: string | null;
  own_canonical: string | null;
  /** The same check in Search Console. */
  link: string | null;
  /** When the page was last edited in the shop, not when its state at Google changed. */
  changed_at: string | null;
  checked_at: string | null;
}

// ── Links on other websites ─────────────────────────────────

/** null in SeoBacklink = nobody has looked at the link yet. */
export type SeoLinkKind = 'follow' | 'nofollow' | 'sponsored' | 'ugc';
/** unreachable = it could not be checked, `message` says why; it may well exist. */
export type SeoLinkState = 'waiting' | 'live' | 'lost' | 'unreachable';
export type SeoLinkSource = 'google' | 'bing' | 'file' | 'visits' | 'hand';
/** GET /admin/seo/backlinks/overview. Lost links count only in the fields named so. */
export interface SeoBacklinks {
  links: number;
  /** Different websites. */
  websites: number;
  live: number;
  waiting: number;
  unreachable: number;
  /** First seen within 30 days: the date in the imported file, or else the day the link was entered. */
  new_30d: number;
  lost: number;
  lost_30d: number;
  /** Links to pages of the shop that no longer exist and have no redirect. */
  missing: number;
  /** Percent of the links seen so far that count for search engines. */
  follow_share: number | null;
  /** The ten most frequent of each. `pages`: pages of the shop; `words`: words of the links. */
  kinds: SeoLinkCount[];
  sources: SeoLinkCount[];
  pages: SeoLinkCount[];
  words: SeoLinkCount[];
  top_websites: SeoLinkCount[];
  /** 26 weeks, named by their Monday. */
  series: { week: string; new: number; lost: number }[];
  /** False on a developer's computer: links are collected but not checked. */
  is_checking: boolean;
  /** Can the shop learn links from its visitors? */
  visits_known: boolean;
  limit: number;
}
export interface SeoLinkCount {
  name: string;
  links: number;
  websites: number;
}
/**
 * GET /admin/seo/backlinks?q=&state=&kind=&source=&domain=&target=&sort=: SeoBacklink[] with PageMeta; format=csv.
 * state: a SeoLinkState or missing (see above); sort: newest (default) | lost | website | page | checked
 * POST /admin/seo/backlinks {url, target?}, POST …/{id}/check (opens the page now, up to 20 seconds) answer with one.
 * DELETE …/{id}; POST …/bulk {ids, action: 'delete' | 'check'}: {changed}. Deleted links are not brought back by any source.
 */
export interface SeoBacklink {
  id: number;
  /** The page with the link, and its website without "www.". */
  url: string;
  domain: string;
  /** Page of the shop; null = not known until the link is checked. */
  target: string | null;
  anchor: string | null;
  kind: SeoLinkKind | null;
  state: SeoLinkState;
  source: SeoLinkSource;
  /** Why it is lost or could not be checked. */
  message: string | null;
  first_seen_at: string;
  last_seen_at: string;
  lost_at: string | null;
  checked_at: string | null;
  /** The page of the shop is gone. Offer a redirect: POST /admin/seo/redirects {from_path: target, to_path: suggestion.path}. */
  is_missing: boolean;
  suggestion: { path: string; name: string } | null;
}
export type SeoImportColumn = 'url' | 'target' | 'anchor' | 'seen';
/**
 * POST /admin/seo/backlinks/import, multipart: file (CSV or ZIP, 10 MB, 20,000 lines), source=google|bing|file, and for columns
 * chosen by hand columns[url]=…, columns[target]=… (they replace all recognised columns, so send every one that counts).
 * ?dry_run=1 only shows what would happen.
 */
export interface SeoBacklinkImport {
  is_test: boolean;
  /** Names of all columns, to choose from. */
  headers: string[];
  /** Which column holds what: the page with the link, the page of the shop, the words, the date. null = not found. */
  columns: Record<SeoImportColumn, string | null>;
  /** The first lines: column => text. */
  sample: Record<string, string>[];
  /** Why the file cannot be imported as it is; null = ready. */
  problem: string | null;
  rows: number;
  added: number;
  known: number;
  /** Taken off the list by staff earlier, so they stay away. */
  removed: number;
  /** No room: the list holds SeoBacklinks.limit links. */
  full: number;
  /** The first 50 lines that were left out. */
  refused: { line: number; text: string; message: string }[];
  refused_count: number;
}
/** GET /admin/seo/bing; PUT {api_key} and DELETE by a super admin answer with it too */
export interface SeoBing {
  connection: Connection & { has_api_key: boolean; api_key_ending: string | null };
  /** The website in the Bing account; '' until the check has found it. */
  site: string;
  can_change: boolean;
  sync: SeoSync;
  /** Links in the last complete answer; 0 = Bing returned no link data; null = not fetched yet. */
  found: number | null;
}
/** POST /admin/seo/bing/check */
export interface SeoBingCheck extends CheckResult {
  sites: string[];
  site: string;
}

// ── What visitors measured (Chrome UX Report) ───────────────

export interface SeoFieldNumber {
  name: WebVital;
  /** 75th percentile: milliseconds, cls as it is (0.08). */
  p75: number;
  rating: 'good' | 'middling' | 'poor';
  /** Percent of the visits. */
  good: number;
  middling: number;
  poor: number;
}
/** The last 28 days. `metrics` empty = Google has too few visitors to tell; that is no error. */
export interface SeoFieldData {
  checked_at: string;
  from: string | null;
  to: string | null;
  metrics: SeoFieldNumber[];
  /** Up to 25 weeks, each entry covers the 28 days up to its date. */
  history: { to: string; lcp: number | null; inp: number | null; cls: number | null }[];
}
/** GET /admin/seo/vitals. The shop's own measurements are in GET /admin/analytics/vitals. */
export interface SeoVitals {
  /** The key of the speed tests; without it, or on a developer's computer, nothing is fetched. */
  has_key: boolean;
  is_public: boolean;
  sync: SeoSync;
  /** First the whole shop with path ''. phone, computer: null = not asked yet. */
  pages: { name: string; path: string; phone: SeoFieldData | null; computer: SeoFieldData | null }[];
}

// ── Google ──────────────────────────────────────────────────

export interface SeoGoogle {
  connection: Connection & { has_private_key: boolean; private_key_ending: string | null; has_pagespeed_key: boolean; pagespeed_key_ending: string | null };
  client_email: string | null;
  project_id: string | null;
  /** Property as Search Console names it: "sc-domain:gimt.store" or "https://www.gimt.store/"; '' = not chosen. */
  site: string;
  can_change: boolean;
  is_public: boolean;
  shop_url: string;
}
export interface SeoGoogleCheck extends CheckResult {
  sites: string[];
  site: string;
}
export type SeoSearchDimension = 'query' | 'page' | 'country' | 'device';
export type SeoSearchView = 'all' | 'winners' | 'losers' | 'chances';
export interface SeoSearchNumbers {
  clicks: number;
  impressions: number;
  /** Percent. */
  ctr: number;
  position: number | null;
}
export interface SeoSearchOverview {
  range: Record<'current' | 'previous', { from: string; to: string }>;
  totals: Record<'current' | 'previous', SeoSearchNumbers>;
  days: { date: string; clicks: number; impressions: number; position: number | null; clicks_before: number }[];
}
export interface SeoSearchRow extends SeoSearchNumbers {
  key: string;
  before: SeoSearchNumbers | null;
  /** Clicks more or less than in the period before. */
  change: number;
}
export type SeoVerdict = 'PASS' | 'PARTIAL' | 'FAIL' | 'NEUTRAL' | 'VERDICT_UNSPECIFIED';
export interface SeoInspection {
  url: string;
  link: string | null;
  verdict: string;
  coverage: string | null;
  robots: string;
  indexing: string;
  fetch: string;
  crawled_at: string | null;
  google_canonical: string | null;
  own_canonical: string | null;
  sitemaps: string[];
  referrers: string[];
  rich: { verdict: string; types: string[] } | null;
}
export interface SeoSentSitemap {
  path: string;
  submitted_at: string | null;
  read_at: string | null;
  is_pending: boolean;
  warnings: number;
  errors: number;
  urls: number;
}

// ── Speed ───────────────────────────────────────────────────

export type SeoStrategy = 'mobile' | 'desktop';
export type SeoMetric = 'lcp' | 'inp' | 'cls' | 'fcp' | 'ttfb' | 'tbt' | 'si';
export interface SeoSpeedTest {
  id: number;
  path: string;
  strategy: SeoStrategy;
  status: 'queued' | 'running' | 'done' | 'failed';
  score: number | null;
  metrics: {
    /** Google's test computer. Milliseconds, except cls. */
    lab: Partial<Record<SeoMetric, number>>;
    /** Real visitors with Chrome in the last 28 days, 75th percentile. */
    field: Partial<Record<SeoMetric, { value: number; rating: string }>>;
    /** "site" = too few visitors on this page, so the numbers are of the whole shop. */
    field_scope: 'page' | 'site' | null;
    advice: { title: string; saving: string | null }[];
  } | null;
  message: string | null;
  created_at: string;
  finished_at: string | null;
}
export interface SeoSpeedResults {
  /** The newest test, whatever became of it. */
  latest: SeoSpeedTest | null;
  /** The newest test with a result. */
  result: SeoSpeedTest | null;
  history: { at: string; score: number }[];
}
export interface SeoSpeed {
  has_key: boolean;
  is_public: boolean;
  pages: { name: string; path: string; mobile: SeoSpeedResults; desktop: SeoSpeedResults }[];
}

// ── IndexNow ────────────────────────────────────────────────

export interface SeoIndexNowEntry {
  id: number;
  url: string;
  status: 'queued' | 'sent' | 'failed' | 'skipped';
  http_code: number | null;
  message: string | null;
  created_at: string;
  sent_at: string | null;
}
export interface SeoIndexNowMeta {
  is_on: boolean;
  has_key: boolean;
  is_public: boolean;
  changed_this_week: number;
  counts: Partial<Record<SeoIndexNowEntry['status'], number>>;
}
