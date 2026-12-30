import { BookOpenText, Clock } from 'lucide-react';
import Link from 'next/link';
import type { BlogPostCard } from '@/types/api';
import { Badge } from '@/components/ui/badge';
import { MediaImage } from '@/components/ui/media-image';
import { cn } from '@/lib/cn';
import { date } from '@/lib/format';
import { routes } from '@/lib/urls';

/** `wide` puts the picture beside the text from the `md` width, for the newest post. */
export function PostCard({ post, wide }: { post: BlogPostCard; wide?: boolean }) {
  return (
    <article className={cn('group relative flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-card transition-shadow hover:shadow-lift', wide && 'md:flex-row')}>
      <div className={cn('relative aspect-[16/9] shrink-0 overflow-hidden bg-linear-to-br from-brand-100 to-tile-9', wide && 'md:aspect-auto md:min-h-64 md:w-[46%]')}>
        {post.cover ? (
          <MediaImage src={post.cover} alt="" fill sizes={wide ? '(min-width: 768px) 700px, 100vw' : '(min-width: 1024px) 480px, (min-width: 640px) 50vw, 100vw'} preload={wide} className="object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
        ) : (
          <BookOpenText size={56} strokeWidth={1.4} aria-hidden className="absolute inset-0 m-auto text-brand-400" />
        )}
      </div>
      <div className={cn('flex flex-1 flex-col p-4', wide && 'md:justify-center md:p-8')}>
        {post.topic && (
          <p>
            <Badge>{post.topic}</Badge>
          </p>
        )}
        <h2 className={cn('mt-2 text-[17px] leading-snug', wide && 'md:text-2xl')}>
          <Link href={routes.post(post.slug)} className="outline-none group-hover:text-brand-700 after:absolute after:inset-0 after:rounded-2xl focus-visible:after:outline-2 focus-visible:after:outline-brand-500">
            {post.title}
          </Link>
        </h2>
        {post.excerpt && <p className={cn('mt-2 line-clamp-3 leading-relaxed', wide && 'md:text-[15px]')}>{post.excerpt}</p>}
        <p className={cn('mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 pt-3 text-xs text-ink-500', wide && 'md:mt-0')}>
          <time dateTime={post.published_at}>{date(post.published_at)}</time>
          <span className="flex items-center gap-1">
            <Clock size={13} aria-hidden /> {post.read_minutes} min read
          </span>
        </p>
      </div>
    </article>
  );
}
