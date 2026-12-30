'use client';

import { ArrowRight, Check, Plus, RotateCcw, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { FilterTabs } from '@/components/admin/kit/filter-bar';
import { PageHeader } from '@/components/admin/kit/page-header';
import { usePanel } from '@/components/admin/kit/slide-over';
import { linkClass, Stacked } from '@/components/admin/ops/shared';
import { useToast } from '@/components/providers/toast';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { adminApi } from '@/lib/admin/api';
import { timeAgo } from '@/lib/admin/dates';
import { useAdmin } from '@/lib/admin/session';
import { useAdminList } from '@/lib/admin/use-admin-list';
import { errorMessage } from '@/lib/api-client';
import { date, dateTime, number } from '@/lib/format';
import type { SecurityIncident } from '@/types/security';
import { SeverityPill } from '../shared';
import { AlertsCard } from './alerts-card';
import { IncidentPanel, ResolveDialog } from './incident-dialogs';
import { pageOf } from './kinds';

const Moment = ({ at }: { at: string }) => (
  <time dateTime={at} title={dateTime(at)}>
    {timeAgo(at)}
  </time>
);

export function IncidentPage() {
  const canEdit = useAdmin().can('staff', 'edit');
  const toast = useToast();
  const adding = usePanel();
  const resolving = usePanel<SecurityIncident>();
  const [reopening, setReopening] = useState<number | null>(null);
  const list = useAdminList<SecurityIncident, unknown, 'state'>('/security/incidents', { filters: ['state'], defaults: { state: 'open' } });
  const isOpen = list.filters.state !== 'resolved';

  async function reopen(incident: SecurityIncident) {
    setReopening(incident.id);
    try {
      await adminApi.patch(`/security/incidents/${incident.id}`, { state: 'open' });
      toast.success('Incident is open again');
      list.reload();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setReopening(null);
    }
  }

  const columns: AdminColumn<SecurityIncident>[] = [
    {
      key: 'what',
      header: 'Incident',
      phone: 'title',
      cell: ({ title, text, note, kind, reported_by }) => {
        const page = pageOf(kind);
        return (
          <div className="max-w-[44rem] min-w-0 break-words">
            <p className="font-semibold text-ink-950">{title}</p>
            {text && <p className="mt-0.5 text-[13px] whitespace-pre-line text-ink-600">{text}</p>}
            {note && (
              <p className="mt-1.5 border-l-2 border-line pl-2.5 text-[13px] whitespace-pre-line text-ink-900">
                <span className="sr-only">What was done: </span>
                {note}
              </p>
            )}
            {(page || reported_by) && (
              <p className="mt-1 flex flex-wrap items-center gap-x-3 text-[13px] text-ink-500">
                {reported_by && <span>Added by {reported_by}</span>}
                {page && (
                  <Link href={page.href} className={`inline-flex min-h-6 items-center gap-1 ${linkClass}`}>
                    {page.label} <ArrowRight size={14} aria-hidden />
                  </Link>
                )}
              </p>
            )}
          </div>
        );
      },
    },
    { key: 'severity', header: 'Severity', phone: 'aside', cell: ({ severity }) => <SeverityPill severity={severity} /> },
    { key: 'times', header: 'How often', className: 'whitespace-nowrap', cell: ({ times }) => (times === 1 ? 'Once' : `${number(times)} times`) },
    {
      key: 'last',
      header: isOpen ? 'Last time' : 'Resolved',
      className: 'whitespace-nowrap',
      cell: ({ state, times, created_at, last_at, resolved_at, resolved_by }) =>
        state === 'open' ? (
          <Stacked note={times > 1 && `Since ${date(created_at)}`}>
            <Moment at={last_at} />
          </Stacked>
        ) : (
          <Stacked note={resolved_by ? `by ${resolved_by}` : 'By itself'}>{resolved_at && <Moment at={resolved_at} />}</Stacked>
        ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (incident) =>
        canEdit &&
        (incident.state === 'open' ? (
          <Button size="sm" variant="outline" icon={<Check size={15} />} aria-label={`Resolve: ${incident.title}`} onClick={() => resolving.show(incident)}>
            Resolve
          </Button>
        ) : (
          <Button size="sm" variant="outline" icon={<RotateCcw size={15} />} aria-label={`Reopen: ${incident.title}`} loading={reopening === incident.id} onClick={() => void reopen(incident)}>
            Reopen
          </Button>
        )),
    },
  ];

  return (
    <>
      <PageHeader
        title="Incidents"
        actions={
          canEdit && (
            <Button icon={<Plus size={17} />} onClick={() => adding.show(null)}>
              Add incident
            </Button>
          )
        }
      />
      <div className="grid gap-4">
        <Card flush>
          <FilterTabs
            list={list}
            name="state"
            label="Incidents"
            tabs={[
              { value: 'open', label: 'Open' },
              { value: 'resolved', label: 'Resolved' },
            ]}
          />
          <DataTable
            caption={isOpen ? 'Open incidents' : 'Resolved incidents'}
            columns={columns}
            // The state is a choice between two lists, not a filter that hides something.
            list={{ ...list, activeCount: 0 }}
            rowKey={(incident) => incident.id}
            empty={
              isOpen ? (
                <EmptyState compact icon={<ShieldCheck />} title="No open incidents" text="Locked accounts, blocked addresses and failed checks appear here automatically." />
              ) : (
                <EmptyState compact icon={<ShieldCheck />} title="Nothing resolved yet" text="Incidents that were dealt with stay here with the note about them." />
              )
            }
          />
        </Card>
        <AlertsCard />
      </div>
      <IncidentPanel key={adding.key} open={adding.open} onClose={adding.close} onSaved={list.reload} />
      {resolving.item && <ResolveDialog key={`resolve-${resolving.key}`} incident={resolving.item} open={resolving.open} onClose={resolving.close} onSaved={list.reload} />}
    </>
  );
}
