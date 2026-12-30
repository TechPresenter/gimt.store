'use client';

import Link from 'next/link';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useAdmin } from '@/lib/admin/session';

const SETTINGS = '/admin/settings/email';

/** For as long as no mail server is connected. */
export function ServerNotice({ className }: { className?: string }) {
  const mayConnect = useAdmin().can('settings', 'edit');
  return (
    <Alert
      tone="warning"
      title="Your mails do not reach anybody yet"
      className={className}
      action={mayConnect && <Button size="sm" variant="outline" href={SETTINGS} className="max-sm:hidden">Connect a mail server</Button>}
    >
      No mail server is connected, so the shop only writes its mails into a folder. You can prepare everything here in peace.
      {mayConnect && <Link href={SETTINGS} className="mt-1 block font-semibold text-brand-700 underline sm:hidden">Connect a mail server</Link>}
    </Alert>
  );
}
