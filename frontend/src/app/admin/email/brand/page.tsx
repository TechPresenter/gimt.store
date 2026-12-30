import type { Metadata } from 'next';
import { BrandPage } from '@/components/admin/email/brand/brand-page';

export const metadata: Metadata = { title: 'Mail look & limits' };

export default function Page() {
  return <BrandPage />;
}
