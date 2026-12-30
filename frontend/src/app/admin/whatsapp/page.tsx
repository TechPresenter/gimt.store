import type { Metadata } from 'next';
import { WhatsAppPage } from '@/components/admin/integrations/whatsapp/whatsapp-page';

export const metadata: Metadata = { title: 'WhatsApp' };
export default function AdminWhatsAppPage() {
  return <WhatsAppPage />;
}
