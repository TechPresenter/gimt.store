import type { Metadata } from 'next';
import { TemplatesPage } from '@/components/admin/email/template/templates-page';

export const metadata: Metadata = { title: 'Shop mails' };

export default function Page() {
  return <TemplatesPage />;
}
