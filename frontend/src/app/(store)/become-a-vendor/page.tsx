import { ClipboardCheck, IndianRupee, Store } from 'lucide-react';
import { PageHero } from '@/components/content/page-hero';
import { PICTURES } from '@/components/content/pictures';
import { VendorForm } from '@/components/content/vendor-form';
import { buildMetadata } from '@/lib/seo';
import { requireFeature } from '@/lib/site';
import { routes } from '@/lib/urls';

export const generateMetadata = () =>
  buildMetadata({
    title: 'Become a Vendor or Supplier',
    description: 'Publishers, distributors and makers of stationery, kits and school supplies can apply to supply GIMT.Store.',
    path: routes.vendor,
  });

const STEPS = [
  { Icon: ClipboardCheck, title: '1. Apply', text: 'Tell us about your business and what you supply.' },
  { Icon: Store, title: '2. Review', text: 'Our team looks at your range and contacts you to agree on terms.' },
  { Icon: IndianRupee, title: '3. Supply', text: 'We send purchase orders for your products and settle your invoices as agreed.' },
];

export default async function BecomeVendorPage() {
  await requireFeature('vendor_applications');
  return (
    <>
      <PageHero
        crumbs={[{ name: 'Become a vendor', url: routes.vendor }]}
        title="Supply your products through GIMT.Store"
        text="We work with publishers, distributors and makers of stationery, school supplies, electronics and learning kits."
        picture={PICTURES.stationery}
      />
      <div className="container-page grid gap-7 py-7 lg:grid-cols-[minmax(0,1fr)_340px]">
        <VendorForm />
        <aside className="lg:order-none">
          <h2 className="mb-3 text-lg">How it works</h2>
          <ol className="space-y-3">
            {STEPS.map(({ Icon, title, text }) => (
              <li key={title} className="flex gap-3.5 rounded-2xl border border-line bg-surface p-4 shadow-card">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                  <Icon size={21} aria-hidden />
                </span>
                <span>
                  <span className="block font-bold text-ink-950">{title}</span>
                  <span className="mt-0.5 block text-[13px] leading-relaxed">{text}</span>
                </span>
              </li>
            ))}
          </ol>
        </aside>
      </div>
    </>
  );
}
