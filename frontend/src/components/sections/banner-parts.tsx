import { ArrowRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { SmartLink } from '@/components/ui/smart-link';
import { cn } from '@/lib/cn';

const CTA_TONES = {
  yellow: 'bg-sun-400 text-sun-ink shadow-card hover:bg-sun-500',
  white: 'bg-white text-ink-950 shadow-card hover:bg-brand-50',
  purple: 'bg-linear-to-r from-cta-from to-cta-to text-btn-ink btn-ring shadow-card hover:from-cta-from-hover hover:to-cta-to-hover',
  clear: 'border border-current/60 bg-white/12 hover:bg-white/22',
} as const;

interface BannerCtaProps {
  href: string;
  tone: keyof typeof CTA_TONES;
  /** Stretches the link over the whole card. */
  cover?: boolean;
  className?: string;
  children: ReactNode;
}

/** The arrow button of every banner. */
export function BannerCta({ href, tone, cover, className, children }: BannerCtaProps) {
  return (
    <SmartLink
      href={href}
      data-btn
      className={cn(
        'group/cta inline-flex w-fit items-center justify-center gap-[0.6em] font-bold whitespace-nowrap transition duration-150',
        cover && 'after:absolute after:inset-0',
        CTA_TONES[tone],
        className,
      )}
    >
      {children}
      <ArrowRight aria-hidden className="size-[1.2em] transition-transform duration-200 group-hover/cta:translate-x-0.5" />
    </SmartLink>
  );
}

export const Crown = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 68 60" fill="none" stroke="currentColor" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round" aria-hidden className={cn('text-sun-400', className)}>
    <path d="M14 53 5 25l17 8 9-25 14 21 18-19-3 32Z" />
    <circle cx="5" cy="22" r="2.5" fill="currentColor" />
    <circle cx="31" cy="6" r="2.5" fill="currentColor" />
    <circle cx="63" cy="8" r="2.5" fill="currentColor" />
  </svg>
);

export const Sparks = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 54 78" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" aria-hidden className={cn('text-white', className)}>
    <path d="M5 31 32 4M13 48l37-10M16 63l24 8" />
  </svg>
);
