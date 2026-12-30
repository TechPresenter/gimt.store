import { Mail, Phone } from 'lucide-react';
import type { ReactNode } from 'react';
import { buttonClass } from '@/components/ui/button';
import { SmartLink } from '@/components/ui/smart-link';
import { phoneHref } from '@/lib/urls';
import type { SiteSettings } from '@/types/api';

const Contact = ({ href, children }: { href: string; children: ReactNode }) => (
  <SmartLink href={href} className={buttonClass({ variant: 'outline', size: 'lg', full: true })}>
    {children}
  </SmartLink>
);

/** In place of the form while nobody can sign in. */
export function SignInClosed({ settings: { support_phone: phone, support_email: email } }: { settings: SiteSettings }) {
  if (!phone && !email) return null;
  return (
    <>
      <p className="font-semibold text-ink-900">Do you need help? We are still here for you.</p>
      <div className="mt-3 grid gap-2.5">
        {phone && (
          <Contact href={phoneHref(phone)}>
            <Phone size={18} aria-hidden /> {phone}
          </Contact>
        )}
        {email && (
          <Contact href={`mailto:${email}`}>
            <Mail size={18} aria-hidden /> <span className="min-w-0 break-words">{email}</span>
          </Contact>
        )}
      </div>
    </>
  );
}
