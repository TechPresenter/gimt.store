import type { Metadata } from 'next';
import { PolicyPage } from '@/components/admin/security/policy/policy-page';

export const metadata: Metadata = { title: 'Sign-in policy' };
export default function SignInPolicyPage() {
  return <PolicyPage />;
}
