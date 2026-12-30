import type { Background, DeviceSet, Hex, ImageUrl } from './design';

/**
 * Contract of the Appearance section (docs/APPEARANCE.md): the settings that live beside the design document of design.ts,
 * which are feature switches, custom scripts and the look of the admin panel.
 */

// ── Feature switches (backend/config/features.php) ──────────
export type FeatureKey = string;
export interface Feature {
  key: FeatureKey;
  label: string;
  /** What visitors no longer see or can do while it is off. */
  when_off: string;
  icon: string;
  on: boolean;
  /** null: the switch covers the whole shop, not single devices. */
  devices: DeviceSet | null;
  /** Asks before switching off, with `when_off` and `affects`. */
  critical: boolean;
  /** Switched off with this one / needs this one. */
  requires: FeatureKey[];
  /** Live numbers that show what is at stake, e.g. "12 open orders", "3 customers have it in use". */
  affects: string | null;
  /** The switch is kept elsewhere (e.g. cash on delivery in the payment settings) and works on that same value. */
  managed_in: { label: string; href: string } | null;
  /** Why this person cannot use the switch, e.g. "Only a Super Admin can switch this." */
  locked: string | null;
  changed_at: string | null;
  changed_by: string | null;
}
export interface FeatureGroup {
  key: string;
  label: string;
  icon: string;
  features: Feature[];
}
/** What visitors read while the shop is closed. */
export interface MaintenanceNotice {
  title: string;
  text: string;
  /** Shown as "back by …"; the shop does not open by itself. */
  until: string | null;
}
/**
 * GET /admin/features. PUT /admin/features {changes?: {[key]: {on?, devices?}}, confirm?: FeatureKey[], maintenance?: MaintenanceNotice}
 * answers the same. "confirm" names the critical switches of "changes" that go off.
 */
export interface FeatureCenter {
  groups: FeatureGroup[];
  presets: { key: string; label: string; description: string; changes: Record<FeatureKey, boolean> }[];
  maintenance: MaintenanceNotice;
  can_edit: boolean;
}
/** GET /admin/features/history; POST /admin/features/history/{id}/undo */
export interface FeatureChange {
  id: number;
  changes: { key: FeatureKey; label: string; from: boolean; to: boolean; devices?: { from: DeviceSet; to: DeviceSet } }[];
  changed_at: string;
  changed_by: string | null;
  can_undo: boolean;
}
/**
 * SiteBootstrap.features: false or a DeviceSet for everything that is not simply on; keys that are on everywhere are left out.
 * A key that starts with "/" is the address of a category that visitors do not get to see, always with false.
 */
export type SiteFeatures = Record<FeatureKey, false | DeviceSet>;

// ── Custom scripts (Super Admin only) ───────────────────────
export interface CustomScript {
  id: number;
  name: string;
  active: boolean;
  /** Code without <script> tags, or the https address of a script. */
  kind: 'inline' | 'file';
  code: string;
  place: 'head' | 'body';
  /** Runs only after the visitor has agreed to this group; "necessary" always. */
  consent: 'necessary' | 'analytics' | 'marketing';
  show_on: string[];
  hide_on: string[];
  /** Addresses this script may load from or send to; they extend the shop's content security policy. */
  hosts: string[];
  updated_at: string;
  updated_by: string | null;
}

// ── Look of the admin panel ─────────────────────────────────
/** GET /admin/look (everybody in the panel), PUT /admin/look (Super Admin). The built-in values are the original design. */
export interface AdminLook {
  brand: Hex;
  accent: Hex;
  page: Hex;
  sidebar: { style: 'gradient' | 'solid' | 'light' | 'image'; from: Hex; to: Hex; text: Hex; image: ImageUrl | null; width: 'narrow' | 'designed' | 'wide'; show_card: boolean };
  topbar: 'white' | 'brand' | 'glass';
  card: { radius: number; shadow: 'none' | 'soft' | 'strong'; border: boolean };
  button: { style: 'gradient' | 'solid'; radius: number };
  fonts: { heading: string; body: string; scale: number };
  density: 'compact' | 'designed' | 'roomy';
  charts: Hex[];
  motion: boolean;
  logo: ImageUrl | null;
  login: { title: string; text: string; image: ImageUrl | null; background: Background };
  /** Order and visibility of the dashboard's cards; new cards of later versions are added at the end. */
  dashboard: { key: string; show: boolean; width: 'third' | 'half' | 'two_thirds' | 'full' }[];
}
/** PUT /admin/look/mine: a person's own choice on top; null = as set for everybody. */
export interface MyAdminLook {
  density: AdminLook['density'] | null;
  sidebar_collapsed: boolean;
}
export interface AdminLookState {
  look: AdminLook;
  standard: AdminLook;
  presets: { key: string; label: string; look: AdminLook }[];
  mine: MyAdminLook;
  can_edit: boolean;
  history: { id: number; saved_at: string; saved_by: string | null }[];
}
