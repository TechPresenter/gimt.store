import { BadgePercent, Boxes, ClipboardList, FileCheck, Headset, PackageCheck, ReceiptIndianRupee, Truck } from 'lucide-react';
import { BannerCta } from '@/components/sections/banner-parts';
import { QuoteForm } from '@/components/content/quote-form';
import { QUOTE_KINDS } from '@/components/content/quote-kinds';
import { SupportLinks } from '@/components/content/support-links';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { MediaImage } from '@/components/ui/media-image';
import { isoDate } from '@/lib/format';
import { buildMetadata } from '@/lib/seo';
import { getSite, requireFeature } from '@/lib/site';
import { routes } from '@/lib/urls';

const kindOf = (kind: string | string[] | undefined) => QUOTE_KINDS.find((entry) => entry.kind === kind);

export async function generateMetadata({ searchParams }: PageProps<'/bulk-order'>) {
  const picked = kindOf((await searchParams).kind);
  return buildMetadata({
    title: 'Bulk Order for Schools, Colleges and Institutions',
    description: 'Request a quotation for books, stationery, custom book sets, lab and STEM kits in bulk, with special pricing for schools, colleges, libraries and offices.',
    path: routes.bulkOrder(),
    noindex: picked !== undefined,
  });
}

const benefits = (hasGst: boolean) => [
  { Icon: BadgePercent, title: 'Special pricing', text: 'Prices worked out for your quantity.' },
  { Icon: Boxes, title: 'Customized kits', text: 'Sets packed by class, course or lab.' },
  { Icon: ReceiptIndianRupee, title: hasGst ? 'GST invoice' : 'One proper invoice', text: `With your institution’s name and ${hasGst ? 'GSTIN' : 'address'}.` },
  { Icon: Headset, title: 'Institutional support', text: 'Our team helps from list to delivery.' },
];

const STEPS = [
  { Icon: ClipboardList, title: 'Send your list', text: 'Add products and quantities, or simply describe what you need.' },
  { Icon: FileCheck, title: 'Get a quotation', text: 'We check stock and editions and send you a price by e-mail.' },
  { Icon: PackageCheck, title: 'Confirm the order', text: 'Accept the quotation when price and dates suit you.' },
  { Icon: Truck, title: 'Receive it', text: 'Your order is packed and delivered to your campus.' },
];

export default async function BulkOrderPage({ searchParams }: PageProps<'/bulk-order'>) {
  await requireFeature('bulk_orders');
  const picked = kindOf((await searchParams).kind);
  const { settings } = await getSite();
  const copy = picked ?? { kind: 'bulk_order' as const, headline: 'Bulk order for schools and colleges', text: 'Books, stationery, kits and campus supplies in quantity, with special pricing and institutional support.' };
  return (
    <>
      <header className="relative overflow-hidden bg-[radial-gradient(45%_110%_at_75%_60%,var(--p-7467dc,#7467dc)_0%,transparent_100%),linear-gradient(100deg,var(--p-241a78,#241a78),var(--p-3f3aa8,#3f3aa8)_50%,var(--p-8595e4,#8595e4))] text-white">
        <MediaImage src="/images/promo/institution.webp" alt="" width={737} height={406} sizes="620px" className="absolute right-0 bottom-0 h-[88%] w-auto max-w-[52%] object-contain object-right-bottom max-lg:hidden" />
        <div className="container-page relative pt-4 pb-8 sm:pb-11">
          <Breadcrumbs items={[{ name: 'Bulk order', url: routes.bulkOrder() }]} className="[&_*]:text-white!" />
          <h1 className="mt-5 max-w-xl text-3xl leading-[1.12] font-extrabold text-white sm:text-[42px]">{copy.headline}</h1>
          <p className="mt-3 max-w-lg text-[15px] leading-relaxed font-medium sm:text-base">{copy.text}</p>
          <BannerCta href="#quote" tone="yellow" className="mt-5 h-11 rounded-xl px-7 text-base">
            Request a quote
          </BannerCta>
        </div>
      </header>

      <ul className="container-page grid grid-cols-2 gap-3 pt-6 lg:grid-cols-4">
        {benefits(settings.gst_registered).map(({ Icon, title, text }) => (
          <li key={title} className="flex gap-3.5 rounded-2xl border border-line bg-surface p-4 shadow-card max-sm:flex-col max-sm:gap-2">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
              <Icon size={22} aria-hidden />
            </span>
            <span>
              <span className="block font-bold text-ink-950">{title}</span>
              <span className="mt-0.5 block text-[13px] leading-snug text-balance">{text}</span>
            </span>
          </li>
        ))}
      </ul>

      <div className="container-page grid gap-7 py-8 lg:grid-cols-[minmax(0,1fr)_360px]">
        <section id="quote" aria-labelledby="quote-title" className="min-w-0 scroll-mt-40">
          <h2 id="quote-title" className="mb-3 text-2xl">
            Request a quote
          </h2>
          <QuoteForm key={copy.kind} initialKind={copy.kind} today={isoDate(new Date())} offersWhatsApp={settings.whatsapp_updates} hasGst={settings.gst_registered} />
        </section>
        <aside className="space-y-6">
          <section className="rounded-2xl bg-soft p-5">
            <h2 className="text-lg">How it works</h2>
            <ol className="mt-4 space-y-5">
              {STEPS.map(({ Icon, title, text }, i) => (
                <li key={title} className="relative flex gap-3.5">
                  {i < STEPS.length - 1 && <span aria-hidden className="absolute top-11 bottom-[-18px] left-5 w-px bg-brand-200" />}
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-btn text-btn-ink">
                    <Icon size={19} aria-hidden />
                  </span>
                  <span>
                    <span className="block font-bold text-ink-950">{title}</span>
                    <span className="mt-0.5 block text-[13px] leading-relaxed">{text}</span>
                  </span>
                </li>
              ))}
            </ol>
          </section>
          <section>
            <h2 className="mb-3 text-lg">Prefer to talk?</h2>
            <SupportLinks settings={settings} />
          </section>
        </aside>
      </div>
    </>
  );
}
