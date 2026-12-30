import {
  BadgeCheck, BadgeIndianRupee, Brush, Copyright, CreditCard, Download, Fingerprint, Focus, Heading, Image as ImageIcon, LayoutGrid, LayoutPanelTop, Menu, MessageCircleMore, MousePointer2, MousePointerClick, MoveHorizontal, Palette, PanelTop, Phone, Pin, RectangleEllipsis, RectangleHorizontal, Search, ShieldCheck, ShoppingBag, ShoppingCart, Siren, Smartphone, Sparkles, Tags, TextCursorInput, Type, type LucideIcon,
} from 'lucide-react';
import type { DesignSchema, FieldSchema } from '@/types/design';
import { isInside, joinPath } from '../design/controls/schema';
import type { TabKey } from '@/lib/admin/appearance/tabs';

/** A group of settings of the design document, shown as one card. Its fields come from the schema of the server. */
export interface SettingsGroup {
  tab: TabKey;
  title: string;
  text: string;
  Icon: LucideIcon;
  /** Part of the document, and the group inside it ("" for the part itself). */
  part: 'theme' | 'header' | 'footer' | 'floating';
  base: string;
  /** Only these fields of the group, or all but these. */
  only?: readonly string[];
  omit?: readonly string[];
  /** Further words the search finds it by. */
  words?: string;
}

export const GROUPS = {
  logo: { tab: 'header', title: 'Logo', text: 'The picture at the top of every page and its height', Icon: Fingerprint, part: 'header', base: '', only: ['logo', 'logo_height'], words: 'brand branding name picture' },
  identity: { tab: 'general', title: 'Browser and sharing', text: 'The small sign in the browser tab, and the picture when somebody shares the shop', Icon: ImageIcon, part: 'header', base: '', only: ['favicon', 'share_image'], words: 'favicon icon whatsapp facebook preview picture' },

  width: { tab: 'layout', title: 'Width and spacing', text: 'How wide the shop is and how much air it has', Icon: MoveHorizontal, part: 'theme', base: 'layout', only: ['width', 'gutter', 'spacing'], words: 'margin padding distance container' },
  listing: { tab: 'layout', title: 'Product lists', text: 'Cards in a row and the place of the filters', Icon: LayoutGrid, part: 'theme', base: 'layout.listing', words: 'category grid columns sidebar shop' },
  product: { tab: 'layout', title: 'Product page', text: 'Pictures, description and the box with the price', Icon: ShoppingBag, part: 'theme', base: 'layout.product', words: 'gallery tabs accordion buy' },
  headerLayout: { tab: 'layout', title: 'Arrangement of the header', text: 'Where the logo and the menu are', Icon: LayoutPanelTop, part: 'theme', base: 'layout', only: ['header'], words: 'stacked compact navigation' },

  topbar: { tab: 'header', title: 'Thin bar at the top', text: 'Short messages above the header', Icon: RectangleHorizontal, part: 'header', base: 'topbar', words: 'announcement message phone' },
  search: { tab: 'header', title: 'Search field', text: 'Its text and the suggested searches', Icon: Search, part: 'header', base: 'search' },
  links: { tab: 'header', title: 'Icons on the right', text: 'Track order, wishlist, cart and account', Icon: ShoppingCart, part: 'header', base: 'links' },
  menu: { tab: 'header', title: 'Menu', text: 'Entries in the order you like, with icons and labels', Icon: Menu, part: 'header', base: 'menu', words: 'navigation links bar' },
  headerLook: { tab: 'header', title: 'Colours of the header', text: 'Background, text and icons', Icon: Brush, part: 'header', base: '', only: ['background', 'text'] },
  sticky: { tab: 'header', title: 'Header while scrolling', text: 'Stays in place, comes back, or scrolls away', Icon: Pin, part: 'floating', base: 'sticky', only: ['header'], words: 'sticky fixed' },

  footerColumns: { tab: 'footer', title: 'Columns', text: 'About you, links, categories, exams and newsletter', Icon: LayoutGrid, part: 'footer', base: '', only: ['columns'] },
  trust: { tab: 'footer', title: 'Promises above the footer', text: 'Fast delivery, genuine products, easy returns', Icon: BadgeCheck, part: 'footer', base: 'trust', words: 'trust badges' },
  payments: { tab: 'footer', title: 'Payment methods', text: 'Logos of the ways to pay', Icon: CreditCard, part: 'footer', base: 'payments', words: 'upi visa cards logos' },
  secure: { tab: 'footer', title: 'Safety labels', text: 'Small signs that buying here is safe', Icon: ShieldCheck, part: 'footer', base: 'secure' },
  apps: { tab: 'footer', title: 'App download', text: 'Buttons to the app stores', Icon: Download, part: 'footer', base: 'apps', words: 'play store android iphone' },
  contact: { tab: 'footer', title: 'Contact line', text: 'Place, phone and e-mail from the settings', Icon: Phone, part: 'footer', base: 'contact', words: 'address' },
  smallPrint: { tab: 'footer', title: 'Last line', text: 'Copyright and legal name', Icon: Copyright, part: 'footer', base: '', only: ['copyright', 'legal'] },
  footerLook: { tab: 'footer', title: 'Colours of the footer', text: 'Background, text and lines', Icon: Brush, part: 'footer', base: '', only: ['background', 'text', 'accent'] },

  colors: { tab: 'colors', title: 'Colours', text: 'The palette of the shop, checked for easy reading', Icon: Palette, part: 'theme', base: 'colors', words: 'palette brand main accent' },
  fonts: { tab: 'colors', title: 'Fonts', text: 'Two that go well together, their boldness and spacing', Icon: Type, part: 'theme', base: 'fonts', words: 'typography letters hindi' },
  textSizes: { tab: 'colors', title: 'Text sizes per device', text: 'Larger on phones, calmer on computers', Icon: Heading, part: 'theme', base: 'layout', only: ['heading', 'body'], words: 'typography font size mobile' },

  button: { tab: 'elements', title: 'Buttons', text: 'Colour, shape and text of every button', Icon: RectangleEllipsis, part: 'theme', base: 'button', words: 'gradient outline' },
  cartButton: { tab: 'elements', title: '“Add to cart” button', text: 'Style, colour, icon, words, and what happens after a click', Icon: ShoppingCart, part: 'theme', base: 'cart', words: 'add to cart buy basket bag quantity counter stepper tick animation shine pulse' },
  card: { tab: 'elements', title: 'Product cards', text: 'Corners, shadow and what a card shows', Icon: ShoppingBag, part: 'theme', base: 'card', words: 'author rating stars discount heart' },
  field: { tab: 'elements', title: 'Fields', text: 'Where visitors type: search, address, sign-in. Height and style are for forms', Icon: TextCursorInput, part: 'theme', base: 'elements.field', words: 'input form' },
  badge: { tab: 'elements', title: 'Labels', text: 'Small coloured signs such as New or 20% OFF', Icon: Tags, part: 'theme', base: 'elements.badge', words: 'badge tag' },
  details: { tab: 'elements', title: 'Icons, lines and shadows', text: 'The small things that make a look complete', Icon: Focus, part: 'theme', base: 'elements', omit: ['field', 'badge'], words: 'border underline scrollbar heading mark stroke' },

  motion: { tab: 'motion', title: 'Movement', text: 'How much, how fast, and how sections appear', Icon: Sparkles, part: 'theme', base: 'motion', only: ['level', 'entrance', 'duration'], words: 'animation speed' },
  hover: { tab: 'motion', title: 'Under the mouse', text: 'What cards and buttons do when somebody points at them', Icon: MousePointer2, part: 'theme', base: 'motion', only: ['card_hover', 'button_hover'], words: 'hover effect zoom shine' },

  items: { tab: 'floating', title: 'Floating buttons', text: 'WhatsApp, call, back to top, social media and your own', Icon: MessageCircleMore, part: 'floating', base: '', only: ['items'], words: 'chat widget whatsapp call' },
  bars: { tab: 'floating', title: 'Announcement bars', text: 'A line above or below the page, with a countdown if you like', Icon: Siren, part: 'floating', base: '', only: ['bars'], words: 'sale notice countdown' },
  buyBar: { tab: 'floating', title: 'Buying bar on product pages', text: 'Price and button stay in reach while visitors read', Icon: BadgeIndianRupee, part: 'floating', base: 'sticky', only: ['add_to_cart'], words: 'sticky add to cart' },
  tabbar: { tab: 'floating', title: 'Buttons at the bottom of phones', text: 'Home, categories, cart and account within reach of the thumb', Icon: Smartphone, part: 'floating', base: 'sticky.tabs', words: 'bottom navigation tab bar' },
} as const satisfies Record<string, SettingsGroup>;
export const isPart = (target: string): target is SettingsGroup['part'] => target === 'theme' || target === 'header' || target === 'footer' || target === 'floating';
export type GroupKey = keyof typeof GROUPS;
export const groupKeys = Object.keys(GROUPS) as GroupKey[];

/** Fields of a group. None while the server does not know the group. */
export function fieldsOf(schema: DesignSchema, { part, base, only, omit }: SettingsGroup): FieldSchema[] {
  let fields = (schema as unknown as Record<string, FieldSchema[] | undefined>)[part] ?? [];
  for (const key of base ? base.split('.') : []) fields = fields.find((field) => field.key === key)?.fields ?? [];
  return fields.filter(({ key }) => (!only || only.includes(key)) && !omit?.includes(key));
}

/** The card a field is on: ("theme", "card.radius") → card. The most exact one wins. */
export function groupAt(part: string, field: string): GroupKey | undefined {
  return groupKeys
    .filter((key) => {
      const group: SettingsGroup = GROUPS[key];
      if (group.part !== part || (group.base && !isInside(field, group.base))) return false;
      const name = (group.base ? field.slice(group.base.length + 1) : field).split('.')[0] ?? '';
      return (!group.only || group.only.includes(name)) && !group.omit?.includes(name);
    })
    .sort((a, b) => GROUPS[b].base.length - GROUPS[a].base.length)[0];
}

export interface SettingEntry {
  key: string;
  label: string;
  /** Where it is: "Components & Elements › Buttons". */
  group: string;
  tab: TabKey;
  part: SettingsGroup['part'];
  /** Path below the part. */
  field: string;
  words: string;
}

/** Every single setting for the search. Rows of lists are left out: they are the owner's own. */
export function settingEntries(schema: DesignSchema): SettingEntry[] {
  return groupKeys.flatMap((key) => {
    const group: SettingsGroup = GROUPS[key];
    const walk = (fields: FieldSchema[], base: string, trail: string): SettingEntry[] =>
      fields.flatMap((field) => {
        const path = joinPath(base, field.key);
        const entry = { key: `${group.part}.${path}`, label: field.label, group: trail, tab: group.tab, part: group.part, field: path, words: [group.title, group.text, group.words, field.help, field.type === 'background' && 'colour gradient picture', ...(field.options ?? []).map((option) => option.label)].filter(Boolean).join(' ') };
        return field.type === 'group' ? [entry, ...walk(field.fields ?? [], path, `${trail} › ${field.label}`)] : [entry];
      });
    const fields = fieldsOf(schema, group);
    return fields.length ? walk(fields, group.base, group.title) : [];
  });
}
