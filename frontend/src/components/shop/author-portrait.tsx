import { MediaImage } from '@/components/ui/media-image';
import { cn } from '@/lib/cn';

const initials = (name: string) =>
  name
    .split(/[\s.]+/)
    .filter((part) => /^\p{Lu}/u.test(part))
    .map((part) => part[0])
    .filter((_, i, all) => i === 0 || i === all.length - 1)
    .join('');

/** Photo, or the author's initials. */
export function AuthorPortrait({ name, photo, className }: { name: string; photo: string | null; className?: string }) {
  if (photo) return <MediaImage src={photo} alt={name} width={192} height={192} className={cn('shrink-0 rounded-full object-cover', className)} />;
  return (
    <span aria-hidden className={cn('flex shrink-0 items-center justify-center rounded-full bg-linear-to-br from-brand-500 to-brand-800 font-bold text-on-brand', className)}>
      {initials(name)}
    </span>
  );
}
