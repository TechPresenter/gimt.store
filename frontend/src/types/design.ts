import type { BlogPostCard, Brand, CategoryNode, Deal, ProductCard, PublicCoupon, Review, Term } from './api';

/**
 * Everything the visual editor (/admin/design) can change, stored as one JSON document with a draft and published versions.
 * backend/config/design.php describes the same fields for validation and for the editor's forms. Contract: docs/STUDIO.md.
 */

/** "#rrggbb" or "#rrggbbaa". */
export type Hex = string;
/** Root-relative (/media/…, /images/…) picture address. */
export type ImageUrl = string;
/** Name of an icon in lib/design/icons.ts, or an ImageUrl. */
export type IconRef = string;
/** Local date and time in India: "2026-12-31T23:59". */
export type LocalTime = string;
export type Device = 'desktop' | 'tablet' | 'phone';
/** Phone: below 768 px, tablet: 768 to 1023 px, desktop: from 1024 px. */
export type DeviceSet = 'all' | 'desktop' | 'tablet' | 'phone' | 'desktop_tablet' | 'desktop_phone' | 'tablet_phone';
export type PerDevice<T> = Record<Device, T>;
/**
 * Words in braces inside texts and links, such as "Support: {support_phone}" with "tel:{support_phone}". The storefront fills
 * them in from the settings, after translating. Amounts are written "₹499". {app_url} is the Play Store, else the App Store,
 * else "#get-app"; {whatsapp_url} is a chat with the number from the settings, else "/contact".
 */
export type DesignToken = 'store_name' | 'legal_line' | 'support_phone' | 'support_email' | 'support_hours' | 'free_shipping_above' | 'year' | 'app_url' | 'whatsapp_url';

export interface LinkButton {
  label: string;
  /** Every link of the document: "/path", "#anchor", "https://…", "mailto:…", "tel:…", {app_url} or {whatsapp_url}. */
  url: string;
}

/**
 * An empty colour (null) of a chosen type is the designed colour of that place and follows the theme: the soft tint behind
 * a section, the darkest brand colours in the top bar and the footer, dark ones in an announcement bar.
 */
export interface Background {
  type: 'none' | 'color' | 'gradient' | 'image';
  color: Hex | null;
  from: Hex | null;
  to: Hex | null;
  /** Degrees, 0–360. */
  angle: number;
  image: ImageUrl | null;
  /** Colour over the picture and its strength in percent. */
  overlay: Hex | null;
  overlay_opacity: number;
}

// ── Theme ───────────────────────────────────────────────────
export type Entrance = 'none' | 'fade' | 'rise' | 'zoom' | 'slide-left' | 'slide-right';

export interface Palette {
  /** The other steps (50–950) are derived from it. */
  brand: Hex;
  accent: Hex;
  heading: Hex;
  text: Hex;
  sale: Hex;
  success: Hex;
  star: Hex;
  /** Light tint behind every second section. */
  soft: Hex;
  line: Hex;
  /** Behind everything. */
  page: Hex;
  /** Cards, menus, fields, windows. */
  surface: Hex;
}

export interface ThemeDesign {
  colors: Palette;
  button: { style: 'gradient' | 'solid' | 'outline'; from: Hex; to: Hex; text: Hex; radius: number };
  cart: CartButtonDesign;
  /** Slugs from public/fonts/catalog.json. */
  fonts: {
    heading: string;
    body: string;
    heading_weight: 500 | 600 | 700 | 800 | 900;
    /** Percent of the designed size, 85–125. */
    heading_scale: number;
    body_scale: number;
    /** Hundredths of an em, -5 to 5. */
    heading_spacing: number;
  };
  card: {
    radius: number;
    shadow: 'none' | 'soft' | 'strong';
    border: boolean;
    show_author: boolean;
    show_rating: boolean;
    show_discount: boolean;
    show_wishlist: boolean;
    button: 'icon' | 'full' | 'hover';
  };
  motion: {
    level: 'none' | 'subtle' | 'lively';
    entrance: Entrance;
    /** Milliseconds, 150–1200. */
    duration: number;
    card_hover: 'none' | 'lift' | 'zoom' | 'glow';
    button_hover: 'none' | 'lift' | 'shine' | 'pulse';
  };
  layout: LayoutDesign;
  elements: ElementsDesign;
}

/** theme.cart: the button that puts a product into the cart. Its place on product cards is card.button. */
export interface CartButtonDesign {
  /** "sweep": an outline that fills with colour under the mouse; "split": the icon on a darker ground. */
  style: 'designed' | 'solid' | 'gradient' | 'outline' | 'sweep' | 'soft' | 'raised' | 'split' | 'glow' | 'text';
  /** null: the colour of the other buttons. */
  from: Hex | null;
  /** null: goes with the first. */
  to: Hex | null;
  /** null: white or dark, whichever is easier to read. */
  text: Hex | null;
  shape: 'designed' | 'square' | 'soft' | 'pill';
  icon: 'cart' | 'bag' | 'basket' | 'plus' | 'none';
  /** null: "Add to cart" in the language of the visitor. */
  label: string | null;
  /** Only where the button stands alone, not on product cards. */
  attention: 'none' | 'shine' | 'pulse' | 'wiggle';
  after: 'message' | 'tick' | 'stepper' | 'drawer';
}

/** theme.layout */
export interface LayoutDesign {
  /** Width of the content in pixels, 1080–1760. */
  width: number;
  /** Space at the left and right edge of the window. */
  gutter: PerDevice<number>;
  /** Percent of the designed distance between sections, 40–200. */
  spacing: PerDevice<number>;
  /** Percent of the designed text sizes, 85–125, on top of theme.fonts. */
  heading: PerDevice<number>;
  body: PerDevice<number>;
  /** Product lists: cards per row, and where the filters are on desktop. */
  listing: { columns: PerDevice<number>; filters: 'left' | 'right' | 'drawer'; card: 'grid' | 'list' };
  product: { gallery: 'left' | 'below'; details: 'tabs' | 'accordion' | 'open'; sticky_buy_box: boolean };
  /** "stacked": logo above a centred menu; "compact": one row with the menu behind a button. */
  header: 'designed' | 'stacked' | 'compact';
}

/** theme.elements */
export interface ElementsDesign {
  field: { radius: number; height: 'compact' | 'designed' | 'tall'; style: 'outline' | 'filled' };
  badge: { radius: number; style: 'soft' | 'solid' | 'outline' };
  icon: { stroke: number };
  /** Percent of the designed shadows, 0–200, and of the designed line widths. */
  shadow: number;
  line_width: 1 | 2;
  heading_mark: 'designed' | 'line' | 'none';
  link_underline: 'hover' | 'always';
  /** Colour of the browser's own parts: selection and scroll bars. */
  scrollbar: 'browser' | 'brand';
}

// ── Header, footer, floating elements ───────────────────────
export interface MenuItem {
  id: string;
  label: string;
  url: string;
  icon: IconRef | null;
  /** "category": opens the panel of that category; "exams": the exam panel; "link": a plain link. */
  kind: 'link' | 'category' | 'exams';
  slug: string | null;
  /** Small coloured label such as "New". */
  badge: string | null;
  highlight: boolean;
  /** Not in the menu of visitors. */
  hidden: boolean;
}

export interface HeaderDesign {
  logo: ImageUrl;
  /** Pixels at desktop width; phones use 75 %. */
  logo_height: number;
  /** null: the original files. */
  favicon: ImageUrl | null;
  share_image: ImageUrl | null;
  topbar: { show: boolean; items: { id: string; icon: IconRef | null; text: string; url: string | null }[]; background: Background; text: Hex; show_language: boolean; show_currency: boolean };
  search: { placeholder: string; popular: string[] };
  links: { track: boolean; wishlist: boolean; cart: boolean; account: boolean };
  background: Hex;
  text: Hex;
  menu: { background: Background; text: Hex; show_all_categories: boolean; items: MenuItem[]; button: { label: string; url: string; icon: IconRef | null } | null };
}

export interface FooterLink {
  id: string;
  label: string;
  url: string;
  icon: IconRef | null;
}
export type FooterColumn = { id: string; title: string } & (
  | { type: 'about'; logo: ImageUrl; text: string; points: string[]; image: ImageUrl | null }
  | { type: 'links'; links: FooterLink[] }
  | { type: 'categories' }
  | { type: 'exams' }
  | { type: 'newsletter'; text: string; button: string; show_social: boolean }
);
export interface FooterDesign {
  background: Background;
  text: Hex;
  /** null: from the theme. */
  accent: Hex | null;
  trust: { show: boolean; background: Background; items: { id: string; icon: IconRef; title: string; text: string }[] };
  columns: FooterColumn[];
  contact: { show: boolean };
  apps: { show: boolean; title: string };
  secure: { show: boolean; items: { id: string; icon: IconRef; title: string; text: string }[] };
  payments: { show: boolean; title: string; images: { id: string; image: ImageUrl; label: string }[] };
  /** "{copyright} – {legal}" in one line, the store name in bold. */
  copyright: string;
  legal: string;
}

/** Shared by floating items and bars. Every condition has to be met. */
export interface ShowRules {
  devices: DeviceSet;
  /** Path prefixes as in Popup.show_on. */
  show_on: string[];
  hide_on: string[];
  audience: 'all' | 'new' | 'returning' | 'guest' | 'customer';
  /** Seconds after opening the page, and percent scrolled. */
  after_seconds: number;
  after_percent: number;
  /** Days 1 (Monday) to 7 and times in India, e.g. only while support answers; null = always. */
  hours: { days: number[]; from: string; to: string } | null;
  starts_at: LocalTime | null;
  ends_at: LocalTime | null;
}

export type FloatCorner = 'top-left' | 'top-right' | 'middle-left' | 'middle-right' | 'bottom-left' | 'bottom-right' | 'bottom-center';
export interface FloatingItem {
  id: string;
  /** For the staff. */
  name: string;
  active: boolean;
  /** whatsapp, call and mail use the numbers of the settings unless `url` is filled; "group" opens its items; "social" shows them all. */
  kind: 'whatsapp' | 'call' | 'mail' | 'link' | 'cart' | 'back_to_top' | 'group' | 'social';
  label: string;
  /** Phones below 640 px show only the icon. */
  show_label: 'always' | 'hover' | 'never';
  icon: IconRef | null;
  url: string | null;
  /** whatsapp: first message, may hold {page_title} and {page_url}. */
  message: string | null;
  items: { id: string; icon: IconRef; label: string; url: string; color: Hex | null }[];
  /**
   * Items in the same corner are stacked in document order, the first one on top; its x and y move the whole stack. y counts
   * from the button row at the bottom edge where there is one, in the middle corners from the middle of the window.
   */
  place: PerDevice<{ corner: FloatCorner; x: number; y: number }>;
  size: 'small' | 'medium' | 'large';
  shape: 'round' | 'rounded' | 'pill';
  background: Hex | null;
  color: Hex | null;
  effect: 'none' | 'pulse' | 'bounce' | 'ring';
  rules: ShowRules;
}

export interface AnnouncementBar {
  id: string;
  name: string;
  active: boolean;
  position: 'top' | 'bottom';
  sticky: boolean;
  /** More than one text: they take turns, or run through. */
  texts: { id: string; icon: IconRef | null; text: string; url: string | null }[];
  change: 'fade' | 'slide' | 'run';
  seconds: number;
  cta: LinkButton | null;
  coupon_code: string | null;
  countdown_to: LocalTime | null;
  background: Background;
  text_color: Hex;
  closable: boolean;
  /** Days until it returns after closing. */
  every_days: number;
  rules: ShowRules;
}

export interface FloatingDesign {
  items: FloatingItem[];
  bars: AnnouncementBar[];
  sticky: {
    /** "up": returns when the visitor scrolls up. */
    header: PerDevice<'no' | 'always' | 'up'>;
    /** Product page: bar with price and button once the real button is out of sight. */
    add_to_cart: DeviceSet | 'none';
    /** Row of buttons at the bottom edge of phones and tablets. */
    tabs: { show: DeviceSet | 'none'; items: { id: string; icon: IconRef; label: string; url: string; badge: 'cart' | 'wishlist' | null }[] };
  };
}

/**
 * Checked on the server; loaded only by the pages of the shop and by the preview. A draft may hold unfinished CSS, so each
 * part belongs in a <style> element of its own, the parts for one device with a `media` attribute.
 */
export type CustomCss = Record<'all' | Device, string>;

// ── Popups ──────────────────────────────────────────────────
export interface Popup {
  id: string;
  name: string;
  active: boolean;
  layout: 'modal' | 'slide-in' | 'bar' | 'fullscreen';
  position: 'center' | 'bottom-left' | 'bottom-right' | 'top' | 'bottom';
  image: ImageUrl | null;
  image_side: 'left' | 'right' | 'top' | 'background';
  eyebrow: string | null;
  title: string;
  text: string | null;
  coupon_code: string | null;
  form: 'none' | 'email' | 'email_name';
  form_button: string;
  success_text: string;
  cta: LinkButton | null;
  countdown_to: LocalTime | null;
  background: Background;
  text_color: Hex;
  accent: Hex;
  entrance: Entrance;
  /** selector: "#my-offer"; a click on any link to that anchor, or on the element with that id, opens the popup. */
  trigger: { type: 'delay' | 'scroll' | 'exit' | 'click'; seconds: number; percent: number; selector: string | null };
  /** Path prefixes, e.g. "/", "/category/"; "/" alone means the homepage only. Empty: every page. */
  show_on: string[];
  hide_on: string[];
  audience: 'all' | 'new' | 'returning' | 'guest' | 'customer';
  devices: DeviceSet;
  /** Days before it is shown again after closing; 0 = every visit. After submitting it never returns. */
  every_days: number;
  starts_at: LocalTime | null;
  ends_at: LocalTime | null;
}

// ── Sections ────────────────────────────────────────────────
export interface SectionStyle {
  background: Background;
  heading_color: Hex | null;
  text_color: Hex | null;
  /** Pixels at desktop width, 0–200; null = as designed. Phones use 70 %. */
  padding_top: number | null;
  padding_bottom: number | null;
  margin_top: number | null;
  width: 'contained' | 'full';
  align: 'left' | 'center' | null;
  /** Percent of the designed size. */
  heading_scale: number;
  /** null: as set in the theme. */
  entrance: Entrance | null;
  /** null: as on the larger device. */
  tablet: SectionOverride | null;
  phone: SectionOverride | null;
}

/** Every null follows the larger device. */
export interface SectionOverride {
  padding_top: number | null;
  padding_bottom: number | null;
  heading_scale: number | null;
  align: 'left' | 'center' | null;
  columns: 1 | 2 | 3 | 4 | null;
  /** Place on this device when it differs, 1 = first. */
  order: number | null;
}

interface SectionBase {
  /** Stable, unique in the document: lowercase letters, numbers and hyphens. */
  id: string;
  /** Name in the editor's list; null = the name of the type. */
  name: string | null;
  hidden: boolean;
  devices: DeviceSet;
  starts_at: LocalTime | null;
  ends_at: LocalTime | null;
  style: SectionStyle;
}

/** The six designed looks: they supply colours and artwork wherever a banner leaves them empty. */
export type BannerLook = 'student' | 'exam' | 'ebooks' | 'school' | 'stem' | 'institution';
export type Tint = 'pink' | 'lilac' | 'mint' | 'blue' | 'peach' | 'violet';

export interface BannerItem {
  id: string;
  look: BannerLook;
  eyebrow: string | null;
  title: string;
  /** Part of the title in the highlight colour. */
  highlight: string | null;
  subtitle: string | null;
  bullets: string[];
  badge: string | null;
  /** Small picture next to the title of promo cards; null = none. */
  icon: IconRef | null;
  cta: LinkButton | null;
  cta2: LinkButton | null;
  /** null = artwork of the look. */
  image: ImageUrl | null;
  side_image: ImageUrl | null;
  /** null = colours of the look. */
  background: Background | null;
  title_color: Hex | null;
  text_color: Hex | null;
  highlight_color: Hex | null;
  /** Floating cards of the hero, up to six: three left, three right of the picture; [] = none. */
  chips: { id: string; label: string; text: string; url: string; icon: IconRef; tint: Tint }[];
  hidden: boolean;
  starts_at: LocalTime | null;
  ends_at: LocalTime | null;
}

export interface Tile {
  id: string;
  label: string;
  text: string | null;
  url: string;
  image: ImageUrl | null;
  icon: IconRef | null;
  tint: Hex | null;
}

export interface ProductSource {
  type: 'collection' | 'category' | 'exam' | 'class' | 'brand' | 'bestsellers' | 'new' | 'trending' | 'combos' | 'discount' | 'manual';
  /** Slug for collection, category, exam, class and brand. */
  slug: string | null;
  /** Up to 24 product ids in display order for "manual"; all of them are shown, whatever the limit. */
  ids: number[];
  sort: 'default' | 'newest' | 'price_asc' | 'price_desc' | 'rating' | 'discount';
  limit: number;
}

interface Heading {
  title: string;
  subtitle: string | null;
  icon: IconRef | null;
}

export interface SectionSettings {
  // The sections of the original design
  hero: { slides: BannerItem[]; autoplay_seconds: number; transition: 'slide' | 'fade' | 'zoom'; height: 'compact' | 'designed' | 'tall'; show_arrows: boolean; show_dots: boolean; float_chips: boolean };
  category_strip: { tiles: Tile[]; shape: 'card' | 'circle' };
  promo_cards: { banners: BannerItem[]; columns: 2 | 3 | 4 };
  books_by_exam: Heading & { view_all: LinkButton | null; limit: number };
  bestsellers: Heading & { tabs: { id: string; label: string; source: ProductSource }[]; show_deal: boolean; view_all: LinkButton | null };
  shop_by_category: Heading & { source: 'catalog' | 'custom'; tiles: Tile[] };
  shop_by_goal: Heading & { show_classes: boolean; show_courses: boolean; show_exams: boolean };
  exam_banner: { banner: BannerItem };
  trio_banners: { banners: BannerItem[]; columns: 2 | 3 };
  products: Heading & { source: ProductSource; view_all: LinkButton | null; layout: 'rail' | 'grid'; columns: 4 | 5 | 6; autoplay: boolean };
  brands: Heading & { limit: number; style: 'card' | 'plain' | 'marquee' };
  offers: Heading & { limit: number; view_all: LinkButton | null };
  recently_viewed: Heading;
  reviews: Heading & { limit: number; layout: 'rail' | 'grid' };
  trust_bar: { items: { id: string; icon: IconRef; title: string; text: string }[] };
  // Sections an editor can add
  image_banner: { image: ImageUrl | null; mobile_image: ImageUrl | null; alt: string; url: string | null; height: number; title: string | null; text: string | null; cta: LinkButton | null; content_position: 'left' | 'center' | 'right'; parallax: boolean };
  image_text: Heading & { text: string; image: ImageUrl | null; image_side: 'left' | 'right'; bullets: string[]; cta: LinkButton | null; cta2: LinkButton | null };
  /** `html` passes the server's sanitiser. */
  rich_text: { html: string; max_width: number };
  features: Heading & { items: { id: string; icon: IconRef; title: string; text: string; url: string | null }[]; columns: 2 | 3 | 4 | 6; style: 'card' | 'plain' };
  stats: Heading & { items: { id: string; value: string; label: string; icon: IconRef | null }[]; count_up: boolean };
  countdown: Heading & { ends_at: LocalTime; cta: LinkButton | null; hide_when_over: boolean };
  video: Heading & { url: string; poster: ImageUrl | null };
  gallery: Heading & { images: { id: string; image: ImageUrl; alt: string; url: string | null }[]; columns: 2 | 3 | 4 | 5; ratio: 'square' | 'landscape' | 'portrait' };
  testimonials: Heading & { items: { id: string; name: string; role: string | null; text: string; rating: number; image: ImageUrl | null }[] };
  faq: Heading & { items: { id: string; question: string; answer: string }[] };
  newsletter: Heading & { button: string; success_text: string };
  marquee: { items: { id: string; icon: IconRef | null; text: string; url: string | null }[]; seconds: number };
  blog_posts: Heading & { limit: number; view_all: LinkButton | null };
  buttons: { buttons: (LinkButton & { id: string; style: 'primary' | 'secondary' | 'outline' })[] };
  spacer: { height: number; line: boolean };
}
export type SectionType = keyof SectionSettings;
export type Section = { [T in SectionType]: SectionBase & { type: T; settings: SectionSettings[T] } }[SectionType];

/** What the server looks up for a section; only the keys its type needs. */
export interface SectionData {
  products?: ProductCard[];
  /** bestsellers: products per tab id. The shop leaves out tabs without products. */
  tabs?: Record<string, ProductCard[]>;
  deal?: Deal | null;
  categories?: CategoryNode[];
  classes?: Term[];
  courses?: Term[];
  exams?: Term[];
  brands?: Brand[];
  coupons?: PublicCoupon[];
  reviews?: Review[];
  posts?: BlogPostCard[];
}
export type ResolvedSection = Section & { data: SectionData };

type WithoutId<T> = T extends unknown ? Omit<T, 'id'> : never;
/** A section or footer column before it gets its id. */
export type NewSection = WithoutId<Section>;
export type NewFooterColumn = WithoutId<FooterColumn>;

export interface LandingPage {
  id: string;
  /** Address: /p/{slug} */
  slug: string;
  title: string;
  seo_title: string | null;
  seo_description: string | null;
  og_image: ImageUrl | null;
  noindex: boolean;
  active: boolean;
  sections: Section[];
}

// ── The document ────────────────────────────────────────────
export interface DesignDoc {
  /** Older documents are brought up to date by the server (Support\Design\Upgrade). */
  schema: 2;
  theme: ThemeDesign;
  header: HeaderDesign;
  footer: FooterDesign;
  floating: FloatingDesign;
  home: { sections: Section[] };
  /** Top of the /offers page. */
  offers: { title: string; subtitle: string | null; banners: BannerItem[] };
  pages: LandingPage[];
  popups: Popup[];
  css: CustomCss;
  /** Hindi by English text; texts without an entry use the built-in dictionary or stay English. */
  hi: Record<string, string>;
}

/**
 * SiteBootstrap.design: the published document without page contents; popups, floating items and bars only while active, in
 * their dates and with a coupon that works. Their names and those of sections are for the staff, so visitors get them empty.
 */
export type SiteDesign = Pick<DesignDoc, 'theme' | 'header' | 'footer' | 'floating' | 'popups' | 'css' | 'hi'>;
/** GET /home */
export interface HomeData {
  sections: ResolvedSection[];
}
/** GET /offers: the banners join what the endpoint already returns. GET /landing/{slug}: */
export type LandingPageData = Omit<LandingPage, 'sections'> & { sections: ResolvedSection[] };

// ── Editor (admin API) ──────────────────────────────────────
/** POST /admin/design/reset {part, revision?}: back to the original design. Pages, popups and Hindi texts always stay. */
export type DesignPart = 'theme' | 'header' | 'footer' | 'floating' | 'home' | 'offers' | 'css' | 'all';
export type FieldType =
  | 'text' | 'textarea' | 'html' | 'number' | 'range' | 'toggle' | 'select' | 'color' | 'image' | 'icon' | 'url' | 'datetime' | 'font' | 'background' | 'link_button' | 'product_source' | 'strings' | 'list' | 'group' | 'coupon' | 'html_id' | 'days' | 'time';

export interface FieldSchema {
  key: string;
  type: FieldType;
  label: string;
  help?: string;
  /** Tab of the inspector; "content" when it is missing. */
  tab?: 'content' | 'style' | 'behaviour';
  /** May be empty in the draft, not when publishing. */
  required?: boolean;
  nullable?: boolean;
  /** Characters of a text, value of a number, entries of a list or of strings. */
  max?: number;
  min?: number;
  step?: number;
  unit?: string;
  options?: { value: string | number; label: string }[];
  /** list and group */
  fields?: FieldSchema[];
  /** group with the fields desktop, tablet and phone: one setting with a value for each. */
  per_device?: true;
  /** list: field shown as the row's title. */
  title_key?: string;
  /** Value of a new row of a list, or of a group that was null. */
  new_item?: Record<string, unknown>;
  /** Shown only while another field of the same object has one of these values. */
  when?: { key: string; in: (string | number | boolean)[] };
}
export interface SectionSchema {
  type: SectionType;
  label: string;
  description: string;
  /** Name of a lucide icon; some are not in lib/design/icons.ts, which holds the icons for the shop. */
  icon: string;
  group: 'Banners' | 'Products' | 'Categories' | 'Content' | 'Marketing' | 'Layout';
  /** false: at most one per page, e.g. hero. */
  repeatable: boolean;
  fields: FieldSchema[];
  /** Style settings without an effect on this section, also in `tablet` and `phone`; the editor leaves them out. */
  no_style?: (keyof SectionStyle | keyof SectionOverride)[];
  /** A complete new section except id. */
  blank: NewSection;
}
export interface DesignSchema {
  theme: FieldSchema[];
  header: FieldSchema[];
  /** The list "columns" has no fields of its own: each column has those of its type. */
  footer: FieldSchema[];
  footer_columns: Record<FooterColumn['type'], { label: string; fields: FieldSchema[]; blank: NewFooterColumn }>;
  floating: FieldSchema[];
  offers: FieldSchema[];
  popup: { fields: FieldSchema[]; templates: { key: string; label: string; popup: Omit<Popup, 'id'> }[] };
  page: FieldSchema[];
  /** Name, visibility, devices and schedule of every section. */
  section_base: FieldSchema[];
  section_style: FieldSchema[];
  sections: SectionSchema[];
  /** Ready-made buttons and bars; the editor gives them an id. */
  floating_templates: {
    items: { key: string; label: string; icon: string; item: Omit<FloatingItem, 'id'> }[];
    bars: { key: string; label: string; icon: string; bar: Omit<AnnouncementBar, 'id'> }[];
  };
  /** One-click looks. A look brings its colours, buttons, fonts, corners and labels; layout and motion stay. */
  theme_presets: ThemePreset[];
  /** For theme.cart, with the place of the button on product cards. */
  cart_presets: { key: string; label: string; description: string; cart: CartButtonDesign; card: ThemeDesign['card']['button'] }[];
  /** For theme.layout. */
  layout_presets: { key: string; label: string; description: string; layout: LayoutDesign }[];
}

export interface ThemePreset {
  key: string;
  label: string;
  group: 'classic' | 'bold' | 'calm' | 'season';
  theme: ThemeDesign;
}
/** Looks saved by the staff, next to the built-in ones. GET and POST /admin/design/themes, PATCH {name} and DELETE /admin/design/themes/{id} */
export interface SavedTheme<Theme> {
  id: number;
  name: string;
  theme: Theme;
  created_by: string | null;
  created_at: string;
}

/** GET /admin/design */
export interface DesignState {
  doc: DesignDoc;
  /** Send it back with the next save; a save on an old revision answers 409. */
  revision: number;
  has_changes: boolean;
  saved_at: string | null;
  saved_by: string | null;
  published_at: string | null;
  schema: DesignSchema;
}
/** The draft of the design with the state of saving. POST /admin/design/discard, /reset, /import and /versions/{id}/restore answer DesignReplaced. */
export type DesignDraft = Omit<DesignState, 'schema'>;
/** `gone`: what leads to a deleted or hidden category, collection, brand… by path, e.g. "header.menu.items.2.url", with a sentence. */
export type DesignReplaced = DesignDraft & { gone: Record<string, string> };
/**
 * PUT /admin/design and POST /admin/design/publish. `problems`: what has to be filled in before publishing, by path, e.g.
 * "home.sections.3.settings.slides.0.title". Hidden parts may stay unfinished. Values that can never be saved answer 422
 * with the same kind of paths in error.fields.
 */
export type DesignSaved = Omit<DesignDraft, 'doc'> & { problems: Record<string, string> };
/** GET /admin/design/versions */
export interface DesignVersion {
  id: number;
  note: string | null;
  published_at: string;
  published_by: string | null;
  is_live: boolean;
}
/** GET /admin/design/versions/{id}: to compare it with the draft, or to look at it before restoring. */
export type DesignVersionDetail = DesignVersion & { doc: DesignDoc };
/** GET /admin/design/blocks: sections and popups saved for reuse. POST {name, kind, data, schema: 2}, PUT {name, data?, schema: 2} */
export interface SavedBlock {
  id: number;
  name: string;
  kind: 'section' | 'popup';
  data: NewSection | Omit<Popup, 'id'>;
  created_at: string;
}
/** GET /admin/design/popup-stats: the last 30 days by popup id. */
export type PopupStats = Record<string, { views: number; clicks: number; submits: number; closes: number }>;

// ── Editor ⇄ preview frame (window.postMessage, same origin) ─
/** "theme" | "header" | "footer" | "floating" | "floating:{id}" (a button or bar) | "offers" | "section:{id}" | "popup:{id}" */
export type EditTarget = string;
export type PreviewPage = 'home' | 'offers' | `page:${string}`;
export type ToPreview =
  | { type: 'design:doc'; doc: DesignDoc; page: PreviewPage; data: Record<string, SectionData> }
  | { type: 'design:select'; target: EditTarget | null; scroll: boolean }
  /** Plays the entrance animation again. */
  | { type: 'design:replay'; target: EditTarget }
  /** Keeps this popup open while it is edited. */
  | { type: 'design:popup'; id: string | null }
  | { type: 'design:interactive'; on: boolean };
export type FromPreview =
  | { type: 'design:ready' }
  /** `field` is the path below the target, e.g. "settings.slides.0.title"; for a floating button or bar target "floating" with "items.2" or "bars.0.texts.1.text". */
  | { type: 'design:select'; target: EditTarget; field: string | null }
  /** A floating button was dragged: its new place on the device of the preview. */
  | { type: 'design:place'; id: string; device: Device; place: FloatingItem['place'][Device] }
  | { type: 'design:text'; target: EditTarget; field: string; value: string }
  | { type: 'design:action'; target: EditTarget; action: 'up' | 'down' | 'duplicate' | 'hide' | 'delete' | 'insert-after' };
