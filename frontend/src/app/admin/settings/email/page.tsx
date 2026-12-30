import type { Metadata } from 'next';
import { EmailPage } from '@/components/admin/integrations/email/email-page';

export const metadata: Metadata = { title: 'E-mail server' };
export default function EmailServerPage() {
  return <EmailPage />;
}
