import Link from 'next/link';
import { contentPageMetadata, loadContentPage } from '@/components/content/content-page';
import { PageHero } from '@/components/content/page-hero';
import { ProsePage } from '@/components/content/prose-page';
import { cn } from '@/lib/cn';
import { notFoundOrRedirect } from '@/lib/redirects';
import { routes } from '@/lib/urls';

/** Last part of the address → slug in the API. */
const POLICIES = new Map([
  ['shipping', { page: 'shipping-policy', label: 'Shipping policy' }],
  ['returns', { page: 'returns-policy', label: 'Returns and refunds' }],
  ['terms', { page: 'terms', label: 'Terms and conditions' }],
  ['privacy', { page: 'privacy', label: 'Privacy policy' }],
]);

const pathOf = (slug: string) => `/policies/${slug}`;

async function pageSlug(slug: string) {
  return POLICIES.get(slug)?.page ?? notFoundOrRedirect(pathOf(slug));
}

export async function generateMetadata({ params }: PageProps<'/policies/[slug]'>) {
  const { slug } = await params;
  return contentPageMetadata(await pageSlug(slug), pathOf(slug));
}

export default async function PolicyPage({ params }: PageProps<'/policies/[slug]'>) {
  const { slug } = await params;
  const page = await loadContentPage(await pageSlug(slug), pathOf(slug));
  return (
    <>
      <PageHero crumbs={[{ name: page.title, url: pathOf(slug) }]} title={page.title} />
      <ProsePage
        page={page}
        aside={
          <nav aria-label="Policies" className="rounded-2xl border border-line bg-surface p-3 shadow-card lg:sticky lg:top-40">
            <h2 className="px-3 pt-1 pb-2 text-base">Store policies</h2>
            <ul>
              {[...POLICIES].map(([key, { label }]) => (
                <li key={key}>
                  <Link
                    href={pathOf(key)}
                    aria-current={key === slug ? 'page' : undefined}
                    className={cn('flex min-h-11 items-center rounded-lg px-3 font-medium', key === slug ? 'bg-brand-50 text-brand-700' : 'text-ink-900 hover:bg-soft hover:text-brand-700')}
                  >
                    {label}
                  </Link>
                </li>
              ))}
              <li>
                <Link href={routes.contact} className="flex min-h-11 items-center rounded-lg px-3 font-medium text-ink-900 hover:bg-soft hover:text-brand-700">
                  Questions? Contact us
                </Link>
              </li>
            </ul>
          </nav>
        }
      />
    </>
  );
}
