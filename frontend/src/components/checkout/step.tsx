import { Check } from 'lucide-react';
import type { ReactNode } from 'react';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/cn';

interface StepProps {
  number: number;
  title: string;
  description?: ReactNode;
  done?: boolean;
  /** Not reachable yet: only the title shows. */
  locked?: boolean;
  action?: ReactNode;
  children?: ReactNode;
}

export function Step({ number, title, description, done, locked, action, children }: StepProps) {
  return (
    <Card className={cn(locked && 'bg-soft shadow-none')}>
      <section aria-label={`Step ${number}: ${title}`}>
        <div className="flex items-center gap-3">
          <span
            aria-hidden
            className={cn(
              'flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-bold',
              done ? 'bg-mint text-on-mint' : locked ? 'bg-tile-7 text-ink-500' : 'bg-brand-600 text-on-brand',
            )}
          >
            {done ? <Check size={17} strokeWidth={3} /> : number}
          </span>
          <div className="min-w-0 flex-1">
            <h2 className={cn('text-[17px] leading-tight', locked && 'text-ink-500')}>{title}</h2>
            {description && <p className="mt-0.5 truncate text-[13px] text-ink-500">{description}</p>}
          </div>
          {!locked && action}
        </div>
        {!locked && children && <div className="mt-4 sm:pl-11">{children}</div>}
      </section>
    </Card>
  );
}
