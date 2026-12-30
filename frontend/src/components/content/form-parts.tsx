'use client';

import { CircleCheckBig } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';

/** Invisible to people and screen readers; bots that fill in every field give themselves away. */
export const HoneyPot = () => (
  <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
    <label>
      Website
      <input type="text" name="website" tabIndex={-1} autoComplete="off" />
    </label>
  </div>
);

/** Replaces a form once it was sent and takes the focus, so screen readers read it out. */
export function FormSuccess({ title, children }: { title: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
    ref.current?.scrollIntoView({ block: 'center' });
  }, []);
  return (
    <div ref={ref} tabIndex={-1} role="status" className="flex flex-col items-center rounded-2xl border border-line bg-surface px-5 py-12 text-center shadow-card outline-none">
      <span className="flex size-16 items-center justify-center rounded-full bg-mint-soft text-mint">
        <CircleCheckBig size={32} aria-hidden />
      </span>
      <h2 className="mt-4 text-2xl">{title}</h2>
      <div className="mt-2 max-w-md space-y-4 text-[15px] leading-relaxed">{children}</div>
    </div>
  );
}
