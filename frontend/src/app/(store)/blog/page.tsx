import { Newspaper } from 'lucide-react';
import type { BlogPostCard, PageMeta } from '@/types/api';
import { PageHero } from '@/components/content/page-hero';
import { PICTURES } from '@/components/content/pictures';
import { PostCard } from '@/components/content/post-card';
import { Pill } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Pagination } from '@/components/ui/pagination';
import { apiGetOr, apiGetWithMeta } from '@/lib/api-server';
import { toQuery } from '@/lib/query';
import { notFoundOrRedirect } from '@/lib/redirects';
import { buildMetadata } from '@/lib/seo';
import { requireFeature } from '@/lib/site';
import { routes } from '@/lib/urls';

const PER_PAGE = 13;
const blogUrl = (topic: string | undefined, page = 1) => routes.blog + toQuery({ topic, page: page > 1 ? page : undefined });

async function readQuery(searchParams: PageProps<'/blog'>['searchParams']) {
  const { topic, page } = await searchParams;
  return { topic: typeof topic === 'string' && topic ? topic : undefined, page: Math.max(1, Math.floor(Number(page)) || 1) };
}

export async function generateMetadata({ searchParams }: PageProps<'/blog'>) {
  const { topic, page } = await readQuery(searchParams);
  return buildMetadata({
    title: `${topic ? `${topic} Articles` : 'Blog and Study Tips'}${page > 1 ? ` (Page ${page})` : ''}`,
    description: 'Study plans, exam updates, book guides and buying tips for students, parents and teachers.',
    path: blogUrl(undefined, topic ? 1 : page),
    noindex: topic !== undefined,
  });
}

export default async function BlogPage({ searchParams }: PageProps<'/blog'>) {
  await requireFeature('blog');
  const { topic, page } = await readQuery(searchParams);
  const [result, recent] = await Promise.all([
    apiGetWithMeta<BlogPostCard[], PageMeta>('/blog', { query: { topic, page, per_page: PER_PAGE } }),
    apiGetOr<BlogPostCard[]>('/blog', [], { query: { per_page: 60 } }),
  ]);
  const posts = result?.data ?? [];
  if (page > 1 && !posts.length) return notFoundOrRedirect(blogUrl(topic, page));
  const topics = [...new Set(recent.flatMap((post) => post.topic ?? []))];
  const [newest, ...others] = posts;
  const featured = page === 1 && !topic ? newest : undefined;
  return (
    <>
      <PageHero crumbs={[{ name: 'Blog', url: routes.blog }]} title={topic ?? 'Blog and study tips'} text="Study plans, exam news and help with choosing the right books and gear." picture={PICTURES.ebooks} />
      <div className="container-page py-7">
        {topics.length > 0 && (
          <nav aria-label="Topics" className="scrollbar-none -mx-4 mb-6 flex gap-2 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:px-0">
            <Pill href={routes.blog} active={!topic} className="min-h-10">
              All
            </Pill>
            {topics.map((name) => (
              <Pill key={name} href={blogUrl(name)} active={name === topic} className="min-h-10">
                {name}
              </Pill>
            ))}
          </nav>
        )}
        {posts.length === 0 && <EmptyState icon={<Newspaper />} title="No articles here yet" action={<Button href={topic ? routes.blog : routes.shop}>{topic ? 'See all articles' : 'Browse the store'}</Button>} />}
        {featured && (
          <div className="mb-5">
            <PostCard post={featured} wide />
          </div>
        )}
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {(featured ? others : posts).map((post) => (
            <li key={post.slug}>
              <PostCard post={post} />
            </li>
          ))}
        </ul>
        {result && <Pagination page={page} totalPages={result.meta.total_pages} href={(p) => blogUrl(topic, p)} className="mt-8" />}
      </div>
    </>
  );
}
