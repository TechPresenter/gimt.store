import { ArrowRight, GraduationCap } from 'lucide-react';
import Link from 'next/link';
import type { ProductCard, Term } from '@/types/api';
import { PageHero } from '@/components/content/page-hero';
import { PICTURES } from '@/components/content/pictures';
import { ProductRail } from '@/components/store/product-rail';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Icon } from '@/components/ui/icon';
import { apiGet, apiGetOr } from '@/lib/api-server';
import { plural } from '@/lib/format';
import { TName } from '@/lib/i18n';
import { buildMetadata } from '@/lib/seo';
import { requireFeature } from '@/lib/site';
import { routes } from '@/lib/urls';

export const generateMetadata = () =>
  buildMetadata({
    title: 'Competitive Exam Books: UPSC, SSC, Banking, Railway and More',
    description: 'Find books, practice sets and e-books for UPSC, SSC, banking, railway, teaching, defence, state, engineering, medical and management exams.',
    path: routes.exams,
  });

/** "State Exams" → "State Exam books" */
const shelfTitle = ({ name }: Term) => `${name.replace(/ Exams$/, ' Exam')} books`;

export default async function ExamsPage() {
  await requireFeature('exams');
  const exams = (await apiGet<Term[]>('/terms', { query: { type: 'exam' } })) ?? [];
  const popular = exams.filter((exam) => exam.is_popular && exam.product_count > 0);
  const shelves = await Promise.all(popular.map(async (exam) => ({ exam, books: await apiGetOr<ProductCard[]>('/products', [], { query: { exam: exam.slug, category: 'books-textbooks', sort: 'popular', per_page: 10 } }) })));
  return (
    <>
      <PageHero crumbs={[{ name: 'Exams', url: routes.exams }]} title="Books by exam" text="Choose your exam to see guides, practice sets, previous papers and e-books for it." picture={PICTURES.examStack} />
      <div className="container-page py-7">
        {exams.length === 0 && <EmptyState icon={<GraduationCap />} title="No exams to show yet" text="Look through all competitive exam books instead." action={<Button href={routes.category('books-textbooks', 'competitive-exam-books')}>Competitive exam books</Button>} />}
        <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
          {exams.map((exam) => (
            <li key={exam.id}>
              <Link href={routes.exam(exam.slug)} className="group flex h-full flex-col rounded-2xl border border-line bg-surface p-4 transition hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-lift">
                <span className="flex size-11 items-center justify-center rounded-xl bg-brand-50 text-brand-700 transition-colors group-hover:bg-brand-600 group-hover:text-on-brand">
                  <Icon slug={exam.slug} name={exam.icon} size={22} />
                </span>
                <h2 className="mt-3 text-base leading-tight">
                  <TName slug={exam.slug}>{exam.name}</TName>
                </h2>
                {exam.tagline && <p className="mt-1 line-clamp-2 text-[13px] leading-snug">{exam.tagline}</p>}
                <span className="mt-auto flex items-center gap-1.5 pt-3 text-[13px] font-semibold text-brand-700">
                  {exam.product_count > 0 ? plural(exam.product_count, 'title') : 'Coming soon'}
                  <ArrowRight size={15} aria-hidden />
                </span>
              </Link>
            </li>
          ))}
        </ul>
        {shelves.map(({ exam, books }) => (
          <ProductRail
            key={exam.id}
            label={shelfTitle(exam)}
            title={shelfTitle(exam)}
            icon={<Icon slug={exam.slug} name={exam.icon} size={24} />}
            products={books}
            viewAll={routes.exam(exam.slug)}
            className="mt-9"
          />
        ))}
      </div>
    </>
  );
}
