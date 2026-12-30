import type { ReactNode } from 'react';
import type { Author, ProductDetail, TermType } from '@/types/api';
import type { LayoutDesign } from '@/types/design';
import { AuthorPortrait } from '@/components/shop/author-portrait';
import { Accordion } from '@/components/ui/accordion';
import { Html } from '@/components/ui/html';
import { LinkIfLive, LiveLink } from '@/components/ui/live-link';
import { CopyButton } from '@/components/ui/copy-button';
import { MediaImage } from '@/components/ui/media-image';
import { buttonClass } from '@/components/ui/button';
import { TabList, TabPanel, Tabs } from '@/components/ui/tabs';
import { fileSize, plural } from '@/lib/format';
import { routes, termUrl } from '@/lib/urls';

const TERM_LABELS: Record<TermType, string> = { class: 'Class', course: 'Course', exam: 'Exam', subject: 'Subject', board: 'Board', language: 'Language' };

interface Spec {
  label: string;
  value: ReactNode;
}

const links = (items: { name: string; url: string }[]) =>
  items.map((item, i) => (
    <span key={item.url}>
      {i > 0 && ', '}
      <LiveLink href={item.url} className="font-medium text-brand-700 hover:underline">
        {item.name}
      </LiveLink>
    </span>
  ));

function specRows(p: ProductDetail): Spec[] {
  const { book, digital } = p;
  const isbn = (value: string) => (
    <span className="inline-flex flex-wrap items-center gap-1">
      {value} <CopyButton text={value} />
    </span>
  );
  const terms = (['class', 'course', 'exam', 'subject', 'board', 'language'] as const).flatMap((type) => {
    const items = p.terms.filter((t) => t.type === type);
    return items.length && !(type === 'language' && book?.language) ? [{ label: TERM_LABELS[type], value: links(items.map((t) => ({ name: t.name, url: termUrl(type, t.slug) }))) }] : [];
  });
  const rows: (Spec | false | null | undefined | '' | 0)[] = [
    book?.isbn13 && { label: 'ISBN-13', value: isbn(book.isbn13) },
    book?.isbn10 && { label: 'ISBN-10', value: isbn(book.isbn10) },
    p.author_list.length > 0 && { label: p.author_list.length > 1 ? 'Authors' : 'Author', value: links(p.author_list.map((a) => ({ name: a.name, url: routes.author(a.slug) }))) },
    p.brand_detail && { label: p.brand_detail.kind === 'publisher' ? 'Publisher' : 'Brand', value: links([{ name: p.brand_detail.name, url: routes.brand(p.brand_detail.slug) }]) },
    book?.edition && { label: 'Edition', value: book.edition },
    book?.publication_year && { label: 'Published in', value: book.publication_year },
    book?.language && { label: 'Language', value: book.language },
    book?.pages && { label: 'Pages', value: book.pages },
    book?.binding && { label: 'Binding', value: book.binding },
    digital && digital.formats.length > 0 && { label: 'Format', value: digital.formats.join(', ') },
    digital && digital.total_bytes > 0 && { label: 'Download size', value: `${fileSize(digital.total_bytes)}${digital.file_count > 1 ? ` in ${plural(digital.file_count, 'file')}` : ''}` },
    ...p.specs,
    ...terms,
    p.type === 'physical' && p.weight_grams > 0 && { label: 'Weight', value: p.weight_grams < 1000 ? `${p.weight_grams} g` : `${p.weight_grams / 1000} kg` },
    { label: 'SKU', value: p.sku },
  ];
  // The catalogue may repeat a book field as a free specification: the first one stays.
  const seen = new Set<string>();
  return rows.filter((row): row is Spec => !!row && !seen.has(row.label.toLowerCase()) && !!seen.add(row.label.toLowerCase()));
}

interface DetailsProps {
  product: ProductDetail;
  authors: Author[];
  /** Theme settings: behind tabs, in rows that open, or everything below each other. */
  layout: LayoutDesign['product']['details'];
}

/** Description, specifications, authors and publisher. In every layout all of it is in the HTML. */
export function Details({ product: p, authors, layout }: DetailsProps) {
  const brand = p.brand_detail;
  const text = p.description ? <Html html={p.description} className="prose max-w-4xl" /> : p.short_description && <p className="max-w-4xl text-[15px] leading-7">{p.short_description}</p>;
  const parts: { value: string; label: string; content: ReactNode }[] = [
    { value: 'description', label: 'Description', content: text },
    { value: 'specs', label: 'Specifications', content: <Specs rows={specRows(p)} /> },
    { value: 'author', label: authors.length > 1 ? 'Authors' : 'Author', content: authors.length > 0 && <Authors authors={authors} /> },
    { value: 'brand', label: brand?.kind === 'publisher' ? 'Publisher' : 'Brand', content: brand && <Brand brand={brand} /> },
  ].filter(({ content }) => content);

  if (layout === 'accordion') {
    return (
      <section aria-label="Product details">
        <Accordion items={parts.map(({ label, content }, i) => ({ title: <h2 className="text-base">{label}</h2>, content, defaultOpen: i === 0 }))} />
      </section>
    );
  }
  if (layout === 'open') {
    return (
      <section aria-label="Product details" className="divide-y divide-line rounded-2xl border border-line bg-surface px-4 shadow-card sm:px-6">
        {parts.map(({ value, label, content }) => (
          <div key={value} className="py-5 sm:py-6">
            <h2 className="mb-3 text-lg sm:text-xl">{label}</h2>
            {content}
          </div>
        ))}
      </section>
    );
  }
  return (
    <section aria-label="Product details" className="rounded-2xl border border-line bg-surface px-4 pt-2 pb-5 shadow-card sm:px-6 sm:pb-6">
      <Tabs defaultValue={parts[0]!.value}>
        <TabList label="Product details" look="underline" tabs={parts} className="mb-5" />
        {parts.map(({ value, content }) => (
          <TabPanel key={value} value={value}>
            {content}
          </TabPanel>
        ))}
      </Tabs>
    </section>
  );
}

const Specs = ({ rows }: { rows: Spec[] }) => (
  <dl className="grid gap-x-10 text-sm md:grid-cols-2">
    {rows.map((row) => (
      <div key={row.label} className="flex min-h-11 items-center gap-4 border-b border-line py-2">
        <dt className="w-32 shrink-0 text-ink-500 sm:w-40">{row.label}</dt>
        <dd className="min-w-0 flex-1 [overflow-wrap:anywhere] text-ink-900">{row.value}</dd>
      </div>
    ))}
  </dl>
);

const Authors = ({ authors }: { authors: Author[] }) => (
  <div className="space-y-6">
    {authors.map((author) => (
      <div key={author.id} className="flex items-start gap-4">
        <AuthorPortrait name={author.name} photo={author.photo} className="size-14 text-lg sm:size-16" />
        <div className="max-w-3xl">
          <h3 className="text-base">{author.name}</h3>
          {author.bio && <p className="mt-1 text-sm leading-6">{author.bio}</p>}
          <LinkIfLive href={routes.author(author.slug)} className="mt-1.5 inline-flex min-h-8 items-center text-[13px] font-semibold text-brand-700 hover:underline">
            See {author.product_count > 1 ? `all ${author.product_count} titles` : 'the author page'}
          </LinkIfLive>
        </div>
      </div>
    ))}
  </div>
);

const Brand = ({ brand }: { brand: NonNullable<ProductDetail['brand_detail']> }) => (
  <div className="flex flex-col items-start gap-4 sm:flex-row">
    {brand.logo && <MediaImage src={brand.logo} alt={`${brand.name} logo`} width={160} height={90} className="h-20 w-32 shrink-0 rounded-xl border border-line object-contain p-2" />}
    <div className="max-w-3xl">
      <h3 className="text-base">{brand.name}</h3>
      {brand.description && <p className="mt-1 text-sm leading-6">{brand.description}</p>}
      <LinkIfLive data-btn href={routes.brand(brand.slug)} className={buttonClass({ variant: 'outline', size: 'sm' }, 'mt-3')}>
        More from {brand.name}
      </LinkIfLive>
    </div>
  </div>
);
