import type { Metadata } from 'next';
import { notFoundOrRedirect } from '@/lib/redirects';

export const metadata: Metadata = { title: 'Page not found' };

/** Every address without a page of its own: old links follow their redirect, the rest get the store's 404. */
export default async function UnknownPage({ params }: PageProps<'/[...slug]'>) {
  const { slug } = await params;
  return notFoundOrRedirect(`/${slug.join('/')}`);
}
