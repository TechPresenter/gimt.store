import { Package } from 'lucide-react';
import type { IconRef } from '@/types/design';
import { cn } from '@/lib/cn';
import { ICONS } from '@/lib/design/icons';
import { MediaImage } from './media-image';

export { ICONS };

/** Icons the design uses for the fixed categories and exams. */
const BY_SLUG: Record<string, string> = {
  'books-textbooks': 'book-open',
  'ebooks-digital-learning': 'laptop',
  'school-college-stationery': 'pencil',
  'art-craft-supplies': 'palette',
  'student-essentials': 'backpack',
  'educational-electronics': 'headphones',
  'stem-educational-kits': 'cpu',
  'office-institutional-supplies': 'box',
  upsc: 'trophy',
  ssc: 'layers',
  banking: 'landmark',
  railway: 'train-front',
  teaching: 'graduation-cap',
  defence: 'shield-check',
  'state-exams': 'file-text',
  engineering: 'wrench',
  medical: 'stethoscope',
  management: 'briefcase',
  'other-exams': 'settings',
};

interface IconProps {
  /** Icon name from the API. */
  name?: string | null;
  /** Category or exam slug, used before `name`. */
  slug?: string;
  size?: number;
  strokeWidth?: number;
  className?: string;
}

/**
 * Any icon by name. For server components and the admin panel only: in a client component of the shop it would send every
 * icon to the browser. Pass such a component the finished element instead.
 */
export function Icon({ name, slug, size = 18, ...props }: IconProps) {
  const Glyph = (ICONS[(slug && BY_SLUG[slug]) || name || ''] ?? [Package])[0];
  return <Glyph size={size} aria-hidden {...props} />;
}

/** An icon of the design document: a name or a picture. Without `size` the class sets one. */
export function IconOf({ icon, size, className, ...props }: Omit<IconProps, 'name' | 'slug'> & { icon: IconRef }) {
  if (!icon.startsWith('/')) return <Icon name={icon} size={size ?? 24} className={className} {...props} />;
  return <MediaImage src={icon} alt="" width={size ?? 32} height={size ?? 32} className={cn('object-contain', className)} style={size ? { width: size, height: size } : undefined} />;
}
