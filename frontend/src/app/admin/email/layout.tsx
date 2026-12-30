import type { ReactNode } from 'react';
import { EmailSchemaProvider } from '@/lib/admin/email/schema';

export default function EmailLayout({ children }: { children: ReactNode }) {
  return <EmailSchemaProvider>{children}</EmailSchemaProvider>;
}
