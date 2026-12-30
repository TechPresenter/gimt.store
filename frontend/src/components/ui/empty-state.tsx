import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

interface EmptyStateProps {
  /** Lucide icon element. */
  icon: ReactNode;
  title: ReactNode;
  text?: ReactNode;
  /** One or two <Button>s. */
  action?: ReactNode;
  compact?: boolean;
  /** h1 where this is all the page has to say. */
  heading?: 'h1' | 'h2';
  className?: string;
}

export function EmptyState({ icon, title, text, action, compact, heading: Heading = 'h2', className }: EmptyStateProps) {
  return (
    <div className={cn('mx-auto flex max-w-md flex-col items-center text-center', compact ? 'px-4 py-10' : 'px-4 py-16 sm:py-20', className)}>
      <span className={cn('flex items-center justify-center rounded-full bg-brand-50 text-brand-600', compact ? 'size-14 [&_svg]:size-6' : 'size-20 [&_svg]:size-9')}>{icon}</span>
      <Heading className={cn('mt-4', compact ? 'text-base' : 'text-xl')}>{title}</Heading>
      {text && <p className="mt-1.5 text-sm text-balance text-ink-500">{text}</p>}
      {action && <div className="mt-5 flex flex-wrap justify-center gap-3">{action}</div>}
    </div>
  );
}
