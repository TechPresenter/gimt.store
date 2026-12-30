import { apiGetOr } from '@/lib/api-server';

export const dynamic = 'force-dynamic';

/** Short map of the store for AI assistants (llmstxt.org), edited under SEO > Structured data & files. */
export async function GET() {
  const { text } = await apiGetOr<{ text: string | null }>('/seo/llms', { text: null }, { revalidate: 600, tags: ['seo'] });
  return text === null
    ? new Response('Not found', { status: 404 })
    : new Response(text, { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=600' } });
}
