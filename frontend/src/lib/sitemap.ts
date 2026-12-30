import 'server-only';
import { apiGet } from './api-server';
import { absoluteUrl } from './env';
import { absoluteMediaUrl } from './media';
import { escapeXml } from './xml';

interface SitemapEntry {
  path: string;
  updated_at: string | null;
  image: string | null;
  name: string;
}
/** "static" = pages without a record: homepage, all products, contact and so on. Hidden pages are left out by the API. */
const SECTIONS = ['static', 'products', 'categories', 'terms', 'brands', 'authors', 'collections', 'posts', 'pages'] as const;
type Section = (typeof SECTIONS)[number];

const URLS_PER_FILE = 5000;

const load = async () => (await apiGet<Record<Section, SitemapEntry[]>>('/seo/sitemap', { revalidate: 600, tags: ['sitemap'] })) ?? ({} as Partial<Record<Section, SitemapEntry[]>>);

const latest = (entries: SitemapEntry[]) => entries.reduce<string | null>((max, e) => (e.updated_at && (!max || e.updated_at > max) ? e.updated_at : max), null);

/** "static-1", "products-1", "products-2", "categories-1", … */
export async function sitemapIndex(): Promise<string> {
  const data = await load();
  const files: string[] = [];
  for (const section of SECTIONS) {
    const entries = data[section] ?? [];
    for (let i = 0; i * URLS_PER_FILE < entries.length; i++) {
      const changed = latest(entries.slice(i * URLS_PER_FILE, (i + 1) * URLS_PER_FILE));
      files.push(`<sitemap><loc>${absoluteUrl(`/sitemaps/${section}-${i + 1}.xml`)}</loc>${changed ? `<lastmod>${changed}</lastmod>` : ''}</sitemap>`);
    }
  }
  return `<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${files.join('\n')}\n</sitemapindex>`;
}

const urlset = (urls: string[]) =>
  `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${urls.join('\n')}\n</urlset>`;

/** One child sitemap, or null when the name is unknown. */
export async function sitemapFile(name: string): Promise<string | null> {
  const [, section, number] = /^([a-z]+)-([1-9]\d*)\.xml$/.exec(name) ?? [];
  if (!SECTIONS.includes(section as Section)) return null;
  const from = (Number(number) - 1) * URLS_PER_FILE;
  const entries = ((await load())[section as Section] ?? []).slice(from, from + URLS_PER_FILE);
  if (!entries.length) return null;
  return urlset(
    entries.map(
      (e) =>
        `<url><loc>${escapeXml(absoluteUrl(e.path))}</loc>${e.updated_at ? `<lastmod>${e.updated_at}</lastmod>` : ''}${
          e.image ? `<image:image><image:loc>${escapeXml(absoluteMediaUrl(e.image, 1280))}</image:loc></image:image>` : ''
        }</url>`,
    ),
  );
}
