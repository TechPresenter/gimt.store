import type { Metadata } from 'next';
import { AccountList } from '@/components/admin/security/users/account-list';

export const metadata: Metadata = { title: 'Accounts & 2FA' };
export default function SecurityUsersPage() {
  return <AccountList />;
}
