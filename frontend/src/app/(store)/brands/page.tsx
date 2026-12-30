import { Store } from 'lucide-react';
import Link from 'next/link';
import type { Brand } from '@/types/api';
import { PageHero } from '@/components/content/page-hero';
import { PICTURES } from '@/components/content/pictures';
import { BrandRow } from '@/components/sections/brands';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { SectionHeading } from '@/components/ui/section-heading';
import { apiGet } from '@/lib/api-server';
import { buildMetadata } from '@/lib/seo';
import { requireFeature } from '@/lib/site';
import { routes } from '@/lib/urls';

export const generateMetadata = () =>
  buildMetadata({
    title: 'Brands and Publishers A to Z',
    description: 'All publishers and brands at GIMT.Store from A to Z, including NCERT, McGraw Hill, Pearson, Arihant, Oswaal, S. Chand, Wiley and Oxford University Press.',
    path: routes.brands,
  });

const initial = ({ name }: Brand) => (/^[a-z]/i.test(name) ? name.charAt(0).toUpperCase() : '#');

export default async function BrandsPage() {
  await requireFeature('brands');
  const brands = ((await apiGet<Brand[]>('/brands')) ?? []).toSorted((a, b) => a.name.localeCompare(b.name, 'en'));
  const letters = [...new Set(brands.map(initial))];
  const withLogo = brands.filter((brand) => brand.logo).slice(0, 9);
  return (
    <>
      <PageHero crumbs={[{ name: 'Brands and publishers', url: routes.brands }]} title="Brands and publishers" text="Find a publisher or brand by its first letter." picture={PICTURES.books} />
      <div className="container-page py-7">
        {brands.length === 0 && <EmptyState icon={<Store />} title="No brands to show yet" action={<Button href={routes.shop}>See all products</Button>} />}
        {withLogo.length > 0 && (
          <section className="mb-8">
            <SectionHeading title="Popular publishers" />
            <BrandRow brands={withLogo} />
          </section>
        )}
        {letters.length > 0 && (
          <nav aria-label="Letters" className="mb-6 flex flex-wrap gap-1.5">
            {letters.map((letter) => (
              <a key={letter} href={`#brands-${letter}`} data-progress="off" className="flex size-10 items-center justify-center rounded-lg border border-line bg-surface font-bold text-ink-900 hover:border-brand-400 hover:bg-brand-50 hover:text-brand-700">
                {letter}
              </a>
            ))}
          </nav>
        )}
        <div className="gap-6 md:columns-2 xl:columns-3">
          {letters.map((letter) => (
            <section key={letter} id={`brands-${letter}`} aria-label={`Brands with ${letter}`} className="mb-4 flex break-inside-avoid scroll-mt-40 gap-3 rounded-2xl border border-line bg-surface p-4">
              <h2 className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-xl font-extrabold text-brand-700">{letter}</h2>
              <ul className="min-w-0 flex-1">
                {brands
                  .filter((brand) => initial(brand) === letter)
                  .map(({ id, slug, name, product_count }) => (
                    <li key={id}>
                      <Link href={routes.brand(slug)} className="flex min-h-10 items-center justify-between gap-3 rounded-lg px-2 text-[15px] font-medium text-ink-900 hover:bg-brand-50 hover:text-brand-700">
                        {name}
                        {product_count > 0 && <span className="text-xs text-ink-500">{product_count}</span>}
                      </Link>
                    </li>
                  ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </>
  );
}
