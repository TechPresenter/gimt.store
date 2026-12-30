import type { FieldSchema as DesignField, Hex, ImageUrl } from './design';

/**
 * The e-mail studio: /api/v1/admin/email (staff with the right "marketing") and the unsubscribe page.
 * backend/config/email.php describes every block, step, trigger and condition; GET /admin/email/schema serves it, and the
 * editors build their forms from that. Endpoints: docs/API.md, "E-mail studio".
 *
 * Errors: 422 names the wrong fields by path in error.fields, e.g. "design.blocks.3.settings.url",
 * "steps.0.yes.1.settings.design.subject" or "rules.rules.0.value". 409 means that somebody else has saved in between
 * (send the revision you loaded), or that the present status does not allow it; error.message says which.
 */

/** Dates with time are ISO 8601 with "+05:30". */
type DateTime = string;

// ── Forms ───────────────────────────────────────────────────

/**
 * Types on top of the ones of the visual editor. Values: "time" "10:00"; "weekdays" numbers 1 (Monday) to 7;
 * "category", "collection", "term" one id; "categories", "terms", "products" lists of ids; "states", "tags" lists of texts;
 * "whatsapp_template" the name of an approved template (GET /admin/whatsapp/templates); "coupon" a code;
 * "rules" a RuleSet; "design" a MailDesign.
 * "image" is a file of the media library ("products/x.webp") or "/images/…"; SVG is refused, mail programs do not show it.
 */
export type MailFieldType = DesignField['type'] | 'time' | 'weekdays' | 'category' | 'collection' | 'term' | 'categories' | 'terms' | 'products' | 'states' | 'tags' | 'whatsapp_template' | 'rules' | 'design';

export interface MailFieldSchema extends Omit<DesignField, 'type' | 'fields'> {
  type: MailFieldType;
  default: unknown;
  /** Most characters of each entry of "strings" and "tags". */
  item_max?: number;
  /** list */
  fields?: MailFieldSchema[];
}

export interface Option {
  value: string | number;
  label: string;
}

/** A group of variables and data. A mail has the groups of its template or of the trigger of its flow; campaigns have "person". "store" is always there. */
export type VariableGroup =
  | 'store' | 'person' | 'order' | 'status' | 'shipment' | 'refund' | 'quote_ref' | 'quote' | 'action' | 'staff' | 'alert' | 'cart' | 'product' | 'coupon';

/** Written {{name}} or {{name|instead}}: what follows the line is used when the value is empty, e.g. {{first_name|there}}. */
export interface MailVariable {
  name: string;
  group: VariableGroup;
  label: string;
  example: string;
  /** May stand alone in a link field. Others may not. */
  is_link: boolean;
}

export type BlockType =
  | 'hero' | 'icon' | 'heading' | 'text' | 'list' | 'notice' | 'button' | 'image' | 'columns' | 'products' | 'coupon' | 'order_progress' | 'order_summary' | 'address'
  | 'tracking' | 'ebooks' | 'review' | 'quote_items' | 'facts' | 'details' | 'divider' | 'spacer' | 'social' | 'action' | 'footer';

export interface BlockSchema {
  key: BlockType;
  label: string;
  description: string;
  /** Name of a lucide icon. */
  icon: string;
  group: 'Content' | 'Layout' | 'Shop' | 'Order';
  /** The mail must have one of these groups; empty: every mail. */
  needs: VariableGroup[];
  /** May stand inside columns. */
  nested: boolean;
  /** Cannot be removed: the secure button of account mails. The server puts it back at the end. */
  locked: boolean;
  /** Space above and below in pixels while the style leaves them empty. */
  padding: [number, number];
  fields: MailFieldSchema[];
}

export type TriggerType =
  | 'account_created' | 'newsletter' | 'popup' | 'cart_abandoned' | 'order_placed' | 'payment_pending' | 'order_shipped' | 'order_delivered' | 'ebook_bought' | 'inactive'
  | 'wishlist_cheaper' | 'back_in_stock' | 'quote_received' | 'quote_sent' | 'coupon_expiring';

export interface TriggerSchema {
  key: TriggerType;
  label: string;
  description: string;
  icon: string;
  groups: VariableGroup[];
  /** Its flows may also send service mails, which need no consent to offers. */
  service: boolean;
  fields: MailFieldSchema[];
}

export interface StepSchema {
  key: StepType;
  label: string;
  description: string;
  icon: string;
  fields: MailFieldSchema[];
}

export interface GoalSchema {
  value: Goal;
  label: string;
  /** The trigger must have one of these groups; empty: every flow. */
  needs: VariableGroup[];
}

export interface ConditionSchema {
  key: string;
  label: string;
  /** Heading in the list of conditions. */
  group: string;
  help?: string;
  operators: Option[];
  /** Form field of Rule.value; null: the operator says it all. */
  value: MailFieldSchema | null;
  /** Not in audiences, only in flows. */
  flow_only: boolean;
  needs: VariableGroup[];
}

export type TemplateKey =
  | 'order_placed' | 'payment_received' | 'order_processing' | 'order_packed' | 'order_shipped' | 'order_out_for_delivery' | 'order_delivered' | 'order_cancelled' | 'order_returned'
  | 'return_approved' | 'return_rejected'
  | 'refund' | 'ebook_ready' | 'welcome' | 'verify_email' | 'reset_password' | 'quote_received' | 'quote_sent' | 'contact_received' | 'vendor_applied' | 'staff_alert' | 'staff_invite';

/** GET /schema */
export interface EmailSchema {
  brand: MailFieldSchema[];
  /** Ready-made looks: merge over the defaults of `brand`. */
  brand_presets: { key: string; label: string; brand: Partial<BrandLook> }[];
  rules: MailFieldSchema[];
  variables: MailVariable[];
  blocks: BlockSchema[];
  /** Every block has these too, in MailBlock.style. */
  block_style: MailFieldSchema[];
  templates: { key: TemplateKey; label: string; description: string; group: TemplateGroup; groups: VariableGroup[] }[];
  triggers: TriggerSchema[];
  steps: StepSchema[];
  goals: GoalSchema[];
  entry_limits: Option[];
  conditions: ConditionSchema[];
}

// ── The design of a mail ────────────────────────────────────

export interface MailBlock {
  /** Letters, digits, "-" and "_"; unique in the mail. A missing one is added by the server. */
  id: string;
  type: BlockType;
  /** Fields of BlockSchema; missing ones get their default. */
  settings: Record<string, unknown>;
  style: { background: Hex | null; padding_top: number | null; padding_bottom: number | null };
  /** Leaves the block out depending on a value; not inside columns. */
  show_if: { variable: string; is: 'filled' | 'empty' } | null;
  /** type "columns" only: as many lists as the layout has parts ("1-1-1": three). */
  columns?: MailBlock[][];
}

export interface MailDesign {
  subject: string;
  /** Text next to the subject in the inbox. */
  preheader: string;
  blocks: MailBlock[];
}

/** GET and PUT /brand {look} */
export interface BrandLook {
  header_style: 'band' | 'plain' | 'none';
  logo: ImageUrl | null;
  logo_dark: ImageUrl | null;
  logo_width: number;
  logo_align: 'left' | 'center';
  band_from: Hex;
  band_to: Hex;
  accent: Hex;
  accent_text: Hex;
  heading: Hex;
  text: Hex;
  link: Hex;
  page: Hex;
  card: Hex;
  soft: Hex;
  font: 'modern' | 'arial' | 'verdana' | 'trebuchet' | 'georgia' | 'times';
  web_font: string;
  button_radius: number;
  card_radius: number;
  footer_text: string;
  footer_contact: boolean;
  footer_address: boolean;
  footer_social: boolean;
  footer_legal: boolean;
}

/** GET and PUT /rules {rules}: limits of marketing mails. */
export interface EmailRules {
  quiet: boolean;
  quiet_from: string;
  quiet_to: string;
  weekly_cap: number;
  credit_days: number;
}

/** Where a design belongs; decides which variables and blocks it may use and whether it advertises. */
export type MailUse =
  | { type: 'template'; key: TemplateKey }
  | { type: 'flow'; key: TriggerType; is_service: boolean }
  | { type: 'campaign' };

export interface MailWarning {
  /** Id of the block; null: the whole mail. */
  block: string | null;
  message: string;
}

/**
 * POST /preview {design, use, look?, email?}. `look`: a BrandLook that is not saved yet. `email`: a customer whose name and
 * latest order, cart … are used. The html is a full document for the srcdoc of a sandboxed iframe. `marks: true` is for the
 * editor: elements carry data-block="{id}" and data-column="{id of the columns block}.{number}", and a block that shows
 * nothing leaves a line with data-empty. `bytes` is the size without the marks.
 */
export interface MailPreview {
  subject: string;
  html: string;
  text: string;
  bytes: number;
  /** Above this Gmail hides the end of a mail; such a design cannot be switched on. */
  max_bytes: number;
  warnings: MailWarning[];
  uses_example: boolean;
}

/** POST /test {design, use, to, look?, email?} sends the preview to one address and answers {message}. */
export interface MailTestInput {
  design: MailDesign;
  use: MailUse;
  to: string;
  look?: BrandLook;
  email?: string;
}

// ── Mails the shop sends by itself ──────────────────────────

export type TemplateGroup = 'Orders' | 'Account' | 'Institutions' | 'Team';

/** GET /templates */
export interface MailTemplateSummary {
  key: TemplateKey;
  label: string;
  description: string;
  group: TemplateGroup;
  groups: VariableGroup[];
  subject: string;
  /** false: the built-in design is in use. */
  is_changed: boolean;
  /** 0 while the built-in design is in use. */
  revision: number;
  updated_at: DateTime | null;
  updated_by: string | null;
}
/**
 * GET /templates/{key}; PUT {design, revision}; DELETE goes back to the built-in design;
 * POST /templates/{key}/versions/{id}/restore. A saved change is used by the next mail.
 */
export interface MailTemplate extends MailTemplateSummary {
  design: MailDesign;
  warnings: MailWarning[];
}
/** GET /templates/{key}/versions: the last 30, newest first. */
export interface MailTemplateVersion {
  id: number;
  created_at: DateTime;
  editor: string | null;
  design: MailDesign;
}

// ── Conditions and audiences ────────────────────────────────

export interface Rule {
  /** ConditionSchema.key */
  rule: string;
  op: string;
  /** null where ConditionSchema.value is null. */
  value: unknown;
}
/** No rules: everybody who has agreed to offers. */
export interface RuleSet {
  match: 'all' | 'any';
  rules: Rule[];
}

/** GET /segments, POST and PUT /segments/{id} {name, rules}, DELETE */
export interface Segment {
  id: number;
  name: string;
  rules: RuleSet;
  /** People it has at this moment. */
  count: number;
  updated_at: DateTime;
}
/** POST /audience {rules}: a live count while the rules are edited, and the newest few. */
export interface AudienceCount {
  count: number;
  sample: { email: string; name: string | null; state: string | null; orders: number }[];
}
/** GET /tags */
export interface MailTag {
  tag: string;
  people: number;
}

// ── Flows ───────────────────────────────────────────────────

export type StepType = 'wait' | 'condition' | 'email' | 'whatsapp' | 'coupon' | 'notify' | 'tag' | 'stop';
export type Goal = 'none' | 'ordered' | 'clicked' | 'reviewed' | 'quote_answered';

interface StepBase {
  /** Keep it when a step is edited or moved: people inside and the statistics are tied to it. Copies need a new one. */
  id: string;
}
export interface WaitStep extends StepBase {
  type: 'wait';
  settings: { mode: 'time' | 'until'; amount: number; unit: 'minutes' | 'hours' | 'days'; time: string; weekdays: number[] };
}
export interface ConditionStep extends StepBase {
  type: 'condition';
  settings: { rules: RuleSet };
  /** Afterwards both ways go on with the step below the condition. */
  yes: FlowStep[];
  no: FlowStep[];
}
export interface EmailStep extends StepBase {
  type: 'email';
  /** "service" only where TriggerSchema.service is true, and without products and coupons. */
  settings: { purpose: 'marketing' | 'service'; design: MailDesign };
}
export interface WhatsAppStep extends StepBase {
  type: 'whatsapp';
  settings: { template: string; language: string; values: string[] };
}
export interface CouponStep extends StepBase {
  type: 'coupon';
  settings: {
    type: 'percent' | 'fixed';
    value: number;
    max_discount: number | null;
    min_subtotal: number;
    days: number;
    prefix: string;
    first_order_only: boolean;
    once: boolean;
  };
}
export interface NotifyStep extends StepBase {
  type: 'notify';
  settings: { title: string; text: string | null; email: boolean };
}
export interface TagStep extends StepBase {
  type: 'tag';
  settings: { tag: string };
}
export interface StopStep extends StepBase {
  type: 'stop';
  settings: Record<string, never>;
}
export type FlowStep = WaitStep | ConditionStep | EmailStep | WhatsAppStep | CouponStep | NotifyStep | TagStep | StopStep;

/** At most 60 steps and 5 conditions inside each other. */
export interface FlowDoc {
  /** The type cannot change any more once people have come in. */
  trigger: { type: TriggerType; settings: Record<string, unknown> };
  entry: { limit: 'once' | 'days' | 'every'; days: number; rules: RuleSet };
  /** Whoever reaches it leaves the flow at once. */
  goal: Goal;
  steps: FlowStep[];
}

export type FlowStatus = 'active' | 'paused';

interface FlowBase {
  id: number;
  name: string;
  description: string | null;
  /** Name of a lucide icon. */
  icon: string;
  preset: string | null;
  status: FlowStatus;
  trigger: TriggerType;
  version: number;
  revision: number;
  activated_at: DateTime | null;
  updated_at: DateTime;
}
/** GET /flows. The first call adds the ready-made flows, switched off. */
export interface FlowSummary extends FlowBase {
  steps: number;
  /** People inside now, and those who came in and mails sent during the last 30 days. */
  people_now: number;
  entered: number;
  mails: MailNumbers;
}
/**
 * GET /flows/{id}; POST /flows {name, trigger} or {preset, name?}; PUT /flows/{id} {name, doc, revision};
 * POST /flows/{id}/activate, /pause, /duplicate; DELETE (paused flows only).
 * A paused flow may be saved unfinished, an active one may not. People inside go on with the new plan.
 */
export interface Flow extends FlowBase {
  doc: FlowDoc;
  /** What keeps it from being switched on, by path. */
  problems: Record<string, string>;
  people_now: number;
  has_people: boolean;
}
/** GET /flow-presets */
export interface FlowPreset {
  key: string;
  name: string;
  description: string;
  icon: string;
  trigger: TriggerType;
}

/** GET /flows/{id}/people ?status= &step= &q= &sort=newest|next, with pages. "refused": the conditions for entering kept the person out. */
export interface FlowPerson {
  id: number;
  email: string;
  name: string | null;
  user_id: number | null;
  status: 'active' | 'done' | 'goal' | 'stopped' | 'failed' | 'refused';
  /** The next step, or the one the person waits in. */
  step_id: string | null;
  is_waiting: boolean;
  due_at: DateTime | null;
  entered_at: DateTime;
  ended_at: DateTime | null;
  reason: string | null;
}
export type StepOutcome = 'waited' | 'yes' | 'no' | 'sent' | 'skipped' | 'done';
/** GET /flows/{id}/people/{person}; POST …/stop takes the person out and answers FlowPerson. */
export interface FlowJourney extends FlowPerson {
  log: {
    step_id: string;
    outcome: StepOutcome;
    /** Why a mail was skipped, or the code of a coupon. */
    detail: string | null;
    at: DateTime;
    mail: { subject: string; sent_at: DateTime | null; failed_at: DateTime | null; opened_at: DateTime | null; clicked_at: DateTime | null } | null;
  }[];
}

/** POST /trial {doc, email?, choices?: {step id: "yes" | "no"}}: the whole flow in an instant. Nothing is sent or stored. */
export interface FlowTrial {
  started_at: DateTime;
  ended_at: DateTime;
  person: { email: string; name: string | null } | null;
  uses_example: boolean;
  /** false: the conditions for entering would keep this person out. */
  may_enter: boolean;
  steps: {
    step_id: string;
    type: StepType;
    at: DateTime;
    outcome: StepOutcome;
    detail: string | null;
    /** The way at a condition was chosen or assumed, not known. */
    is_assumed: boolean;
    mail: { subject: string; html: string } | null;
  }[];
}

/** GET /flows/{id}/stats ?days=7|30|90|365; without days since the beginning (timeline: 90 days). */
export interface FlowStats {
  days: number | null;
  people: Record<FlowPerson['status'], number>;
  mails: MailNumbers;
  /** By step id; steps nobody has reached are missing, deleted ones may be there. */
  steps: Record<string, { outcomes: Partial<Record<StepOutcome, number>>; here_now: number; mails: MailNumbers | null }>;
  timeline: { date: string; entered: number; goal: number; mails: number }[];
  links: MailLink[];
}

// ── Campaigns ───────────────────────────────────────────────

/** Sending starts within a minute of the planned time; quiet hours and the weekly cap apply. */
export type CampaignStatus = 'draft' | 'scheduled' | 'sending' | 'paused' | 'sent' | 'cancelled';

interface CampaignBase {
  id: number;
  name: string;
  subject: string;
  status: CampaignStatus;
  /** null: the campaign has rules of its own. */
  segment_id: number | null;
  /** Mails per minute, 1–600. */
  per_minute: number;
  revision: number;
  scheduled_at: DateTime | null;
  started_at: DateTime | null;
  finished_at: DateTime | null;
  created_at: DateTime;
  updated_at: DateTime;
  /** 0 until sending begins. */
  recipients: number;
}
/** GET /campaigns ?status= &q= &sort=newest|name, with pages. */
export interface CampaignSummary extends CampaignBase {
  mails: MailNumbers;
}
/**
 * GET /campaigns/{id}; POST /campaigns {name, starter?}; PUT /campaigns/{id} {name, design, segment_id, rules, per_minute,
 * revision} for drafts; POST …/schedule {at?: "2026-12-31T10:00"} (without at: now), /pause, /resume, /cancel, /duplicate.
 * Cancelling a planned campaign makes it a draft again.
 */
export interface Campaign extends CampaignBase {
  design: MailDesign;
  rules: RuleSet;
  /** What has to be filled in before it can be sent, by path. */
  problems: Record<string, string>;
  warnings: MailWarning[];
  /** People the audience has at this moment. */
  audience: number;
  /** Set during quiet hours: nothing leaves before this time. */
  quiet_until: DateTime | null;
}
/** GET /campaign-starters */
export interface CampaignStarter {
  key: string;
  name: string;
  description: string;
  icon: string;
  design: MailDesign;
}
/** GET /campaigns/{id}/recipients ?status= &result=opened|clicked|unsubscribed|failed &q= &sort=email|newest, with pages. */
export interface CampaignRecipient {
  email: string;
  name: string | null;
  user_id: number | null;
  status: 'pending' | 'sent' | 'skipped';
  /** Why the person was skipped. */
  reason: string | null;
  sent_at: DateTime | null;
  failed_at: DateTime | null;
  opened_at: DateTime | null;
  clicked_at: DateTime | null;
  unsubscribed_at: DateTime | null;
}
/** GET /campaigns/{id}/stats */
export interface CampaignStats {
  recipients: Record<CampaignRecipient['status'] | 'total', number>;
  skipped: { reason: string; count: number }[];
  mails: MailNumbers;
  /** By hour; hours without anything are missing. */
  timeline: { at: DateTime; opened: number; clicked: number }[];
  links: MailLink[];
}

// ── Numbers ─────────────────────────────────────────────────

/** Everything is a part of `queued`. Opens are a rough guess: some mail programs open every mail, others hide it. */
export interface MailNumbers {
  queued: number;
  delivered: number;
  failed: number;
  opened: number;
  clicked: number;
  unsubscribed: number;
  /** Orders placed within EmailRules.credit_days after the last click, and their value in rupees. */
  orders: number;
  revenue: number;
}
export interface MailLink {
  /** "/offers" for pages of the shop, else the full address. */
  url: string;
  /** Empty in campaigns. */
  step_id: string;
  clicks: number;
}

/** GET /overview: marketing mails of the last 30 days and what is going on now. */
export interface EmailOverview {
  mails: MailNumbers;
  /** People who have agreed to offers. */
  audience: number;
  /** Mails of every kind in the queue, and those given up in the last 7 days. */
  waiting: number;
  failed: number;
  people_in_flows: number;
  timeline: { date: string; delivered: number; opened: number; clicked: number }[];
  active_flows: number;
  running_campaigns: { id: number; name: string; status: CampaignStatus; scheduled_at: DateTime | null }[];
  /** false: no mail server is connected, mails are only written into a folder. Show it. */
  is_delivering: boolean;
  sender: { name: string; email: string };
  quiet_until: DateTime | null;
}

/** GET /log ?status= &kind= &q=, with pages: every mail the shop has written, those about orders and accounts too. */
export interface LoggedMail {
  id: number;
  to: string;
  name: string | null;
  subject: string;
  status: 'queued' | 'sent' | 'failed';
  attempts: number;
  /** What the mail server said last. */
  error: string | null;
  created_at: DateTime;
  sent_at: DateTime | null;
  /** shop: one of the mails under Shop mails. */
  kind: 'shop' | 'flow' | 'campaign';
  /** The flow or campaign; null for shop mails, and when it was deleted. */
  source: { id: number; name: string } | null;
  opened_at: DateTime | null;
  clicked_at: DateTime | null;
}
/** GET /log/{id} */
export interface LoggedMailDetail extends LoggedMail {
  html: string;
  /** null: the mail program makes it from the HTML. */
  text: string | null;
}

// ── Shop ────────────────────────────────────────────────────

/** GET /email/unsubscribe?token=, POST /email/unsubscribe {token} and POST /email/resubscribe {token}. */
export interface UnsubscribeState {
  /** Partly hidden: "a•••@gmail.com". null for the link of a test mail. */
  email: string | null;
  is_test: boolean;
  is_subscribed: boolean;
}
