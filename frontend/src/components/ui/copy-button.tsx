'use client';

import { Check, Copy } from 'lucide-react';
import { useState } from 'react';
import { useToast } from '@/components/providers/toast';
import { cn } from '@/lib/cn';
import { useT } from '@/lib/i18n';

interface CopyButtonProps {
  text: string;
  /** Visible text; without it only the icon shows. */
  label?: string;
  className?: string;
}

export function CopyButton({ text, label, className }: CopyButtonProps) {
  const t = useT();
  const toast = useToast();
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error(`Your browser blocked copying. The text is: ${text}`);
    }
  }

  return (
    <button
      type="button"
      onClick={copy}
      aria-label={label ? undefined : `Copy ${text}`}
      className={cn('inline-flex min-h-8 items-center gap-1.5 rounded-lg px-2 text-[13px] font-semibold text-brand-700 hover:bg-brand-50', className)}
    >
      {copied ? <Check size={15} aria-hidden className="text-mint" /> : <Copy size={15} aria-hidden />}
      {label && (copied ? t('coupon.copied') : t.text(label))}
      <span role="status" className="sr-only">
        {copied && t('coupon.copied')}
      </span>
    </button>
  );
}
