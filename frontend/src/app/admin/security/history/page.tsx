import type { Metadata } from 'next';
import { SignInHistory } from '@/components/admin/security/history/sign-in-history';

export const metadata: Metadata = { title: 'Sign-in history' };
export default function SignInHistoryPage() {
  return <SignInHistory />;
}
