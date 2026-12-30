import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Kit } from './kit';

export const metadata: Metadata = { title: 'Component kit', robots: { index: false } };

/** Every shared component on one page, for visual checks. Development only. */
export default function KitPage() {
  if (process.env.NODE_ENV === 'production') notFound();
  return <Kit deadline={new Date(Date.now() + 9.4 * 3_600_000).toISOString()} />;
}
