import { AuthShell } from '@/components/auth/auth-shell';
import { LoginForm } from '@/components/auth/login-form';
import { MemberRedirect } from '@/components/auth/member-redirect';
import { Feature } from '@/components/providers/features';
import { SmartLink } from '@/components/ui/smart-link';
import { isOn } from '@/lib/design/features';
import { toQuery } from '@/lib/query';
import { buildMetadata } from '@/lib/seo';
import { getSite } from '@/lib/site';
import { routes } from '@/lib/urls';
import { SignInClosed } from './sign-in-closed';

export const generateMetadata = () => buildMetadata({ title: 'Sign in', path: routes.login, noindex: true });

export default async function LoginPage({ searchParams }: PageProps<'/login'>) {
  const { next: param } = await searchParams;
  const next = typeof param === 'string' ? param : undefined;
  const { features, settings } = await getSite();
  if (!isOn(features, 'sign_in')) {
    return (
      <AuthShell title="Signing in is closed for the moment" text="Please try again later. Your account and your orders are safe.">
        {/* Whoever is signed in stays signed in. */}
        <MemberRedirect next={next}>
          <SignInClosed settings={settings} />
        </MemberRedirect>
      </AuthShell>
    );
  }
  return (
    <AuthShell
      title="Welcome back"
      text="Sign in to see your orders and everything you have saved."
      footer={
        <Feature name="registration">
          New to GIMT.Store?{' '}
          <SmartLink href={routes.register + toQuery({ next })} className="font-semibold text-brand-700 hover:underline">
            Create an account
          </SmartLink>
        </Feature>
      }
    >
      <MemberRedirect next={next}>
        <LoginForm />
      </MemberRedirect>
    </AuthShell>
  );
}
