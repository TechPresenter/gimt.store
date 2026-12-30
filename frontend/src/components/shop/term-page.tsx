import 'server-only';
import type { Metadata } from 'next';
import type { BlogPostCard, ProductCard, ProductListMeta, Term, TermDetail } from '@/types/api';
import { ProductRail } from '@/components/store/product-rail';
import { Pill } from '@/components/ui/badge';
import { Icon } from '@/components/ui/icon';
import { MediaImage } from '@/components/ui/media-image';
import { apiGet, apiGetOr, apiGetWithMeta } from '@/lib/api-server';
import { cn } from '@/lib/cn';
import { isOn } from '@/lib/design/features';
import { toned } from '@/lib/design/paint';
import { plural } from '@/lib/format';
import { notFoundOrRedirect } from '@/lib/redirects';
import { getSite } from '@/lib/site';
import { routes, termUrl } from '@/lib/urls';
import { listingMetadata, ListingPage, loadListing, type Listing } from './listing';
import type { SearchParams } from './listing-query';
import { QuickFilters, type QuickFilter } from './quick-filters';
import { RelatedPosts } from './related-posts';

type PageTerm = 'exam' | 'class' | 'course';

const KIND = {
  exam: { all: 'All exams', index: { name: 'Exams', url: routes.exams }, others: 'Prepare for other exams', suffix: 'Books & E-books', image: '/images/exam/book-stack.webp', size: [894, 656], imageClass: 'w-56 lg:w-72' },
  class: { all: 'All classes', index: null, others: 'Other classes', suffix: 'Books & Study Material', image: '/images/trio/back-to-school.webp', size: [767, 565], imageClass: 'w-60 lg:w-80' },
  course: { all: 'All courses', index: null, others: 'Other courses', suffix: 'Books & Study Material', image: '/images/strip/college-books.webp', size: [241, 172], imageClass: 'w-44 lg:w-52' },
} as const;

const GOALS: Record<PageTerm, string> = {
  exam: 'Guides, solved papers, practice sets and e-books, all in one place.',
  class: 'Textbooks, guides, sample papers and e-books for the whole year.',
  course: 'Textbooks, reference books and notes for every semester.',
};

async function load(type: PageTerm, slug: string, searchParams: SearchParams) {
  const term = await apiGet<TermDetail>(`/terms/${type}/${encodeURIComponent(slug)}`);
  if (!term) return notFoundOrRedirect(termUrl(type, slug));
  const listing = await loadListing({ base: termUrl(type, term.slug), fixed: { [type]: term.slug } }, searchParams);
  return { term, listing, title: `${term.name} ${KIND[type].suffix}` };
}

export async function termMetadata(type: PageTerm, slug: string, searchParams: SearchParams): Promise<Metadata> {
  const { term, listing, title } = await load(type, slug, searchParams);
  return listingMetadata(listing, {
    title: term.seo_title ?? title,
    description: term.seo_description ?? term.description ?? `${title} on GIMT.Store. ${GOALS[type]}`,
  });
}

/** Exam, class and course pages: hero with quick filters, rails per format, the full listing, then reading and links. */
export async function TermPage({ type, slug, searchParams }: { type: PageTerm; slug: string; searchParams: SearchParams }) {
  const { term, listing, title } = await load(type, slug, searchParams);
  const kind = KIND[type];
  const rail = (query: Record<string, string>) =>
    apiGetWithMeta<ProductCard[], ProductListMeta>('/products', { query: { [type]: term.slug, ...query, per_page: 14 } }).then(
      (r) => ({ products: r?.data ?? [], total: r?.meta.total ?? 0 }),
      () => ({ products: [], total: 0 }),
    );
  const [{ features }, combos, books, ebooks, overview, siblings, posts] = await Promise.all([
    getSite(),
    rail({ is_combo: '1' }),
    rail({ type: 'physical', category: 'books-textbooks' }),
    rail({ type: 'digital' }),
    loadListing({ base: listing.base, fixed: { [type]: term.slug } }, Promise.resolve({})),
    apiGetOr<Term[]>('/terms', [], { query: { type } }),
    apiGetOr<BlogPostCard[]>('/blog', []),
  ]);
  const others = siblings.filter((t) => t.id !== term.id && t.product_count > 0);
  const base = listing.base;

  return (
    <ListingPage
      listing={listing}
      name={title}
      breadcrumbs={[...(kind.index ? [kind.index] : []), { name: term.name, url: base }]}
      heading={`Everything for ${term.name}`}
      header={<Hero type={type} term={term} title={title} overview={overview} combos={combos.total} />}
      footer={
        <>
          <RelatedPosts posts={posts} words={[term.name, term.slug]} topic={type === 'exam' ? 'Exam preparation' : undefined} title={`Reading for ${term.name}`} />
          {others.length > 0 && (
            <nav aria-label={kind.others}>
              <h2 className="mb-3 text-lg sm:text-xl">{kind.others}</h2>
              <ul className="flex flex-wrap gap-2">
                {others.map((t) => (
                  <li key={t.id}>
                    <Pill href={termUrl(type, t.slug)}>{t.name}</Pill>
                  </li>
                ))}
              </ul>
            </nav>
          )}
        </>
      }
    >
      <ProductRail label={`${term.name} combo packs`} title={`${term.name} combo packs`} icon="/images/icons/trophy.webp" products={combos.products} viewAll={`${base}?is_combo=1#products`} />
      <ProductRail label={`${term.name} books`} title={`${term.name} books`} icon="/images/icons/target.webp" products={books.products} viewAll={`${base}?category=books-textbooks#products`} />
      <ProductRail label={`${term.name} e-books`} title={`${term.name} e-books and notes`} icon="/images/icons/ebook.webp" subtitle={isOn(features, 'buying') ? 'Download right after payment' : undefined} products={ebooks.products} viewAll={`${base}?type=digital#products`} />
    </ListingPage>
  );
}

function Hero({ type, term, title, overview, combos }: { type: PageTerm; term: TermDetail; title: string; overview: Listing; combos: number }) {
  const dark = type === 'exam';
  const { image, size, imageClass } = KIND[type];
  const { types, subjects, boards } = overview.facets;
  const count = (slug: string) => types.find((t) => t.slug === slug)?.count ?? 0;
  const formats: QuickFilter[] = [
    ...(count('physical') && count('digital')
      ? [
          { key: 'type' as const, value: 'physical', label: 'Printed' },
          { key: 'type' as const, value: 'digital', label: 'E-books' },
        ]
      : []),
    ...(combos ? [{ key: 'is_combo' as const, value: '1', label: 'Combo packs' }] : []),
    ...(type === 'class' ? boards.map((b) => ({ key: 'board' as const, value: b.slug, label: b.name })) : []),
  ];
  const facts = [plural(overview.total, 'title'), count('digital') > 0 && plural(count('digital'), 'e-book'), combos > 0 && plural(combos, 'combo pack')].filter(Boolean);
  const text = term.description ?? term.tagline ?? GOALS[type];

  return (
    <header
      className={cn('relative isolate overflow-hidden rounded-2xl', dark && 'bg-exam')}
      style={dark ? undefined : { backgroundImage: type === 'class' ? 'linear-gradient(100deg, #fff3cf 0%, #ffe3a1 45%, #cfe2ff 100%)' : toned('linear-gradient(100deg, #e6edff 0%, #ccd8fd 50%, #dcc6fd 100%)') }}
    >
      {dark && <MediaImage src="/images/exam/parliament.webp" alt="" width={570} height={612} className="absolute right-0 bottom-0 -z-10 h-full w-auto opacity-60 [mix-blend-mode:var(--art-blend,normal)] max-lg:hidden" />}
      <div className="grid items-end gap-x-8 px-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:px-8 lg:px-12">
        <div className="min-w-0 self-center py-6 sm:py-8">
          <p className={cn('flex flex-wrap items-center gap-x-2 text-[13px] font-semibold', dark ? 'text-white/85' : 'text-ink-900/75')}>
            <Icon slug={term.slug} name={term.icon} size={16} />
            {overview.total > 0 && facts.join(' · ')}
          </p>
          <h1 className={cn('mt-1.5 text-[26px] leading-[1.15] font-extrabold sm:text-[34px] lg:text-[40px]', dark ? 'text-white' : 'text-ink-950')}>
            {dark ? (
              <>
                <span className="text-sun-400">{term.name}</span> {KIND[type].suffix}
              </>
            ) : (
              title
            )}
          </h1>
          <p className={cn('mt-2 max-w-2xl text-sm leading-6 sm:text-base', dark ? 'text-white/90' : 'text-ink-900/80')}>{text}</p>
          <div className="mt-4 space-y-2.5">
            <QuickFilters title="Subject" dark={dark} options={subjects.slice(0, 12).map((s) => ({ key: 'subject', value: s.slug, label: s.name }))} />
            <QuickFilters title="Show" dark={dark} options={formats} />
          </div>
        </div>
        <MediaImage src={image} alt="" width={size[0]} height={size[1]} sizes="(min-width: 1024px) 320px, 240px" preload className={cn('h-auto max-sm:hidden lg:mr-24', type === 'course' && 'self-center', imageClass)} />
      </div>
    </header>
  );
}
