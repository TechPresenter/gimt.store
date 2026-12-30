import { Check, Circle } from 'lucide-react';
import { cn } from '@/lib/cn';

const RULES = [
  { text: '8 characters or more', ok: (p: string) => p.length >= 8 },
  { text: 'Better with a number', ok: (p: string) => /\d/.test(p), tip: true },
  { text: 'Better with small and capital letters', ok: (p: string) => /[a-z]/.test(p) && /[A-Z]/.test(p), tip: true },
];

/** Ticks off while typing. Only the first rule is a must, the others are advice. */
export function PasswordRules({ password }: { password: string }) {
  return (
    <ul aria-label="Password rules" className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[13px]">
      {RULES.map(({ text, ok, tip }) => {
        const met = ok(password);
        return (
          <li key={text} className={cn('flex items-center gap-1.5', met ? 'font-medium text-mint-ink' : tip ? 'text-ink-500' : 'font-medium text-ink-900')}>
            {met ? <Check size={14} strokeWidth={3} aria-hidden /> : <Circle size={10} aria-hidden className="mx-0.5" />}
            {text}
            <span className="sr-only">{met ? '(done)' : '(not yet)'}</span>
          </li>
        );
      })}
    </ul>
  );
}
