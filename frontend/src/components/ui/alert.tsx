import { CircleAlert, CircleCheck, Info, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

const TONES = {
  info: { box: 'border-brand-100 bg-brand-50', icon: 'text-brand-600', Icon: Info },
  success: { box: 'border-mint/20 bg-mint-soft/60', icon: 'text-mint', Icon: CircleCheck },
  warning: { box: 'border-star/30 bg-amber-soft', icon: 'text-amber-ink', Icon: TriangleAlert },
  error: { box: 'border-rose/20 bg-rose-soft', icon: 'text-rose', Icon: CircleAlert },
} as const;

interface AlertProps {
  tone?: keyof typeof TONES;
  title?: ReactNode;
  action?: ReactNode;
  className?: string;
  children?: ReactNode;
}

/** Inline message. Errors are announced at once, the rest politely. */
export function Alert({ tone = 'info', title, action, className, children }: AlertProps) {
  const { box, icon, Icon } = TONES[tone];
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={cn('flex items-start gap-3 rounded-xl border px-4 py-3 text-sm text-ink-900', box, className)}>
      <Icon size={19} aria-hidden className={cn('mt-px shrink-0', icon)} />
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={cn(!!title && 'mt-0.5 text-ink-600')}>{children}</div>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
