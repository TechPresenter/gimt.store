'use client';

import { useEffect, useRef } from 'react';
import { Input } from '@/components/ui/input';

const LENGTH = 6;
export const isCode = (value: string) => value.length === LENGTH;

interface CodeInputProps {
  value: string;
  onChange: (value: string) => void;
  /** Called with the sixth digit, typed or pasted. */
  onComplete?: (code: string) => void;
  pending?: boolean;
  /** Error of the last try: the wrong code is selected, so that typing replaces it. */
  refusal?: unknown;
  autoFocus?: boolean;
}

/** One field for a code of six digits. Spaces of a pasted code go away. */
export function CodeInput({ value, onChange, onComplete, pending, refusal, autoFocus }: CodeInputProps) {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!refusal) return;
    input.current?.focus();
    input.current?.select();
  }, [refusal]);
  return (
    <Input
      ref={input}
      inputMode="numeric"
      autoComplete="one-time-code"
      autoFocus={autoFocus}
      placeholder="000000"
      value={value}
      readOnly={pending}
      aria-busy={pending || undefined}
      onChange={(e) => {
        const next = e.target.value.replace(/\D/g, '').slice(0, LENGTH);
        onChange(next);
        if (isCode(next) && next !== value) onComplete?.(next);
      }}
      className="text-center text-xl! font-semibold tracking-[0.3em] tabular-nums placeholder:font-normal"
    />
  );
}
