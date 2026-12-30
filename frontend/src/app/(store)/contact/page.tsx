import { Clock, MapPin } from 'lucide-react';
import { ContactForm } from '@/components/content/contact-form';
import { PageHero } from '@/components/content/page-hero';
import { PICTURES } from '@/components/content/pictures';
import { SupportLinks } from '@/components/content/support-links';
import { Feature } from '@/components/providers/features';
import { SmartLink } from '@/components/ui/smart-link';
import { cn } from '@/lib/cn';
import { isOn } from '@/lib/design/features';
import { buildMetadata } from '@/lib/seo';
import { getSite } from '@/lib/site';
import { routes } from '@/lib/urls';

export const generateMetadata = () =>
  buildMetadata({ title: 'Contact Us', description: 'Call, write or send a message to GIMT.Store about an order, a return, an e-book or a school order.', path: routes.contact });

export default async function ContactPage() {
  const { settings, features } = await getSite();
  const hasForm = isOn(features, 'contact_form');
  const { line1, city, state, pincode } = settings.address;
  return (
    <>
      <PageHero crumbs={[{ name: 'Contact', url: routes.contact }]} title="Contact us" text="Ask about an order, a book you cannot find or anything else. We are happy to help." picture={PICTURES.student} />
      <div className={cn('container-page grid gap-7 py-7', hasForm ? 'lg:grid-cols-[minmax(0,1fr)_360px]' : 'max-w-2xl!')}>
        {hasForm && <ContactForm />}
        <aside>
          <h2 className="mb-3 text-lg">Reach us directly</h2>
          <SupportLinks settings={settings} />
          <dl className="mt-5 space-y-4 rounded-2xl bg-soft p-5">
            <div className="flex gap-3">
              <Clock size={20} aria-hidden className="mt-0.5 shrink-0 text-brand-600" />
              <div>
                <dt className="font-bold text-ink-950">Support hours</dt>
                <dd>{settings.support_hours}</dd>
              </div>
            </div>
            {line1 && (
              <div className="flex gap-3">
                <MapPin size={20} aria-hidden className="mt-0.5 shrink-0 text-brand-600" />
                <div>
                  <dt className="font-bold text-ink-950">{settings.store_name}</dt>
                  <dd>
                    {line1}, {city}, {state} {pincode}
                  </dd>
                </div>
              </div>
            )}
          </dl>
          <p className="mt-5">
            <Feature name="help">
              Many answers are already in our{' '}
              <SmartLink href={routes.help} className="font-semibold text-brand-700 hover:underline">
                help center
              </SmartLink>
              .{' '}
            </Feature>
            <Feature name="bulk_orders">
              For quantities, use the{' '}
              <SmartLink href={routes.bulkOrder()} className="font-semibold text-brand-700 hover:underline">
                bulk order form
              </SmartLink>
              .
            </Feature>
          </p>
        </aside>
      </div>
    </>
  );
}
