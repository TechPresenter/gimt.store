import type { LandingPageData } from '@/types/design';
import { SectionList } from '@/components/sections/section-list';
import { apiGet } from '@/lib/api-server';
import { designTokens, fillLinks } from '@/lib/design/text';
import { liveLinks } from '@/lib/features';
import { notFoundOrRedirect } from '@/lib/redirects';
import { buildMetadata } from '@/lib/seo';
import { getSite } from '@/lib/site';
import { routes } from '@/lib/urls';

type Props = PageProps<'/p/[slug]'>;

async function load(params: Props['params']) {
  const { slug } = await params;
  return (await apiGet<LandingPageData>(`/landing/${encodeURIComponent(slug)}`, { tags: ['content'] })) ?? notFoundOrRedirect(routes.landing(slug));
}

export async function generateMetadata({ params }: Props) {
  const page = await load(params);
  return buildMetadata({ title: page.seo_title || page.title, description: page.seo_description, path: routes.landing(page.slug), image: page.og_image, noindex: page.noindex });
}

/** Landing page made in the visual editor. */
export default async function LandingPage({ params }: Props) {
  const [page, site] = await Promise.all([load(params), getSite()]);
  return <SectionList sections={fillLinks(liveLinks(page.sections, site.features), designTokens(site.settings))} motion={site.design.theme.motion} title={page.title} />;
}
