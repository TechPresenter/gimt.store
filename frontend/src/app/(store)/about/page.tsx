import { InstitutionCard } from '@/components/content/institution-card';
import { contentPageMetadata, loadContentPage } from '@/components/content/content-page';
import { PageHero } from '@/components/content/page-hero';
import { PICTURES } from '@/components/content/pictures';
import { ProsePage } from '@/components/content/prose-page';
import { trustItems } from '@/components/store/trust-items';
import { getSite } from '@/lib/site';
import { routes } from '@/lib/urls';

export const generateMetadata = () => contentPageMetadata('about', routes.about);

export default async function AboutPage() {
  const [page, { settings }] = await Promise.all([loadContentPage('about', routes.about), getSite()]);
  return (
    <>
      <PageHero crumbs={[{ name: page.title, url: routes.about }]} title={page.title} text={`${settings.tagline}. ${settings.legal_line}.`} picture={PICTURES.student} />
      <ul className="container-page grid grid-cols-2 gap-3 pt-7 md:grid-cols-3 xl:grid-cols-6">
        {trustItems(settings).map(({ key, Icon, title, text }) => (
          <li key={key} className="rounded-2xl border border-line bg-surface p-4 shadow-card">
            <Icon size={26} aria-hidden className="text-brand-600" />
            <p className="mt-2.5 leading-tight font-bold text-ink-950 xl:max-2xl:text-[13px]">{title}</p>
            <p className="mt-1 text-[13px]">{text}</p>
          </li>
        ))}
      </ul>
      <ProsePage page={page} aside={<InstitutionCard />} />
    </>
  );
}
