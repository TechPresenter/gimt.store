import { ArrowRight, BookOpenCheck, Download, ShoppingBag } from 'lucide-react';
import Link from 'next/link';
import type { Brand, CategoryNode, FacetOption, Term, TermType } from '@/types/api';
import { Feature } from '@/components/providers/features';
import { Button } from '@/components/ui/button';
import { Html } from '@/components/ui/html';
import { Icon } from '@/components/ui/icon';
import { MediaImage } from '@/components/ui/media-image';
import { SectionHeading } from '@/components/ui/section-heading';
import { cn } from '@/lib/cn';
import { tone } from '@/lib/design/tones';
import { plural } from '@/lib/format';
import { TName } from '@/lib/i18n';
import { routes, termUrl } from '@/lib/urls';

const TINTS = ['bg-tile-1', 'bg-tile-2', 'bg-tile-8', 'bg-tile-5', 'bg-tile-4', 'bg-tile-9', 'bg-tile-3'];

export function SubcategoryTiles({ items, title = 'Shop by type' }: { items: CategoryNode[]; title?: string }) {
  if (!items.length) return null;
  // Subcategories without artwork of their own come with their parent's: then icons and tints tell them apart.
  const ownArt = new Set(items.map((c) => c.image)).size > 1;
  return (
    <section>
      <SectionHeading title={title} className="mb-3" />
      <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 md:grid-cols-4 xl:grid-cols-7">
        {items.map((c, i) => (
          <li key={c.id}>
            <Link
              href={c.url}
              className={cn('group flex h-full items-center gap-3 rounded-card p-3 transition-shadow hover:shadow-lift xl:flex-col xl:px-3 xl:py-5 xl:text-center', !(ownArt && c.tint) && TINTS[i % TINTS.length])}
              style={ownArt && c.tint ? { backgroundColor: tone(c.tint) } : undefined}
            >
              <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-surface text-brand-600 shadow-card transition-transform group-hover:-translate-y-0.5 xl:size-14">
                {ownArt && c.image ? <MediaImage src={c.image} alt="" width={56} height={56} className="size-9 object-contain xl:size-11" /> : <Icon name={c.icon} size={26} />}
              </span>
              <span className="min-w-0">
                <span className="block text-[13px] leading-snug font-semibold text-ink-950 max-2xl:text-balance sm:text-sm">
                  <TName slug={c.slug}>{c.name}</TName>
                </span>
                {c.product_count > 0 && <span className="mt-0.5 block text-xs text-ink-600">{plural(c.product_count, 'product')}</span>}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

const TERM_TITLES: Partial<Record<TermType, string>> = { class: 'Shop by class', exam: 'Shop by exam', course: 'Shop by course' };

/** Rows of links to class, exam and course pages. */
export function TermLinks({ groups }: { groups: { type: TermType; terms: Term[] }[] }) {
  const filled = groups.filter((g) => g.terms.length);
  if (!filled.length) return null;
  return (
    <section aria-label="Shop by class, exam or course" className="divide-y divide-line rounded-card border border-line bg-soft px-4 sm:px-5">
      {filled.map(({ type, terms }) => (
        <div key={type} className="flex flex-col gap-2 py-3.5 lg:flex-row lg:items-center lg:gap-4">
          <h2 className="w-32 shrink-0 text-sm">{TERM_TITLES[type]}</h2>
          <ul className="scrollbar-none -mx-4 flex min-w-0 gap-2 overflow-x-auto px-4 lg:mx-0 lg:flex-wrap lg:px-0">
            {terms.map((term) => (
              <li key={term.id} className="shrink-0">
                <Link href={termUrl(type, term.slug)} className="flex min-h-9 items-center rounded-full border border-line bg-surface px-3.5 text-[13px] font-medium text-ink-900 transition-colors hover:border-brand-300 xl:max-[1400px]:px-2.5 hover:text-brand-700">
                  {term.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

/** Brands and publishers with the most products here. */
interface BrandStripProps {
  options: FacetOption[];
  brands: Brand[];
  title: string;
}
export const BrandStrip = (props: BrandStripProps) => (
  <Feature name="brands">
    <BrandLinks {...props} />
  </Feature>
);
function BrandLinks({ options, brands, title }: BrandStripProps) {
  const shown = options.slice(0, 9);
  if (shown.length < 3) return null;
  const logos = new Map(brands.map((b) => [b.slug, b.logo]));
  return (
    <section>
      <SectionHeading title={title} viewAll={routes.brands} className="mb-3" />
      <ul className="grid grid-cols-3 gap-2.5 sm:gap-3 md:grid-cols-5 xl:grid-cols-9">
        {shown.map((brand, i) => {
          const logo = logos.get(brand.slug);
          return (
            <li key={brand.slug} className={cn(i >= 6 && 'max-md:hidden', i >= 5 && 'md:max-xl:hidden')}>
              <Link href={routes.brand(brand.slug)} className="flex h-[70px] items-center justify-center rounded-xl border border-line bg-white px-3 text-center text-[13px] leading-tight font-bold text-ink-900 transition hover:border-brand-300 hover:shadow-card">
                {logo ? <MediaImage src={logo} alt={brand.name} width={160} height={60} className="max-h-12 w-auto max-w-full object-contain" /> : brand.name}
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const STEPS = [
  { Icon: ShoppingBag, title: 'Buy', text: 'Pick an e-book, notes or a course and pay online. No delivery charge, no waiting.' },
  { Icon: Download, title: 'Download', text: 'The files appear in your library as soon as the payment is confirmed.' },
  { Icon: BookOpenCheck, title: 'Study', text: 'Open them on your phone, tablet or laptop, and come back to your library any time.' },
];

/** Nothing while visitors cannot buy. */
export function EbookSteps({ title = 'How e-books work', className }: { title?: string; className?: string }) {
  return (
    <Feature name="buying">
      <section className={className}>
        <SectionHeading title={title} icon="/images/icons/ebook.webp" className="mb-3" />
        <ol className="grid gap-3 md:grid-cols-3">
          {STEPS.map(({ Icon: StepIcon, title: step, text }, i) => (
            <li key={step} className="flex gap-4 rounded-card border border-line bg-surface p-4 shadow-card sm:p-5">
              <span className="relative flex size-12 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
                <StepIcon size={24} aria-hidden />
                <span className="absolute -top-1.5 -left-1.5 flex size-5 items-center justify-center rounded-full bg-brand-600 text-[11px] font-bold text-on-brand">{i + 1}</span>
              </span>
              <div>
                <h3 className="text-base">{step}</h3>
                <p className="mt-0.5 text-[13px] leading-5 text-ink-600">{text}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>
    </Feature>
  );
}

export const BulkOrderBanner = () => (
  <Feature name="bulk_orders">
    <BulkOrders />
  </Feature>
);
function BulkOrders() {
  return (
    <section className="relative isolate overflow-hidden rounded-2xl bg-linear-to-r from-(--p-d9e2fc,#d9e2fc) via-(--p-e4e6fd,#e4e6fd) to-(--p-f0e4fd,#f0e4fd) px-5 py-6 sm:px-8 sm:py-8">
      <MediaImage src="/images/promo/institution.webp" alt="" width={737} height={406} sizes="420px" className="absolute right-0 bottom-0 -z-10 h-full w-auto max-w-none object-cover object-left max-md:opacity-25" />
      <h2 className="text-xl font-extrabold text-ink-950 sm:text-2xl">Ordering for a school, college or office?</h2>
      <p className="mt-1.5 max-w-xl text-sm leading-6 text-ink-900/80">Send us your list and quantities. We reply with one quote for everything, and one invoice for your accounts team.</p>
      <Button href={routes.bulkOrder('bulk_order')} pill iconRight={<ArrowRight size={17} />} className="mt-4">
        Request a quote
      </Button>
    </section>
  );
}

/** Admin-written text under a listing. */
export function SeoContent({ html }: { html: string | null }) {
  if (!html) return null;
  return (
    <section className="rounded-2xl bg-soft p-5 sm:p-8">
      <Html html={html} className="prose lg:columns-2 lg:gap-12 [&_:is(h2,h3)]:break-after-avoid [&_p]:break-inside-avoid" />
    </section>
  );
}
