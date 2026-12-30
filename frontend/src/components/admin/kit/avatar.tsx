import { MediaImage } from '@/components/ui/media-image';
import { cn } from '@/lib/cn';

const COLORS = ['bg-brand-100 text-brand-700', 'bg-tile-9 text-blue-ink', 'bg-mint-soft text-mint-ink', 'bg-orange-soft text-orange-ink', 'bg-rose-soft text-rose-ink', 'bg-teal-soft text-teal-ink'];

/** Picture of a person, or their initials on a colour that stays the same for the same name. */
export function Avatar({ name, src, size = 32, className }: { name: string; src?: string | null; size?: number; className?: string }) {
  if (src) return <MediaImage src={src} alt="" width={size} height={size} style={{ width: size, height: size }} className={cn('shrink-0 rounded-full object-cover', className)} />;
  const parts = name.trim().split(/\s+/);
  const initials = [parts[0], parts.length > 1 ? parts.at(-1) : ''].map((part) => [...(part ?? '')][0] ?? '').join('').toUpperCase();
  const color = COLORS[[...name].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % COLORS.length];
  return (
    <span aria-hidden style={{ width: size, height: size, fontSize: size * 0.38 }} className={cn('inline-flex shrink-0 items-center justify-center rounded-full font-semibold', color, className)}>
      {initials}
    </span>
  );
}
