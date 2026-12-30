import 'server-only';
import type { ContentPage } from '@/types/api';
import { apiGet } from '@/lib/api-server';
import { excerpt } from '@/lib/text';
import { notFoundOrRedirect } from '@/lib/redirects';
import { buildMetadata } from '@/lib/seo';

/** CMS page by its API slug; `path` is its address in the store. */
export const loadContentPage = async (slug: string, path: string) => (await apiGet<ContentPage>(`/pages/${slug}`)) ?? notFoundOrRedirect(path);

export async function contentPageMetadata(slug: string, path: string) {
  const page = await loadContentPage(slug, path);
  return buildMetadata({ title: page.seo_title ?? page.title, description: page.seo_description ?? excerpt(page.body), path });
}
