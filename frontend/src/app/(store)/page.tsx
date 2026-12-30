import type { HomeData, ResolvedSection } from '@/types/design';
import { SectionList } from '@/components/sections/section-list';
import { JsonLd } from '@/components/ui/json-ld';
import { apiGetOr } from '@/lib/api-server';
import { DEFAULT_DOC } from '@/lib/design/defaults';
import { designTokens, fillLinks } from '@/lib/design/text';
import { liveLinks } from '@/lib/features';
import { buildMetadata, getStructuredData } from '@/lib/seo';
import { getSite } from '@/lib/site';
import { routes } from '@/lib/urls';

export const generateMetadata = () =>
  buildMetadata({
    title: 'Books, E-books, Stationery & STEM Kits Online',
    description: 'Shop school and college books, competitive exam guides, e-books, stationery, student gear and STEM kits, with delivery across India and special prices for schools and colleges.',
    path: routes.home,
  });

export default async function HomePage() {
  const [home, site, structured] = await Promise.all([apiGetOr<HomeData | null>('/home', null, { tags: ['home'] }), getSite(), getStructuredData()]);
  // While the API is unreachable, the sections of the original design that need no products.
  const sections = home?.sections ?? DEFAULT_DOC.home.sections.map((section) => ({ ...section, data: { categories: site.categories } }) as ResolvedSection);
  return (
    <>
      {[structured?.website, structured?.policies, structured?.local_business].map((data) => data && <JsonLd key={String(data['@type']) + String(data['@id'])} data={data} />)}
      <SectionList sections={fillLinks(liveLinks(sections, site.features), designTokens(site.settings))} motion={site.design.theme.motion} title="Books, e-books and learning essentials for every student" />
    </>
  );
}
