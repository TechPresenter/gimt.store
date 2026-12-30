'use client';

import { Ban, History } from 'lucide-react';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { ExportButton } from '@/components/admin/kit/export-button';
import { FilterBar, FilterTabs } from '@/components/admin/kit/filter-bar';
import { PageHeader } from '@/components/admin/kit/page-header';
import { Stacked } from '@/components/admin/ops/shared';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { useAdmin } from '@/lib/admin/session';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { useAdminList } from '@/lib/admin/use-admin-list';
import { dateTime } from '@/lib/format';
import type { SecurityUsers, SignInEntry } from '@/types/security';
import { AddressCell, DeviceCell, isOwnServer, StatePill } from '../shared';

const RESULTS: { value: '' | SignInEntry['result']; label: string }[] = [
  { value: '', label: 'All' },
  { value: 'ok', label: 'Signed in' },
  { value: 'failed', label: 'Failed' },
  { value: 'blocked', label: 'Blocked' },
];

const STEPS: Record<NonNullable<SignInEntry['second_step']>, string> = {
  app: 'App',
  email: 'E-mail',
  recovery: 'Recovery code',
  trusted: 'Trusted computer',
  otp: 'E-mail OTP',
};

const Result = ({ entry }: { entry: SignInEntry }) => (
  <span className="block max-md:text-right">
    <StatePill of="signIn" state={entry.result} />
    {entry.reason && <span className="mt-1 block text-xs text-ink-500">{entry.reason}</span>}
  </span>
);

export function SignInHistory() {
  const canEdit = useAdmin().can('staff', 'edit');
  const people = useAdminData<SecurityUsers>('/security/users').data?.people ?? [];
  const list = useAdminList<SignInEntry, unknown, 'result' | 'user' | 'from' | 'to'>('/security/history', { filters: ['result', 'user', 'from', 'to'], perPage: 25 });

  const columns: AdminColumn<SignInEntry>[] = [
    { key: 'when', header: 'When', className: 'whitespace-nowrap', cell: (entry) => dateTime(entry.created_at) },
    {
      key: 'person',
      header: 'Person',
      phone: 'title',
      cell: (entry) => (
        <Stacked note={entry.user ? <span className="break-all">{entry.email}</span> : !entry.reason?.startsWith('No account') && 'No account'}>
          <span className="font-medium break-words">{entry.user ?? entry.email}</span>
        </Stacked>
      ),
    },
    { key: 'result', header: 'Result', phone: 'aside', className: 'min-w-36', cell: (entry) => <Result entry={entry} /> },
    { key: 'step', header: 'Code', from: 'xl', className: 'whitespace-nowrap', cell: (entry) => (entry.second_step ? STEPS[entry.second_step] : '–') },
    { key: 'device', header: 'Device', from: 'lg', cell: (entry) => <DeviceCell device={entry.device} /> },
    { key: 'ip', header: 'Address', cell: (entry) => <AddressCell ip={entry.ip} /> },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (entry) =>
        canEdit &&
        entry.ip &&
        !isOwnServer(entry.ip) && (
          <Button size="sm" variant="ghost" href={`/admin/security/addresses?block=${encodeURIComponent(entry.ip)}`} aria-label={`Block ${entry.ip}`} icon={<Ban size={15} />}>
            Block
          </Button>
        ),
    },
  ];

  return (
    <>
      <PageHeader title="Sign-in history" />
      <Card flush>
        <FilterTabs list={list} name="result" label="Result" tabs={RESULTS} />
        <FilterBar list={list} search="Search by name, e-mail or address" filters={[{ name: 'user', label: 'Person', all: 'Everybody', options: people.map(({ id, name }) => ({ value: String(id), label: name })) }]} dates>
          <ExportButton name="sign-ins" path="/security/history" query={{ ...list.query, format: 'csv' }} />
        </FilterBar>
        <DataTable caption="Sign-in history" columns={columns} list={list} rowKey={(entry) => entry.id} empty={<EmptyState compact icon={<History />} title="No sign-ins yet" text="Every sign-in and every failed try is written down here." />} />
      </Card>
    </>
  );
}
