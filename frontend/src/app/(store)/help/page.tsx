import { CircleHelp } from 'lucide-react';
import type { FaqGroup } from '@/types/api';
import { FaqBrowser } from '@/components/content/faq-browser';
import { PageHero } from '@/components/content/page-hero';
import { PICTURES } from '@/components/content/pictures';
import { SupportLinks } from '@/components/content/support-links';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { JsonLd } from '@/components/ui/json-ld';
import { apiGetOr } from '@/lib/api-server';
import { isOn } from '@/lib/design/features';
import { faqLd } from '@/lib/json-ld';
import { buildMetadata } from '@/lib/seo';
import { getSite, requireFeature } from '@/lib/site';
import { routes } from '@/lib/urls';

export const generateMetadata = () =>
  buildMetadata({
    title: 'Help Center and FAQs',
    description: 'Answers about orders, payment, delivery, returns, e-books, bulk orders and your account at GIMT.Store.',
    path: routes.help,
  });

export default async function HelpPage() {
  await requireFeature('help');
  const [groups, { settings, features }] = await Promise.all([apiGetOr<FaqGroup[]>('/faqs', []), getSite()]);
  return (
    <>
      {groups.length > 0 && <JsonLd data={faqLd(groups)} />}
      <PageHero crumbs={[{ name: 'Help', url: routes.help }]} title="How can we help you?" text="Find quick answers about orders, delivery, returns, payment and e-books." picture={PICTURES.student} />
      <div className="container-page grid gap-8 py-7 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0">
          {!isOn(features, 'buying') && (
            <Alert title="You cannot order on the website at the moment" className="mb-5">
              Choose “Enquire now” on a product and we will help you. The answers about orders and payment apply once ordering opens.
            </Alert>
          )}
          {groups.length > 0 ? (
            <FaqBrowser groups={groups} />
          ) : (
            <EmptyState icon={<CircleHelp />} title="Our answers are not available right now" text="Write to us and we will help you." action={<Button href={routes.contact}>Contact us</Button>} />
          )}
        </div>
        <aside>
          <h2 className="mb-3 text-lg">Still need help?</h2>
          <SupportLinks settings={settings} selfService />
        </aside>
      </div>
    </>
  );
}
