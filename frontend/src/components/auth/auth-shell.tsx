import { BookOpenCheck, Heart, PackageSearch, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { MediaImage } from '@/components/ui/media-image';

const BENEFITS: { Icon: LucideIcon; text: string }[] = [
  { Icon: PackageSearch, text: 'Track every order and download invoices' },
  { Icon: BookOpenCheck, text: 'Read your e-books from your own library' },
  { Icon: Heart, text: 'Find what you have saved on every device' },
];

interface AuthShellProps {
  title: string;
  text?: ReactNode;
  children: ReactNode;
  /** Below the form, e.g. the link to the other form. */
  footer?: ReactNode;
}

/** Two panels: why an account is useful on the left (from lg), the form on the right. */
export function AuthShell({ title, text, children, footer }: AuthShellProps) {
  return (
    <div className="min-h-[60vh] bg-soft">
      <div className="container-page flex justify-center py-6 sm:py-12">
        <div className="grid w-full max-w-lg overflow-hidden rounded-2xl border border-line bg-surface shadow-lift lg:max-w-5xl lg:grid-cols-[1.02fr_1fr]">
          <div className="relative hidden flex-col overflow-hidden bg-hero px-10 pt-11 text-white lg:flex">
            <p className="text-[32px] leading-tight font-extrabold text-balance">
              One account for <span className="text-sun-400">everything you study</span>
            </p>
            <ul className="mt-6 space-y-3.5">
              {BENEFITS.map(({ Icon, text: benefit }) => (
                <li key={benefit} className="flex items-center gap-3 text-[15px]">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white/15">
                    <Icon size={18} aria-hidden />
                  </span>
                  {benefit}
                </li>
              ))}
            </ul>
            <MediaImage src="/images/hero/student.webp" alt="" width={967} height={852} sizes="420px" className="mx-auto mt-auto h-auto w-[380px] max-w-full pt-6" />
          </div>
          <div data-clarity-mask="true" className="flex flex-col justify-center px-5 py-7 sm:px-10 sm:py-10">
            <h1 className="text-2xl leading-tight sm:text-[28px]">{title}</h1>
            {text && <p className="mt-1.5 text-ink-600">{text}</p>}
            <div className="mt-6">{children}</div>
            {footer && <div className="mt-6 border-t border-line pt-5 text-center text-ink-600 empty:hidden">{footer}</div>}
          </div>
        </div>
      </div>
    </div>
  );
}
