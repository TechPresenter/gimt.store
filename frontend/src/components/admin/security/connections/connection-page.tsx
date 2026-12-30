'use client';

import { ArrowRight, BugOff, Cloud, LockKeyhole, Mail, MessageCircle, Plug, type LucideIcon } from 'lucide-react';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { PageHeader } from '@/components/admin/kit/page-header';
import { Loaded } from '@/components/admin/kit/states';
import { Button } from '@/components/ui/button';
import { navItemOf } from '@/lib/admin/nav';
import { useAdmin } from '@/lib/admin/session';
import { useAdminData } from '@/lib/admin/use-admin-data';
import type { SecurityConnection } from '@/types/security';
import { StatePill } from '../shared';

const ICONS: Partial<Record<string, LucideIcon>> = { email: Mail, whatsapp: MessageCircle, https: LockKeyhole, cloudflare: Cloud, virus_scanner: BugOff } satisfies Record<SecurityConnection['key'], LucideIcon>;

export function ConnectionPage() {
  const connections = useAdminData<SecurityConnection[]>('/security/connections');
  return (
    <>
      <PageHeader title="Connections" />
      <Loaded of={connections}>
        {(data) => (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {data.map((connection) => (
              <ConnectionCard key={connection.key} connection={connection} />
            ))}
          </div>
        )}
      </Loaded>
    </>
  );
}

function ConnectionCard({ connection: { key, title, text, state, href } }: { connection: SecurityConnection }) {
  const { can } = useAdmin();
  const Icon = ICONS[key] ?? Plug;
  const page = href ? navItemOf(href.split(/[?#]/)[0] ?? '') : undefined;
  const mayOpen = !!href && (!page || can(page.resource, page.level));
  return (
    <ChartCard title={title} icon={<Icon />} action={<StatePill of="connection" state={state} />}>
      <p className="flex-1 text-sm text-ink-600">{text}</p>
      {mayOpen && (
        <Button size="sm" variant="outline" href={href} iconRight={<ArrowRight size={14} aria-hidden />} aria-label={`${state === 'on' ? 'Settings' : 'Set up'}: ${title}`} className="mt-4 self-start">
          {state === 'on' ? 'Settings' : 'Set up'}
        </Button>
      )}
    </ChartCard>
  );
}
