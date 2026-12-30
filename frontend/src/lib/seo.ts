import 'server-only';
import type { Metadata } from 'next';
import type { SeoMeta, SeoStructuredData } from '@/types/seo';
import { apiGetOr } from './api-server';
import { absoluteUrl } from './env';
import { absoluteMediaUrl } from './media';
import { getSite } from './site';
import { excerpt } from './text';
import { TITLE_MAX, titleWidth, withStore } from './text-width';

const OG_DEFAULT = '/images/brand/og-default.jpg';
const CACHED = { revalidate: 300, tags: ['seo'] };
const NO_META: SeoMeta = { title: null, description: null, image: null, noindex: false };

export interface PageSeo {
  /** Used when neither the record nor a pattern has a title. Without the store name; it is added when it fits. */
  title: string;
  description?: string | null;
  /** Clean canonical path, e.g. "/category/books-textbooks" (add ?page=2 for later pages). */
  path: string;
  /** Media or /images path. */
  image?: string | null;
  /** true = noindex,follow: search, filtered and sorted listings, account pages. */
  noindex?: boolean;
  article?: { published: string; modified: string; author: string | null };
}

/** "Name | Store" becomes "Name - Page 2 | Store", without the store when Google would cut that off. */
function withPage(title: string, page: string | undefined): string {
  if (!page) return title;
  const long = title.replace(/( \| [^|]+)?$/, ` - Page ${page}$1`);
  return titleWidth(long) > TITLE_MAX ? long.replace(/ \| [^|]+$/, '') : long;
}

/** Metadata for a page. What staff enter under SEO comes first: special addresses, own texts, then the patterns. */
export async function buildMetadata(page: PageSeo): Promise<Metadata> {
  const [path = page.path, number] = page.path.split('?page=');
  const [meta, { settings, design }] = await Promise.all([apiGetOr<SeoMeta>('/seo/meta', NO_META, { query: { path }, ...CACHED }), getSite()]);
  const title = withPage(meta.title ?? withStore(page.title, settings.store_name), number);
  const description = meta.description ?? (page.description ? excerpt(page.description) : undefined);
  const image = meta.image ?? page.image ?? design.header.share_image ?? OG_DEFAULT;
  const images = [{ url: absoluteMediaUrl(image, 1280), alt: title, ...(image === OG_DEFAULT && { width: 1200, height: 630 }) }];
  const url = absoluteUrl(page.path);
  const base = { title, description, url, images, siteName: settings.store_name, locale: 'en_IN' };

  return {
    title: { absolute: title },
    description,
    alternates: { canonical: url },
    robots: meta.noindex || page.noindex ? { index: false, follow: true } : undefined,
    openGraph: page.article
      ? { ...base, type: 'article', publishedTime: page.article.published, modifiedTime: page.article.modified, authors: page.article.author ?? undefined }
      : { ...base, type: 'website' },
    twitter: { card: 'summary_large_image', title, description, images: images.map((i) => i.url) },
  };
}

/** JSON-LD about the shop itself, as set under SEO > Structured data & files. null while the API is unreachable. */
export const getStructuredData = () => apiGetOr<SeoStructuredData | null>('/seo/structured', null, CACHED);
