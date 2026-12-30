import { ArrowUp, Link2, Mail, Phone, Plus, Share2, ShoppingCart, type LucideIcon } from 'lucide-react';
import { WhatsAppIcon } from '@/components/store/brand-icons';
import { IconOf } from '@/components/ui/icon';
import type { FloatingItem } from '@/types/design';

const KINDS: Record<Exclude<FloatingItem['kind'], 'whatsapp'>, LucideIcon> = { call: Phone, mail: Mail, link: Link2, cart: ShoppingCart, back_to_top: ArrowUp, group: Plus, social: Share2 };

/** The icon of a floating button as in the shop: its own one, or that of its kind. */
export function FloatingIcon({ item: { icon, kind }, size }: { item: Pick<FloatingItem, 'icon' | 'kind'>; size: number }) {
  if (icon) return <IconOf icon={icon} size={size} />;
  if (kind === 'whatsapp') return <span style={{ width: size, height: size }}><WhatsAppIcon className="size-full" /></span>;
  const Icon = KINDS[kind];
  return <Icon size={size} aria-hidden />;
}
