/**
 * Types of /admin/analytics/clarity: the numbers of Microsoft Clarity in the panel. Reading needs the resource analytics.
 * Kept in step by backend/tests/clarity_contract_test.php.
 *
 * Clarity gives out only its last three days and answers ten requests a day, so the shop fetches the numbers once a day and
 * keeps them for 400 days. Everything here comes from that history: opening the page asks Clarity nothing.
 *
 * A day of Clarity runs from 05:30 in the morning to 05:30 the next morning (midnight to midnight UTC). It is fetched between
 * 05:35 and 09:30, and Clarity counts 24 hours back from the request: `ends_at` is the exact end of what was counted.
 */
import type { CheckResult, Connection } from './admin';
import type { PageMeta } from './api';

export interface ClarityRange {
  from: string;
  to: string;
}

// ── State and connection ────────────────────────────────────

/** GET /admin/analytics/clarity/connection, and part of the report. PUT {token} and DELETE answer with it, too (super admins). */
export interface ClarityState {
  /** ID of the Clarity project, "Clarity ID" in the settings; '' = none, so visitors do not meet Clarity and there are no links. */
  project_id: string;
  /** The switch "Google, Meta and Clarity statistics" under Website Features Control. While it is off, the shop does not load Clarity. */
  is_counting: boolean;
  /** False on a computer of the owner: there are no visitors to count. */
  is_public: boolean;
  /** All three together: Clarity can see visitors of this shop. */
  is_running: boolean;
  /** `check` is what Clarity last said about the saved token. */
  connection: Connection & { has_token: boolean; token_ending: string | null };
  /** null = the token does not say. */
  token_expires_at: string | null;
  /** Clarity refuses the saved token. No numbers arrive until there is a new one. */
  is_refused: boolean;
  /** Only super admins may save, test and remove the token. */
  can_change: boolean;
  /** The newest request for numbers, by the daily fetch or the button. `message` says in plain words why it failed. */
  last_fetch: { at: string; ok: boolean; message: string | null } | null;
  /** When the daily fetch asks again; null without a token. */
  next_fetch_at: string | null;
  calls: ClarityCalls;
  /** First and last day in the history; null = nothing yet. */
  first_day: string | null;
  last_day: string | null;
  /** Show this before the owner switches Clarity on. `url` is the page of Microsoft that says so. */
  age_notice: { text: string; url: string };
}
/** Requests to Clarity today. The daily fetch needs seven of the ten. */
export interface ClarityCalls {
  limit: number;
  left: number;
  resets_at: string;
}
/** POST /admin/analytics/clarity/check {token?}: the typed token, or the saved one. Uses one of the ten requests of the day; `message` says so. */
export interface ClarityCheck extends CheckResult {
  calls: ClarityCalls;
}
/** POST /admin/analytics/clarity/fetch ("Fetch now", needs edit). Uses one request. 409 with the reason when it did not work. */
export interface ClarityFetched {
  latest: ClarityLatest | null;
  state: ClarityState;
}

// ── Numbers ─────────────────────────────────────────────────

/**
 * rage = many fast clicks on one spot, dead = a click after which nothing changed, quick_back = left a page almost at once
 * and went back, excessive_scroll = far more scrolling than usual, script_error = an error of the page in the browser,
 * click_error = such an error right after a click.
 */
export type ClarityTrouble = 'rage' | 'dead' | 'quick_back' | 'excessive_scroll' | 'script_error' | 'click_error';

/** null = Clarity did not say. Averages over several days are weighted by the visits. */
export interface ClarityNumbers {
  /** Visits. Clarity does not say whether `bot_sessions` are part of them. */
  sessions: number;
  bot_sessions: number | null;
  pages_per_session: number | null;
  /** How far down people scroll on average, 0 to 100. */
  scroll: number | null;
  /** Average length of a visit. null until the shop can tell from the stored numbers how Clarity counts time. */
  seconds: number | null;
  /** Of these, seconds with clicks, scrolling or typing. */
  active_seconds: number | null;
  /** count: how often it happened. share: percent of the visits in which it happened at least once. */
  trouble: Record<ClarityTrouble, { count: number | null; share: number | null }>;
}
export interface ClarityTotals extends ClarityNumbers {
  /**
   * Different people on an average day. Clarity does not tell who came back on another day, so the number of different
   * people in a whole period is not known: never multiply this by the days. null when no day is known by itself.
   */
  visitors_per_day: number | null;
}
/**
 * Percent more or less than in the period before; null = nothing to compare. `sessions` compares the visits per known day,
 * because days can be missing. `trouble` compares the shares.
 */
export interface ClarityChange {
  sessions: number | null;
  visitors_per_day: number | null;
  pages_per_session: number | null;
  scroll: number | null;
  seconds: number | null;
  active_seconds: number | null;
  trouble: Record<ClarityTrouble, number | null>;
}

// ── Report ──────────────────────────────────────────────────

/** GET /admin/analytics/clarity?from=&to= (30 days by default) */
export interface ClarityReport {
  state: ClarityState;
  range: ClarityRange;
  previous: ClarityRange;
  /** Days with numbers in the two periods. Today is never among them: it ends tomorrow at 05:30. */
  known_days: { now: number; before: number };
  /** null = no day is known. */
  totals: ClarityTotals | null;
  before: ClarityTotals | null;
  /** null when less than half of the days are known in one of the periods. */
  change: ClarityChange | null;
  /** One entry per day of the period, oldest first. */
  days: ClarityDay[];
  /** Days of which only the sum is known. Their entries in `days` are empty: show them as a gap and name the block below the chart. */
  blocks: ClarityBlock[];
  /** Beside the days, never added to them. null when nobody pressed "Fetch now" in the last 24 hours. */
  latest: ClarityLatest | null;
  splits: Record<ClarityDimension, ClaritySplit>;
  /** Most important first, at most six; empty below 100 visits. */
  insights: ClarityInsight[];
  /** null without a project ID. */
  links: ClarityLinks | null;
}
export interface ClarityDay {
  date: string;
  /** Below the axis. */
  label: string;
  /** In the tooltip. */
  title: string;
  ends_at: string | null;
  /** null = not known. Never draw it as zero. */
  numbers: ClarityTotals | null;
}
/** Two or three days that were fetched together, because the shop had not asked Clarity on the days before. */
export interface ClarityBlock {
  from: string;
  to: string;
  days: number;
  ends_at: string;
  numbers: ClarityTotals;
}
/** The 24 hours before `ends_at`. */
export interface ClarityLatest {
  ends_at: string;
  numbers: ClarityTotals;
}

export type ClarityDimension = 'device' | 'browser' | 'os' | 'country' | 'source';
export interface ClaritySplit {
  /** Can be fewer days than those of the totals, when Clarity did not answer every request. */
  known_days: number;
  /** The 30 with the most visits. */
  rows: ClarityRow[];
}
export interface ClarityRow extends ClarityNumbers {
  /** As Clarity calls it: "Mobile", "India", "google"; '' = not known. */
  name: string;
  /** Percent of the visits of the split. */
  share: number;
}

/** A true sentence with a number, and the place in Clarity to look at it. From which percentage a trouble is mentioned is decided by the shop, not by Microsoft. */
export interface ClarityInsight {
  severity: 'high' | 'medium' | 'info' | 'good';
  title: string;
  text: string;
  /** null without a project ID. */
  url: string | null;
}

/**
 * Addresses in Clarity; open them in a new tab. Clarity forbids being shown inside another website and gives out neither
 * recordings nor pictures of heatmaps. They open with the last three days, and the reader has to be signed in to Clarity.
 */
export interface ClarityLinks {
  dashboard: string;
  recordings: string;
  heatmaps: string;
  /** Recordings with this kind of trouble. Clarity has no such filter for errors. */
  trouble: Record<'rage' | 'dead' | 'quick_back' | 'excessive_scroll', string>;
}

// ── Pages ───────────────────────────────────────────────────

/**
 * GET /admin/analytics/clarity/pages?from=&to=&q=&sort=&page=&per_page=: ClarityPage[] with ClarityPagesMeta, `format=csv`
 * downloads all. `q` searches path and title. Trouble is sorted by the number of visits it happened in.
 */
export type ClarityPageSort = 'trouble' | ClarityTrouble | 'sessions' | 'scroll' | 'path';
export interface ClarityPage extends ClarityNumbers {
  /** Without the part after "?". The pages of single orders are one entry: "/account/orders/*". */
  path: string;
  /** null = the shop has no name for it. */
  title: string | null;
  heatmap_url: string | null;
}
export interface ClarityPagesMeta extends PageMeta {
  known_days: number;
  /** Clarity sends at most 1,000 addresses a day and there were more: rare pages can be missing. */
  is_cut: boolean;
}
