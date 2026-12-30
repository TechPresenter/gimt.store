import type { Metadata } from 'next';
import { BackupPage } from '@/components/admin/security/backups/backup-page';

export const metadata: Metadata = { title: 'Backups' };
export default function BackupsPage() {
  return <BackupPage />;
}
