import { AuthShell } from '@/components/auth/auth-shell';
import { VerifyEmail } from '@/components/auth/verify-email';
import { buildMetadata } from '@/lib/seo';

export const generateMetadata = () => buildMetadata({ title: 'Confirm your e-mail', path: '/verify-email', noindex: true });

export default async function VerifyEmailPage({ searchParams }: PageProps<'/verify-email'>) {
  const { token } = await searchParams;
  return (
    <AuthShell title="Confirm your e-mail address">
      <VerifyEmail token={typeof token === 'string' ? token : ''} />
    </AuthShell>
  );
}
