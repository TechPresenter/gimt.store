import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/lib/cn';

/** Surface with a soft border. `flush` drops the padding, for tables and images. */
export function Card({ flush, className, ...props }: ComponentProps<'div'> & { flush?: boolean }) {
  return <div {...props} className={cn('rounded-card border border-line bg-surface shadow-card', !flush && 'p-4 sm:p-5', className)} />;
}

interface CardHeaderProps {
  title: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function CardHeader({ title, description, icon, action, className }: CardHeaderProps) {
  return (
    <div className={cn('mb-4 flex items-start justify-between gap-4', className)}>
      <div className="flex min-w-0 items-start gap-3">
        {icon && <span className="mt-0.5 shrink-0 text-brand-600">{icon}</span>}
        <div className="min-w-0">
          <h2 className="text-base leading-snug">{title}</h2>
          {description && <p className="mt-0.5 text-[13px] text-ink-500">{description}</p>}
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
