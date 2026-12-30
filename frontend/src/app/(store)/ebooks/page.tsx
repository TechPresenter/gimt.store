import { BookOpen, FileText, GraduationCap, LibraryBig, MonitorPlay } from 'lucide-react';
import type { FaqGroup, ProductCard } from '@/types/api';
import { EbookSteps, SubcategoryTiles } from '@/components/shop/category-blocks';
import { FaqBlock } from '@/components/shop/faq-block';
import { listingMetadata, ListingPage, loadListing } from '@/components/shop/listing';
import { QuickFilters } from '@/components/shop/quick-filters';
import { ProductRail } from '@/components/store/product-rail';
import { Button } from '@/components/ui/button';
import { MediaImage } from '@/components/ui/media-image';
import { apiGetOr } from '@/lib/api-server';
import { isOn } from '@/lib/design/features';
import { getSite, requireFeature } from '@/lib/site';
import { routes } from '@/lib/urls';

const source = { base: routes.ebooks, fixed: { type: 'digital' as const } };
const LIBRARY = 'ebooks-digital-learning';

const FORMATS = [
  { Icon: BookOpen, title: 'E-books', text: 'Complete books as PDF files that open on any phone, tablet or laptop.' },
  { Icon: FileText, title: 'Notes and papers', text: 'Short notes, guides and practice papers you can print at home.' },
  { Icon: MonitorPlay, title: 'Recorded courses', text: 'Lessons and worksheets to follow at your own pace.' },
];
const RAILS = [
  { category: 'competitive-exam-ebooks', title: 'Exam e-books', icon: '/images/icons/trophy.webp' },
  { category: 'digital-notes-guides', title: 'Notes and guides', icon: '/images/icons/ebook.webp' },
  { category: 'practice-papers', title: 'Practice papers', icon: '/images/icons/target.webp' },
  { category: 'recorded-courses', title: 'Recorded courses', icon: '/images/icons/bolt.webp' },
];

export async function generateMetadata({ searchParams }: PageProps<'/ebooks'>) {
  const [listing, { features }] = await Promise.all([loadListing(source, searchParams), getSite()]);
  return listingMetadata(listing, {
    title: 'E-books, Notes and Practice Papers to Download',
    description: isOn(features, 'buying')
      ? 'Buy exam e-books, study notes, practice papers and recorded courses. Download right after payment and read on your phone, tablet or laptop.'
      : 'Exam e-books, study notes, practice papers and recorded courses. Read a free sample on your phone, tablet or laptop, and ask us about the title you want.',
    image: '/images/trio/ebooks.webp',
  });
}

export default async function EbooksPage({ searchParams }: PageProps<'/ebooks'>) {
  await requireFeature('ebooks');
  const [listing, { categories, features }, faqs, ...rails] = await Promise.all([
    loadListing(source, searchParams),
    getSite(),
    apiGetOr<FaqGroup[]>('/faqs', []),
    ...RAILS.map(({ category }) => apiGetOr<ProductCard[]>('/products', [], { query: { category, per_page: 14 } })),
  ]);
  const canBuy = isOn(features, 'buying');
  const shelves = categories.find((c) => c.slug === LIBRARY)?.children ?? [];

  return (
    <ListingPage
      listing={listing}
      name="E-books and digital study material"
      breadcrumbs={[{ name: 'E-books', url: routes.ebooks }]}
      heading="The whole digital library"
      header={
        <header className="relative isolate overflow-hidden rounded-2xl bg-linear-to-r from-(--p-2b1470,#2b1470) via-(--p-5a21c4,#5a21c4) to-(--p-8a4df0,#8a4df0) text-white">
          <span aria-hidden className="absolute top-[-30%] right-[4%] -z-10 size-[420px] rounded-full bg-(--p-c9a7ff,#c9a7ff)/35 blur-3xl" />
          <div className="grid items-center gap-x-8 px-5 py-7 sm:px-8 md:grid-cols-[minmax(0,1fr)_auto] md:py-4 lg:px-12">
            <div className="min-w-0 md:py-6">
              <p className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3.5 py-1 text-[13px] font-semibold">
                <GraduationCap size={16} aria-hidden /> GIMT digital library
              </p>
              <h1 className="mt-3 text-[28px] leading-[1.12] font-extrabold text-white sm:text-[38px] lg:text-[44px]">
                E-books to buy, download and <span className="text-sun-400">start studying</span>
              </h1>
              <p className="mt-3 max-w-xl text-sm leading-6 text-white/90 sm:text-base">
                Exam e-books, notes, practice papers and recorded courses. {canBuy ? 'Your files are ready as soon as you pay, and they stay in your library.' : 'Read a free sample, and ask us about the title you want.'}
              </p>
              <div className="mt-5 flex flex-wrap gap-3">
                <Button href="#products" variant="yellow" pill>
                  Browse the library
                </Button>
                <Button href={routes.library} variant="white" icon={<LibraryBig size={17} />}>
                  Open my e-books
                </Button>
              </div>
              <QuickFilters
                dark
                title="Exam"
                options={listing.facets.exams.slice(0, 10).map((e) => ({ key: 'exam', value: e.slug, label: e.name }))}
                className="mt-6"
              />
            </div>
            <MediaImage src="/images/trio/ebooks.webp" alt="" width={720} height={573} sizes="(min-width: 1024px) 400px, 260px" preload className="h-auto w-64 max-md:hidden lg:mr-10 lg:w-96" />
          </div>
        </header>
      }
      footer={<FaqBlock groups={faqs} topic={/e-?book|digital|download/i} title="Questions about e-books" />}
    >
      <EbookSteps />
      <SubcategoryTiles items={shelves} title="What is in the library" />
      {rails.map((products, i) => (
        <ProductRail key={RAILS[i]!.category} label={RAILS[i]!.title} title={RAILS[i]!.title} icon={RAILS[i]!.icon} products={products} viewAll={routes.category(LIBRARY, RAILS[i]!.category)} />
      ))}
      <section className="grid overflow-hidden rounded-2xl border border-line lg:grid-cols-[1fr_1.6fr]">
        <div className="bg-brand-50 p-5 sm:p-7">
          <h2 className="text-xl font-extrabold">Read a free sample first</h2>
          <p className="mt-2 text-sm leading-6">Many titles have a “Read free sample” button on their page. The sample opens in your browser, without an account, so you can check the language and level before you buy.</p>
        </div>
        <ul className="grid gap-5 bg-surface p-5 sm:grid-cols-3 sm:p-7">
          {FORMATS.map(({ Icon, title, text }) => (
            <li key={title} className="flex gap-3 sm:block">
              <Icon size={26} aria-hidden className="shrink-0 text-brand-600" />
              <div>
                <h3 className="text-[15px] sm:mt-2.5">{title}</h3>
                <p className="mt-1 text-[13px] leading-5">{text}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </ListingPage>
  );
}
