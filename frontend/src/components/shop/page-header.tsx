import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { tone } from '@/lib/design/tones';
import { plural } from '@/lib/format';

interface PageHeaderProps {
  title: ReactNode;
  description?: ReactNode;
  total?: number;
  /** Icon tile, logo or portrait on the left. */
  media?: ReactNode;
  /** Card background; a plain header without it. */
  tint?: string | null;
  /** Chips or buttons under the text. */
  children?: ReactNode;
  className?: string;
}

/** Title, count and description of a listing. */
export function PageHeader({ title, description, total, media, tint, children, className }: PageHeaderProps) {
  return (
    <header className={cn('flex items-start gap-4 sm:gap-5', tint && 'rounded-2xl p-4 sm:items-center sm:p-6', className)} style={tint ? { backgroundColor: tone(tint) } : undefined}>
      {media}
      <div className="min-w-0 flex-1">
        <h1 className="text-[22px] leading-tight font-extrabold text-ink-950 sm:text-[28px]">{title}</h1>
        {total !== undefined && total > 0 && <p className="mt-1 text-[13px] font-semibold text-brand-700">{plural(total, 'product')}</p>}
        {description && <p className="mt-1.5 max-w-3xl text-sm leading-6 text-ink-600">{description}</p>}
        {children && <div className="mt-3">{children}</div>}
      </div>
    </header>
  );
}
