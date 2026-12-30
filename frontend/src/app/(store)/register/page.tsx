import { AuthShell } from '@/components/auth/auth-shell';
import { MemberRedirect } from '@/components/auth/member-redirect';
import { RegisterForm } from '@/components/auth/register-form';
import { SmartLink } from '@/components/ui/smart-link';
import { buildMetadata } from '@/lib/seo';
import { requireFeature } from '@/lib/site';
import { loginUrl, routes } from '@/lib/urls';

export const generateMetadata = () => buildMetadata({ title: 'Create an account', path: routes.register, noindex: true });

export default async function RegisterPage({ searchParams }: PageProps<'/register'>) {
  await requireFeature('registration');
  const { next: param } = await searchParams;
  const next = typeof param === 'string' ? param : undefined;
  return (
    <AuthShell
      title="Create your account"
      text="It takes a minute. Everything you have saved comes with you."
      footer={
        <>
          Already have an account?{' '}
          <SmartLink href={loginUrl(next)} className="font-semibold text-brand-700 hover:underline">
            Sign in
          </SmartLink>
        </>
      }
    >
      <MemberRedirect next={next}>
        <RegisterForm />
      </MemberRedirect>
    </AuthShell>
  );
}
