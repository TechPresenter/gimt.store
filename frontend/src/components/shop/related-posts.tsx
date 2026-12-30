import { Clock } from 'lucide-react';
import Link from 'next/link';
import type { BlogPostCard } from '@/types/api';
import { MediaImage } from '@/components/ui/media-image';
import { SectionHeading } from '@/components/ui/section-heading';
import { date } from '@/lib/format';
import { routes } from '@/lib/urls';

const escape = (word: string) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

interface RelatedPostsProps {
  posts: BlogPostCard[];
  /** Posts that mention one of these come first. */
  words: string[];
  /** Posts of this topic fill the remaining places. */
  topic?: string;
  title: string;
}

/** Up to three matching blog posts; nothing when there are none. */
export function RelatedPosts({ posts, words, topic, title }: RelatedPostsProps) {
  const pattern = new RegExp(`(^|[^\\p{L}\\p{N}])(${words.map(escape).join('|')})($|[^\\p{L}\\p{N}])`, 'iu');
  const mentions = posts.filter((p) => pattern.test(`${p.title} ${p.excerpt ?? ''}`));
  const matches = [...mentions, ...posts.filter((p) => topic && p.topic === topic && !mentions.includes(p))].slice(0, 3);
  if (!matches.length) return null;
  return (
    <section>
      <SectionHeading title={title} viewAll={routes.blog} className="mb-3" />
      <ul className="grid gap-3 md:grid-cols-3">
        {matches.map((post) => (
          <li key={post.slug}>
            <Link href={routes.post(post.slug)} className="group flex h-full gap-4 rounded-card border border-line bg-surface p-3.5 shadow-card transition-shadow hover:shadow-lift">
              {post.cover && <MediaImage src={post.cover} alt="" width={96} height={96} className="size-24 shrink-0 rounded-xl object-cover" />}
              <span className="min-w-0">
                {post.topic && <span className="block text-xs font-semibold text-brand-700">{post.topic}</span>}
                <span className="mt-0.5 line-clamp-2 block text-[15px] leading-snug font-semibold text-ink-900 group-hover:text-brand-700">{post.title}</span>
                <span className="mt-1.5 flex items-center gap-1.5 text-xs text-ink-500">
                  {date(post.published_at)} · <Clock size={13} aria-hidden /> {post.read_minutes} min read
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
