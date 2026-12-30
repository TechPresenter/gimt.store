/**
 * Sign-in protection of the admin panel and the Security Center. All addresses begin with /api/v1.
 * Rights: the pages under "Security" and the roles need `staff`; "My profile" is for everybody who is signed in, about
 * themself alone. Times are ISO 8601 with offset, as everywhere. Secrets (two-factor secret, recovery codes) are answered
 * exactly once, by the call that makes them.
 *
 * Every answer of a staff member's own password, code or typed confirmation that is wrong is a 422 with the field in `fields`.
 */
import type { AdminMe, AdminRole, AuditEntry, Permissions } from './admin';
import type { MaintenanceNotice } from './appearance';

// ── Signing in ──────────────────────────────────────────────

/**
 * POST /admin/login {email, password} → AdminMe, or SignInStep when a second step is needed.
 * POST /admin/login/otp {email} → SignInStep with `sent_to`: a code by e-mail in place of the password. The same answer for an address that is no staff account.
 * POST /admin/login/code {ticket, code, trust_device?: boolean} → AdminMe, or after an OTP the next SignInStep when the account has an authenticator app. `code`: 6 digits of the app or from the e-mail, or a recovery code.
 * POST /admin/login/email-code {ticket} → {sent_to: "p•••@gimt.store"} (only when `methods` has "email").
 * A ticket is good for 10 minutes and 5 wrong codes, for the same browser only.
 */
export interface SignInStep {
  step: 'code';
  ticket: string;
  /** "app": authenticator app, "email": code by e-mail, "recovery": one of the saved recovery codes. */
  methods: ('app' | 'email' | 'recovery')[];
  /** For how many days this computer can skip the code; 0 = the box is not shown. */
  trust_days: number;
  /** A code is on its way to this address already, if it is a staff account. */
  sent_to?: string;
}

/** GET /admin/login/options. no_mail: there is no mail server yet. */
export interface SignInOptions {
  otp: 'ready' | 'no_mail' | 'off';
}

/** New in AdminMe (`security`). */
export interface OwnSecurity {
  two_factor: boolean;
  /**
   * Has to be done before anything else works: until then every admin address except /admin/me, /admin/logout, /admin/password,
   * /admin/session/keep and /admin/profile* answers 403 with code "setup_required".
   */
  must: 'two_factor' | 'password' | null;
  /** Signed out after this many seconds without activity. */
  idle_seconds: number;
  /** What is left of it at the moment of the answer. */
  seconds_left: number;
}

/**
 * POST /admin/session/keep → {seconds_left}. The panel sends it while somebody works (mouse, keyboard), at most once a minute.
 * Requests that the panel makes by itself (refreshing numbers) carry the header `X-GIMT-Quiet: 1` and do not count as activity.
 */
export interface SessionLeft {
  seconds_left: number;
}

// ── My profile ──────────────────────────────────────────────

/** GET /admin/profile */
export interface OwnProfile {
  name: string;
  email: string;
  phone: string | null;
  job_title: string | null;
  avatar: string | null;
  role: AdminRole;
  role_label: string;
  created_at: string;
  password_changed_at: string | null;
  /** Rule in words for the field, e.g. "At least 12 characters, not one of your last 5 passwords." */
  password_rule: string;
  password_min: number;
  two_factor: TwoFactorState;
  sessions: SignedInDevice[];
  trusted_devices: TrustedDevice[];
  notify: OwnAlerts;
}
export interface TwoFactorState {
  on: boolean;
  since: string | null;
  recovery_codes_left: number;
  /** The role has to use it, so it cannot be turned off. */
  required: boolean;
}
export interface OwnAlerts {
  /** E-mail when somebody signs in with this account on a computer that was not used before. */
  new_device: boolean;
}
export interface SignedInDevice {
  id: number;
  /** "Chrome on Windows" */
  device: string;
  ip: string | null;
  started_at: string;
  last_seen_at: string;
  is_current: boolean;
}
export interface TrustedDevice {
  id: number;
  device: string;
  ip: string | null;
  last_used_at: string;
  expires_at: string;
}
/**
 * PATCH  /admin/profile {name?, phone?, job_title?, notify?} → OwnProfile
 * POST   /admin/profile/avatar (multipart `file`: JPG, PNG or WebP, 2 MB) → OwnProfile; DELETE removes it
 * POST   /admin/profile/two-factor/start {password} → TwoFactorSetup
 * POST   /admin/profile/two-factor/confirm {code} → RecoveryCodes; ends the other sessions
 * POST   /admin/profile/two-factor/recovery-codes {password} → RecoveryCodes; the old ones stop working
 * POST   /admin/profile/two-factor/off {password, code} → OwnProfile
 * DELETE /admin/profile/sessions/{id} · DELETE /admin/profile/sessions (all but this one) → OwnProfile
 * DELETE /admin/profile/trusted-devices/{id} → OwnProfile
 * GET    /admin/profile/activity?page → AuditEntry[] of this person, meta as in every list
 */
export interface TwoFactorSetup {
  /** For typing by hand, in groups of four. */
  secret: string;
  /** otpauth://totp/… for the QR code, which the browser draws itself. */
  uri: string;
}
export interface RecoveryCodes {
  codes: string[];
}

// ── Security Center: overview ───────────────────────────────

/** GET /admin/security/overview */
export interface SecurityOverview {
  signed_in: number;
  failed_24h: number;
  open_incidents: number;
  blocked_addresses: number;
  checks: { ran_at: string | null; items: SecurityCheck[] };
  /** The last 14 days, oldest first. */
  days: { date: string; signed_in: number; failed: number }[];
}
export interface SecurityCheck {
  key: string;
  state: 'ok' | 'look' | 'failed';
  title: string;
  text: string;
  /** Page of the panel where it is put right. */
  href: string | null;
}
/**
 * POST /admin/security/checks → SecurityOverview: runs all checks now (cron does it once a day).
 * POST /admin/security/checks/accept-code {password} → SecurityOverview: the present server code is the one to compare with from now on.
 */

// ── Sign-in policy ──────────────────────────────────────────

/** GET /admin/security/policy · PUT the same without `limits`, `roles` and `mail_ready` */
export interface SecurityPolicy {
  /** Wrong passwords or codes for one account from one network before it is locked there. 3–20, default 5 */
  attempts: number;
  /** Minutes. 1–1440, default 15 */
  lock_minutes: number;
  /** Minutes without activity. 5–480, default 120 */
  idle_minutes: number;
  /** Devices signed in at once per person, the oldest is signed out; 0 = no limit. 0–50, default 5 */
  max_devices: number;
  /** Days a trusted computer skips the code; 0 = never. 0–90, default 30 */
  trust_days: number;
  /** Shortest password of staff. 10–64, default 12; existing passwords keep working. */
  password_min: number;
  /** Old passwords that cannot be used again. 0–24, default 5 */
  password_history: number;
  /** Days until a password must be changed; 0 = never. 0–730, default 0 */
  password_days: number;
  /** Block an address for an hour after 20 failed sign-ins within an hour. Default true. */
  block_address: boolean;
  /** Codes by e-mail for people without an authenticator app and as a spare way. Default false, needs a mail server. */
  email_codes: boolean;
  /** A code by e-mail in place of the password. Default true, needs a mail server; not while `email_codes` is on. */
  otp_login: boolean;
  /** Roles that must use a second step. Default none. */
  two_factor_roles: AdminRole[];
  limits: Record<'attempts' | 'lock_minutes' | 'idle_minutes' | 'max_devices' | 'trust_days' | 'password_min' | 'password_history' | 'password_days', [min: number, max: number]>;
  roles: { key: AdminRole; label: string }[];
  mail_ready: boolean;
}

// ── People, history, sessions ───────────────────────────────

/** GET /admin/security/users */
export interface SecurityUsers {
  locked: { id: number; user_id: number | null; email: string; ip: string | null; until: string }[];
  people: SecurityPerson[];
}
export interface SecurityPerson {
  id: number;
  name: string;
  email: string;
  role_label: string;
  status: 'active' | 'blocked';
  two_factor: boolean;
  /** Has to use it by the policy but has not set it up yet. */
  two_factor_missing: boolean;
  password_changed_at: string | null;
  must_change_password: boolean;
  last_login_at: string | null;
  sessions: number;
  is_self: boolean;
}
/**
 * DELETE /admin/security/locks/{id} → SecurityUsers: lets the person try again.
 * POST /admin/security/users/{id}/reset-two-factor {password} → SecurityUsers: for a lost phone; the password is that of whoever does it.
 * POST /admin/security/users/{id}/require-password → SecurityUsers: new password at the next sign-in, which happens at once.
 * POST /admin/security/users/{id}/sign-out → SecurityUsers
 */

/** GET /admin/security/history?q&result&user&from&to&page&per_page (&format=csv) → SignInEntry[], meta as in every list */
export interface SignInEntry {
  id: number;
  /** Name of the account, or null for an address that has none. */
  user: string | null;
  email: string;
  result: 'ok' | 'failed' | 'blocked';
  /** In words: "Wrong password", "Wrong code", "Account locked", "Address blocked", "Not on the allow list", "Lockdown" … */
  reason: string | null;
  /** How the second step was done; otp: no password, only a code by e-mail. */
  second_step: 'app' | 'email' | 'recovery' | 'trusted' | 'otp' | null;
  device: string;
  ip: string | null;
  created_at: string;
}

/** GET /admin/security/sessions → all staff devices signed in now · DELETE /admin/security/sessions/{id} */
export interface StaffSession extends SignedInDevice {
  user_id: number;
  user: string;
  role_label: string;
}

// ── IP rules ────────────────────────────────────────────────

/** GET /admin/security/addresses */
export interface AddressRules {
  /** The address this request came from. */
  own: string;
  allow_only: boolean;
  rules: AddressRule[];
}
export interface AddressRule {
  id: number;
  type: 'block' | 'allow';
  /** 203.0.113.7, 203.0.113.0/24 or an IPv6 address or range */
  range: string;
  note: string | null;
  /** null = until removed */
  expires_at: string | null;
  /** Added by itself after too many failed sign-ins. */
  is_automatic: boolean;
  added_by: string | null;
  created_at: string;
}
/**
 * POST   /admin/security/addresses {type, range, note?, hours: 1 | 24 | 168 | null} → AddressRules. A rule that would shut out `own` is a 422.
 * DELETE /admin/security/addresses/{id} → AddressRules. The last rule that lets `own` in cannot be removed while allow_only is on.
 * PUT    /admin/security/addresses/allow-only {on} → AddressRules. Needs an allow rule without an end that fits `own`; otherwise a 409 says so.
 * Blocked by a person: no admin address and no POST of the shop. Blocked automatically, and allow_only: only the admin panel.
 */

// ── Incidents ───────────────────────────────────────────────

/** GET /admin/security/incidents?state=open|resolved&page → SecurityIncident[] */
export interface SecurityIncident {
  id: number;
  /** account_locked, address_blocked, guessing, two_factor_reset, check_failed, backup_failed, restore, lockdown, sign_out, manual … */
  kind: string;
  severity: 'low' | 'medium' | 'high';
  title: string;
  text: string | null;
  /** The same thing again raises this instead of a new entry. */
  times: number;
  state: 'open' | 'resolved';
  note: string | null;
  reported_by: string | null;
  resolved_by: string | null;
  created_at: string;
  last_at: string;
  resolved_at: string | null;
}
/**
 * POST /admin/security/incidents {title, text?, severity} → SecurityIncident
 * PATCH /admin/security/incidents/{id} {state?, note?} → SecurityIncident
 * GET · PUT /admin/security/alerts → SecurityAlerts
 */
export interface SecurityAlerts {
  /** Incidents from this severity on go to the bell of Super Admins and by e-mail to `emails`. */
  from: 'low' | 'medium' | 'high' | 'never';
  /** Empty = all active Super Admins. */
  emails: string[];
  mail_ready: boolean;
}

// ── Backups ─────────────────────────────────────────────────

/** GET /admin/security/backups */
export interface Backups {
  items: Backup[];
  /** Every so many days (0 = off, at most 30); keep the newest (1–60). */
  schedule: { every_days: number; keep: number };
  /** Last run of cron; null = never. */
  cron_at: string | null;
  /** Free room on the disk (null = the server cannot know it) and size of the database now, bytes. */
  free: number | null;
  database: number;
}
export interface Backup {
  id: number;
  created_at: string;
  size: number;
  tables: number;
  rows: number;
  /** "Schedule", the name of a person, or "Before a restore" */
  by: string;
  /** Read back completely, and every table and count was right. */
  checked_at: string | null;
  state: 'ready' | 'working' | 'failed';
  error: string | null;
}
/**
 * POST   /admin/security/backups → Backups: makes one now and checks it.
 * POST   /admin/security/backups/{id}/check → Backups
 * GET    /admin/security/backups/{id}/download → the encrypted file
 * PUT    /admin/security/backups/schedule {every_days, keep, password?} → Backups; the password when fewer are kept than before
 * DELETE /admin/security/backups/{id} {password} → Backups
 * POST   /admin/security/backups/{id}/restore {password, confirm: "RESTORE"} → {restored_at}; Super Admin. Makes a backup of the present
 *        state first, closes the shop meanwhile, and ends every session except this one.
 */

// ── Connections and site control ────────────────────────────

/** GET /admin/security/connections: what protects the shop from outside or carries alerts. */
export interface SecurityConnection {
  key: 'email' | 'whatsapp' | 'https' | 'cloudflare' | 'virus_scanner';
  title: string;
  text: string;
  state: 'on' | 'off' | 'problem';
  href: string | null;
}

/** A switch of Appearance › Website features. PUT /admin/features {changes, confirm} changes it, here as there. */
export interface SiteSwitch {
  key: 'shop_open' | 'buying' | 'sign_in' | 'registration' | 'online_payment' | 'cod';
  label: string;
  /** What visitors no longer see or can do while it is off. */
  when_off: string;
  on: boolean;
  /** What is at stake right now, e.g. "3 customers are signed in now". */
  affects: string | null;
  /** Why this person may not switch it. */
  locked: string | null;
  /** Name of a switch it needs that is off: until that one is on again, this one does nothing, even when it is on. */
  blocked_by: string | null;
}
/** GET /admin/security/emergency: the page "Site control". */
export interface EmergencyState {
  lockdown: { on: boolean; since: string | null; by: string | null };
  /** Maintenance mode: the opposite of the switch "shop_open". */
  shop_closed: boolean;
  /** Always all of them, in the order of SiteSwitch['key']. */
  switches: SiteSwitch[];
  /** What visitors read while the shop is closed. Changed with PUT /admin/features {maintenance}, Super Admins only. */
  notice: MaintenanceNotice;
  /** Devices that are signed in now, `staff` without the one of this request. */
  signed_in: { customers: number; staff: number };
}
/**
 * POST /admin/security/emergency/lockdown {on: true, password} | {on: false} → EmergencyState. On: everybody except Super Admins is
 * signed out and cannot sign in. The shop stays open.
 * POST /admin/security/emergency/sign-out {who: 'customers' | 'staff', password} → EmergencyState; Super Admins only. 'customers': everybody
 * who is signed in to the shop. 'staff': the whole team on all devices except this one. They can sign in again at once; computers that
 * skip the second step still do.
 */

// ── Roles ───────────────────────────────────────────────────

/** GET /admin/roles → StaffRole[] */
export interface StaffRole {
  key: AdminRole;
  label: string;
  permissions: Permissions;
  people: number;
  /** super_admin: always everything. */
  is_fixed: boolean;
  /** Made in this shop; may be deleted when nobody has it. */
  is_own: boolean;
  /** Differs from the original rights. */
  is_changed: boolean;
}
/**
 * POST /admin/roles {label, permissions} → StaffRole[] · PUT /admin/roles/{key} {label?, permissions} → StaffRole[] ·
 * DELETE /admin/roles/{key} → StaffRole[] (own roles) · POST /admin/roles/{key}/reset → StaffRole[] (original rights)
 * Nobody can give or take away rights that they do not have themself, nor change their own role.
 */

// ── Audit log ───────────────────────────────────────────────

/** GET /admin/audit?q&module&action&user&from&to&page&per_page (&format=csv) → AuditDetail[], meta: TableMeta plus AuditMeta */
export interface AuditDetail extends AuditEntry {
  /** Old and new value of every changed field, as text; secrets are never stored. */
  changes: { field: string; from: string | null; to: string | null }[];
}
export interface AuditMeta {
  modules: string[];
  actions: string[];
  /** Every entry is sealed with the one before it, so that later changes show. */
  seal: { state: 'intact' | 'broken' | 'none'; entries: number; broken_at: string | null };
}

export type SignInAnswer = AdminMe | SignInStep;
