import type { Metadata } from 'next';
import { LoginFrame } from '@/components/admin/look/login-frame';
import { getAdminLook } from '@/lib/admin/look/server';
import { STANDARD_LOOK } from '@/lib/admin/look/standard';
import { LoginForm } from './login-form';

export const metadata: Metadata = { title: 'Log in' };

export default async function AdminLoginPage({ searchParams }: PageProps<'/admin/login'>) {
  // ?plain=1: the original design, whatever is set; lookScript() does the same for the colours.
  const { login, logo } = (await searchParams).plain === '1' ? STANDARD_LOOK : await getAdminLook();
  return (
    <main>
      <LoginFrame login={login} logo={logo}>
        <LoginForm />
      </LoginFrame>
    </main>
  );
}
