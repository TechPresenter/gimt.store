import type { ReactNode } from 'react';

interface PanelFrameProps {
  title: string;
  text?: ReactNode;
  action?: ReactNode;
  /** Stays visible while the list scrolls. */
  footer?: ReactNode;
  children: ReactNode;
}

/** Title, a sentence and the scrolling list of a panel at the left. */
export function PanelFrame({ title, text, action, footer, children }: PanelFrameProps) {
  return (
    <>
      <div className="flex items-start gap-2 px-4 pt-4 pb-3">
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-base leading-snug">{title}</h2>
          {text && <p className="mt-0.5 text-[13px] leading-snug text-ink-500">{text}</p>}
        </div>
        {action}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-4">{children}</div>
      {footer && <div className="border-t border-line p-3">{footer}</div>}
    </>
  );
}
