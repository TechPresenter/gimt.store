import type { BlogPostCard } from '@/types/api';
import { apiGet } from '@/lib/api-server';
import { absoluteUrl } from '@/lib/env';
import { absoluteMediaUrl } from '@/lib/media';
import { getSite } from '@/lib/site';
import { routes } from '@/lib/urls';
import { escapeXml, xmlResponse } from '@/lib/xml';

export const dynamic = 'force-dynamic';

async function feed() {
  const [{ settings }, posts] = await Promise.all([getSite(), apiGet<BlogPostCard[]>('/blog', { revalidate: 600, tags: ['blog'] })]);
  if (!posts) return null; // The blog is switched off.
  const items = posts.map((post) => {
    const url = absoluteUrl(routes.post(post.slug));
    return [
      '<item>',
      `<title>${escapeXml(post.title)}</title>`,
      `<link>${url}</link>`,
      `<guid isPermaLink="true">${url}</guid>`,
      `<pubDate>${new Date(post.published_at).toUTCString()}</pubDate>`,
      post.topic && `<category>${escapeXml(post.topic)}</category>`,
      post.excerpt && `<description>${escapeXml(post.excerpt)}</description>`,
      post.cover && `<media:content url="${escapeXml(absoluteMediaUrl(post.cover, 1280))}" medium="image"/>`,
      '</item>',
    ]
      .filter(Boolean)
      .join('');
  });
  return `<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:media="http://search.yahoo.com/mrss/"><channel>
<title>${escapeXml(settings.store_name)} blog</title>
<link>${absoluteUrl(routes.blog)}</link>
<description>Study tips, exam updates and book guides.</description>
<language>en-IN</language>
<atom:link href="${absoluteUrl('/blog/rss.xml')}" rel="self" type="application/rss+xml"/>
${items.join('\n')}
</channel></rss>`;
}

export const GET = () => xmlResponse(feed, 'application/rss+xml');
