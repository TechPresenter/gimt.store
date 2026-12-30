'use client';

import { useConsent } from '@/components/providers/consent';
import { useT } from '@/lib/i18n';

/** Reopens the cookie banner; hidden when no analytics tag is configured. */
export function CookieSettings({ className }: { className?: string }) {
  const t = useT();
  const { needed, reopen } = useConsent();
  if (!needed) return null;
  return (
    <button type="button" onClick={reopen} className={className}>
      {t('footer.cookies')}
    </button>
  );
}
