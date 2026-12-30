import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AdminKit } from './admin-kit';

export const metadata: Metadata = { title: 'Admin kit' };

/** Every part of the admin kit on one page, for developers. Not available in production. */
export default function AdminKitPage() {
  if (process.env.NODE_ENV !== 'development') notFound();
  return <AdminKit />;
}
