import { apiGetOr } from '@/lib/api-server';
import { absoluteUrl } from '@/lib/env';

export const dynamic = 'force-dynamic';

/** While the API is unreachable: Google stops visiting a site whose robots.txt fails, so the fixed rules are served. Keep in step with Robots::FIXED. */
const FALLBACK = `User-agent: *
Allow: /
Allow: /api/v1/products/*/sample
${['/admin', '/account', '/cart', '/checkout', '/api/', '/dev/', '/unsubscribe'].map((path) => `Disallow: ${path}`).join('\n')}

Sitemap: ${absoluteUrl('/sitemap.xml')}
`;

/** Edited under SEO > Structured data & files. */
export async function GET() {
  const { text } = await apiGetOr('/seo/robots', { text: FALLBACK }, { revalidate: 300, tags: ['seo'] });
  return new Response(text, { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=600' } });
}
