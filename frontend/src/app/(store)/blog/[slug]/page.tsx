import { Clock, UserRound } from 'lucide-react';
import type { BlogPost } from '@/types/api';
import { PostCard } from '@/components/content/post-card';
import { ShareLinks } from '@/components/content/share-links';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { Pill } from '@/components/ui/badge';
import { Html } from '@/components/ui/html';
import { JsonLd } from '@/components/ui/json-ld';
import { MediaImage } from '@/components/ui/media-image';
import { SectionHeading } from '@/components/ui/section-heading';
import { apiGet } from '@/lib/api-server';
import { absoluteUrl } from '@/lib/env';
import { date } from '@/lib/format';
import { blogPostLd } from '@/lib/json-ld';
import { toQuery } from '@/lib/query';
import { notFoundOrRedirect } from '@/lib/redirects';
import { buildMetadata } from '@/lib/seo';
import { excerpt } from '@/lib/text';
import { requireFeature } from '@/lib/site';
import { routes } from '@/lib/urls';

const load = async (slug: string) => (await apiGet<BlogPost>(`/blog/${encodeURIComponent(slug)}`)) ?? notFoundOrRedirect(routes.post(slug));

export async function generateMetadata({ params }: PageProps<'/blog/[slug]'>) {
  const post = await load((await params).slug);
  return buildMetadata({
    title: post.seo_title ?? post.title,
    description: post.seo_description ?? post.excerpt ?? excerpt(post.body),
    path: routes.post(post.slug),
    image: post.cover,
    article: { published: post.published_at, modified: post.updated_at, author: post.author_name },
  });
}

export default async function BlogPostPage({ params }: PageProps<'/blog/[slug]'>) {
  await requireFeature('blog');
  const post = await load((await params).slug);
  return (
    <>
      <JsonLd data={blogPostLd(post)} />
      <article className="container-page max-w-4xl! pt-4 pb-8">
        <Breadcrumbs items={[{ name: 'Blog', url: routes.blog }, { name: post.title, url: routes.post(post.slug) }]} />
        <header className="mt-6">
          {post.topic && <Pill href={routes.blog + toQuery({ topic: post.topic })}>{post.topic}</Pill>}
          <h1 className="mt-3 text-[28px] leading-[1.2] font-extrabold text-ink-950 sm:text-4xl">{post.title}</h1>
          {post.excerpt && <p className="mt-3 text-base leading-relaxed sm:text-lg">{post.excerpt}</p>}
          <p className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-ink-500">
            {post.author_name && (
              <span className="flex items-center gap-1.5">
                <UserRound size={15} aria-hidden /> {post.author_name}
              </span>
            )}
            <time dateTime={post.published_at}>{date(post.published_at)}</time>
            <span className="flex items-center gap-1.5">
              <Clock size={15} aria-hidden /> {post.read_minutes} min read
            </span>
          </p>
        </header>
        {post.cover && <MediaImage src={post.cover} alt="" width={1280} height={720} sizes="(min-width: 896px) 848px, 100vw" preload className="mt-6 aspect-[16/9] w-full rounded-2xl object-cover" />}
        <Html html={post.body} className="prose mt-7 text-base!" />
        <footer className="mt-9 border-t border-line pt-5">
          <ShareLinks url={absoluteUrl(routes.post(post.slug))} title={post.title} />
        </footer>
      </article>
      {post.related.length > 0 && (
        <section className="bg-soft py-8">
          <div className="container-page">
            <SectionHeading title="Read next" viewAll={routes.blog} className="mb-4" />
            <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {post.related.map((related) => (
                <li key={related.slug}>
                  <PostCard post={related} />
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}
    </>
  );
}
