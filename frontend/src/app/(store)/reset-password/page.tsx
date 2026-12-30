import { AuthShell } from '@/components/auth/auth-shell';
import { ResetForm } from '@/components/auth/reset-form';
import { buildMetadata } from '@/lib/seo';

export const generateMetadata = () => buildMetadata({ title: 'Set a new password', path: '/reset-password', noindex: true });

export default async function ResetPasswordPage({ searchParams }: PageProps<'/reset-password'>) {
  const { token } = await searchParams;
  return (
    <AuthShell title="Set a new password">
      <ResetForm token={typeof token === 'string' ? token : ''} />
    </AuthShell>
  );
}
