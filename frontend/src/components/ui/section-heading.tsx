import { ArrowRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { T } from '@/lib/i18n';
import { cn } from '@/lib/cn';
import { MediaImage } from './media-image';
import { LinkIfLive } from './live-link';

/** Gone while the pages it leads to are switched off. */
export function ViewAllLink({ href, children, className }: { href: string; children?: ReactNode; className?: string }) {
  return (
    <LinkIfLive href={href} className={cn('inline-flex min-h-8 shrink-0 items-center gap-1.5 text-[13px] font-semibold text-(--sec-link,var(--color-brand-700)) hover:text-(--sec-link,var(--color-brand-900)) hover:underline', className)}>
      {children ?? <T k="common.viewAll" />}
      <ArrowRight size={16} aria-hidden />
    </LinkIfLive>
  );
}

interface SectionHeadingProps {
  title: ReactNode;
  /** "/images/icons/fire.webp" or an element. */
  icon?: string | ReactNode;
  subtitle?: ReactNode;
  viewAll?: string;
  viewAllLabel?: ReactNode;
  /** Beside the title: chips or a TabList. */
  children?: ReactNode;
  id?: string;
  /** h1 when it is the title of the page. */
  as?: 'h1' | 'h2';
  className?: string;
}

const iconNode = (icon: SectionHeadingProps['icon'], size: number) =>
  typeof icon === 'string' ? <MediaImage src={icon} alt="" width={size} height={size} className="shrink-0 object-contain" style={{ width: size, height: size }} /> : icon;

/** Icon, title, optional chips and "View All", as on "Bestselling Books". */
export function SectionHeading({ title, icon, subtitle, viewAll, viewAllLabel, children, id, as: Heading = 'h2', className }: SectionHeadingProps) {
  return (
    <div data-al="title" className={cn('flex flex-wrap items-center gap-x-4 gap-y-2.5', className)}>
      <div className="flex min-w-[45%] flex-1 items-center gap-2.5 lg:min-w-0 lg:flex-initial">
        {icon && <span className="flex shrink-0 text-brand-600">{iconNode(icon, 30)}</span>}
        <div className="min-w-0">
          <Heading id={id} className="text-lg leading-tight text-(--sec-title,var(--color-ink-900)) sm:text-xl">
            {title}
          </Heading>
          {subtitle && <p className="mt-0.5 text-[13px] text-(--sec-text,var(--color-ink-500))">{subtitle}</p>}
        </div>
      </div>
      {children && <div className="order-last min-w-0 basis-full lg:order-none lg:flex-1 lg:basis-0">{children}</div>}
      {viewAll && (
        <ViewAllLink href={viewAll} className="ml-auto">
          {viewAllLabel}
        </ViewAllLink>
      )}
    </div>
  );
}

/** Centred title between two purple lines, as on "Shop by Category". */
export function CenteredHeading({ title, icon, subtitle, id, as: Heading = 'h2', className }: Omit<SectionHeadingProps, 'viewAll' | 'viewAllLabel' | 'children'>) {
  const line = <span aria-hidden data-mark className="h-[3px] w-8 shrink-0 rounded-full bg-(--sec-title,var(--color-brand-600)) sm:w-14" />;
  return (
    <div data-al data-heading className={cn('text-center', className)}>
      <div data-al className="flex items-center justify-center gap-3 sm:gap-4">
        {line}
        <span className="flex min-w-0 items-center gap-3">
          {icon && <span className="flex shrink-0 text-brand-600">{iconNode(icon, 38)}</span>}
          <Heading id={id} className="text-xl leading-tight text-(--sec-title,var(--color-ink-900)) sm:text-[28px]">
            {title}
          </Heading>
        </span>
        {line}
      </div>
      {subtitle && <p className="mt-2 text-sm text-(--sec-text,var(--color-ink-600)) sm:text-base">{subtitle}</p>}
    </div>
  );
}
