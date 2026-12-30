import type { ReactNode } from 'react';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/cn';

interface ConnectPromptProps {
  /** Lucide icon of the service. */
  icon: ReactNode;
  title: string;
  text: ReactNode;
  /** What the page shows once it is connected, each with an icon. */
  gains?: { icon: ReactNode; title: string; text: string }[];
  /** What has to be done, in order. */
  steps?: ReactNode[];
  /** Buttons. */
  action?: ReactNode;
  className?: string;
}

/** Instead of empty charts: why nothing can be shown yet and what to do about it. */
export const ConnectPrompt = ({ icon, title, text, gains = [], steps = [], action, className }: ConnectPromptProps) => (
  <Card flush className={cn('overflow-hidden rounded-panel!', className)}>
    <div className="grid lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <div className="p-6 sm:p-8">
        <span aria-hidden className="flex size-11 items-center justify-center rounded-xl bg-brand-50 text-brand-700 [&_svg]:size-5.5">
          {icon}
        </span>
        <h2 className="mt-4 font-body text-lg leading-tight font-semibold text-ink-950">{title}</h2>
        <p className="mt-1.5 max-w-xl text-[14.5px] leading-relaxed text-ink-600">{text}</p>
        {steps.length > 0 && (
          <ol className="mt-5 grid gap-3">
            {steps.map((step, i) => (
              <li key={i} className="flex gap-3 text-sm leading-snug text-ink-900">
                <span aria-hidden className="flex size-6 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-bold text-brand-700">
                  {i + 1}
                </span>
                <span className="min-w-0 pt-0.5">{step}</span>
              </li>
            ))}
          </ol>
        )}
        {action && <div className="mt-6 flex flex-wrap gap-3">{action}</div>}
      </div>
      {gains.length > 0 && (
        <ul className="grid content-center gap-5 border-line bg-soft p-6 max-lg:border-t sm:p-8 lg:border-l">
          {gains.map((gain) => (
            <li key={gain.title} className="flex gap-3.5">
              <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-panel-line bg-surface text-accent shadow-card [&_svg]:size-5">
                {gain.icon}
              </span>
              <span className="min-w-0">
                <span className="block text-[14.5px] font-semibold text-ink-950">{gain.title}</span>
                <span className="mt-0.5 block text-[13px] leading-snug text-ink-600">{gain.text}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  </Card>
);
