import { contentPageMetadata, loadContentPage } from '@/components/content/content-page';
import { InstitutionCard } from '@/components/content/institution-card';
import { PageHero } from '@/components/content/page-hero';
import { PICTURES } from '@/components/content/pictures';
import { ProsePage } from '@/components/content/prose-page';
import { Feature } from '@/components/providers/features';
import { Button } from '@/components/ui/button';
import { routes } from '@/lib/urls';

export const generateMetadata = () => contentPageMetadata('partnership', routes.partnership);

export default async function PartnershipPage() {
  const page = await loadContentPage('partnership', routes.partnership);
  return (
    <>
      <PageHero crumbs={[{ name: page.title, url: routes.partnership }]} title={page.title} text="Books, stationery, kits and supplies for the whole institution, arranged with one team." picture={PICTURES.campus}>
        <Feature name="bulk_orders">
          <Button href={routes.bulkOrder('partnership')} size="lg">
            Talk to our team
          </Button>
        </Feature>
      </PageHero>
      <ProsePage page={page} aside={<InstitutionCard kind="partnership" />} />
    </>
  );
}
