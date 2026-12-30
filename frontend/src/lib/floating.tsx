import { ArrowUp, Link2, Mail, MessageCircleMore, Phone, Share2, ShoppingCart, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import type { SiteSettings } from '@/types/api';
import type { AnnouncementBar, FloatingDesign, FloatingItem, Hex } from '@/types/design';
import { SOCIALS, WhatsAppIcon } from '@/components/store/brand-icons';
import { IconOf } from '@/components/ui/icon';
import { phoneHref, routes, whatsappHref } from './urls';

/** A floating button ready to draw. The icons are drawn with the page, so that the browser does not have to load the whole set. */
export interface Float extends Pick<FloatingItem, 'id' | 'kind' | 'label' | 'show_label' | 'message' | 'place' | 'size' | 'shape' | 'background' | 'color' | 'effect' | 'rules'> {
  /** Place in the design document, for the visual editor. */
  at: number;
  /** null for buttons that do something on the page. */
  url: string | null;
  icon: ReactNode;
  links: { id: string; at: number; label: string; url: string; color: Hex | null; className?: string; icon: ReactNode }[];
}

const ICONS: Record<FloatingItem['kind'], LucideIcon | null> = { whatsapp: null, call: Phone, mail: Mail, link: Link2, cart: ShoppingCart, back_to_top: ArrowUp, group: MessageCircleMore, social: Share2 };
const ICON_PX = { small: 20, medium: 24, large: 28 };

function urlOf({ kind, url }: FloatingItem, { whatsapp, support_phone, support_email }: SiteSettings): string | null {
  switch (kind) {
    case 'whatsapp':
      return url || (whatsapp && whatsappHref(whatsapp));
    case 'call':
      return url || (support_phone && phoneHref(support_phone));
    case 'mail':
      return url || (support_email && `mailto:${support_email}`);
    case 'cart':
      return routes.cart;
    case 'link':
      return url;
    default:
      return null;
  }
}

/** Buttons that are switched on and lead somewhere: without a number, an address or links there is nothing to show. */
export function floatsOf(items: FloatingItem[], settings: SiteSettings): Float[] {
  return items.flatMap((item, at): Float[] => {
    if (!item.active) return [];
    const { id, kind, label, show_label, message, place, size, shape, background, color, effect, rules, icon } = item;
    const url = urlOf(item, settings);
    const Designed = ICONS[kind];
    const links: Float['links'] =
      kind === 'social'
        ? SOCIALS.flatMap(({ key, name, className, path }, i) =>
            settings.social[key]
              ? [{ id: key, at: i, label: name, url: settings.social[key], color: null, className, icon: <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden className="size-5"><path d={path} /></svg> }]
              : [],
          )
        : item.items.map((link, i) => ({ id: link.id, at: i, label: link.label, url: link.url, color: link.color, icon: <IconOf icon={link.icon} size={20} /> }));
    if (kind === 'group' || kind === 'social' ? !links.length : kind !== 'back_to_top' && !url) return [];
    const px = ICON_PX[size];
    return [{ id, at, kind, label, show_label, message, place, size, shape, background, color, effect, rules, url, links, icon: icon ? <IconOf icon={icon} size={px} /> : Designed ? <Designed size={px} aria-hidden /> : <WhatsAppIcon className={size === 'small' ? 'size-5' : size === 'medium' ? 'size-6' : 'size-7'} /> }];
  });
}

/** An announcement bar with its place in the design document and its drawn icons, one for each text. */
export type Bar = AnnouncementBar & { at: number; icons: ReactNode[] };
/** Above the header, at the bottom edge of the window, or at the end of the page. */
export type BarPlace = 'top' | 'bottom' | 'end';

export const barsAt = (bars: AnnouncementBar[], place: BarPlace): Bar[] =>
  bars
    .map((bar, at) => ({ ...bar, at, icons: bar.texts.map(({ id, icon }) => icon && <IconOf key={id} icon={icon} size={17} />) }))
    .filter(({ active, position, sticky }) => active && place === (position === 'top' ? 'top' : sticky ? 'bottom' : 'end'));

type TabItem = FloatingDesign['sticky']['tabs']['items'][number];
export type Tab = Omit<TabItem, 'icon'> & { at: number; icon: ReactNode };
export const tabsOf = (items: TabItem[]): Tab[] => items.map((item, at) => ({ ...item, at, icon: <IconOf icon={item.icon} size={21} strokeWidth={1.9} /> }));
