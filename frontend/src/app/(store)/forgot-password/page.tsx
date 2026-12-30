import { AuthShell } from '@/components/auth/auth-shell';
import { ForgotForm } from '@/components/auth/forgot-form';
import { SmartLink } from '@/components/ui/smart-link';
import { buildMetadata } from '@/lib/seo';
import { routes } from '@/lib/urls';

export const generateMetadata = () => buildMetadata({ title: 'Forgot password', path: routes.forgotPassword, noindex: true });

export default function ForgotPasswordPage() {
  return (
    <AuthShell
      title="Forgot your password?"
      text="Enter your e-mail address and we will send you a link to set a new one."
      footer={
        <SmartLink href={routes.login} className="font-semibold text-brand-700 hover:underline">
          Back to sign in
        </SmartLink>
      }
    >
      <ForgotForm />
    </AuthShell>
  );
}
