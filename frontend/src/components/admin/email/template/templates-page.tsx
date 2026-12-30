'use client';

import { ChevronRight, Mail, Palette } from 'lucide-react';
import Link from 'next/link';
import { PageHeader } from '@/components/admin/kit/page-header';
import { Loaded } from '@/components/admin/kit/states';
import { TonePill } from '@/components/admin/kit/status-pill';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { timeAgo } from '@/lib/admin/dates';
import { useEmailSchema } from '@/lib/admin/email/schema';
import { withExamples } from '@/lib/admin/email/design';
import { useAdminData } from '@/lib/admin/use-admin-data';
import type { MailTemplateSummary, TemplateGroup } from '@/types/email';

const GROUPS: TemplateGroup[] = ['Orders', 'Account', 'Institutions', 'Team'];

/** All mails the shop sends by itself. */
export function TemplatesPage() {
  const templates = useAdminData<MailTemplateSummary[]>('/email/templates');
  return (
    <>
      <PageHeader
        title="Shop mails"
        actions={<Button variant="outline" href="/admin/email/brand" icon={<Palette size={17} />}>Look of all mails</Button>}
      />
      <Loaded of={templates}>
        {(list) => (
          <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 xl:grid-cols-2">
            {GROUPS.map((group) => <TemplateGroupCard key={group} group={group} templates={list.filter((template) => template.group === group)} />)}
          </div>
        )}
      </Loaded>
    </>
  );
}

function TemplateGroupCard({ group, templates }: { group: TemplateGroup; templates: MailTemplateSummary[] }) {
  const { variables } = useEmailSchema();
  return (
    <Card className={group === 'Orders' ? 'xl:row-span-3' : undefined}>
      <CardHeader title={group} />
      <ul className="mt-3 -mb-1 divide-y divide-line">
        {templates.map((template) => (
          <li key={template.key} className="relative flex items-center gap-3 py-3">
            <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700"><Mail size={18} /></span>
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <Link href={`/admin/email/templates/${template.key}`} className="font-semibold text-ink-900 after:absolute after:inset-0 hover:text-brand-700">{template.label}</Link>
                {template.is_changed && <TonePill tone="brand">Your version</TonePill>}
              </p>
              <p className="text-[13px] text-ink-500">{template.description}</p>
              <p className="mt-0.5 truncate text-[13px] text-ink-600">“{withExamples(template.subject, variables)}”{template.updated_at && <span className="text-ink-500"> · changed {timeAgo(template.updated_at)}{template.updated_by && ` by ${template.updated_by}`}</span>}</p>
            </div>
            <ChevronRight size={18} aria-hidden className="shrink-0 text-ink-500" />
          </li>
        ))}
      </ul>
    </Card>
  );
}
