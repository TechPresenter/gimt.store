'use client';

import { LogOut, MonitorSmartphone, MonitorX, Search } from 'lucide-react';
import { useState } from 'react';
import { RowMenu } from '@/components/admin/catalog/row-menu';
import { useConfirm } from '@/components/admin/kit/confirm';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { PageHeader } from '@/components/admin/kit/page-header';
import { ErrorState } from '@/components/admin/kit/states';
import { Person } from '@/components/admin/ops/shared';
import { useToast } from '@/components/providers/toast';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { adminApi } from '@/lib/admin/api';
import { timeAgo } from '@/lib/admin/dates';
import { useAdmin } from '@/lib/admin/session';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { dateTime, number, plural } from '@/lib/format';
import type { StaffSession } from '@/types/security';
import { AddressCell, DeviceCell } from '../shared';

export function SessionList() {
  const { user, can } = useAdmin();
  const canEdit = can('staff', 'edit');
  const confirm = useConfirm();
  const toast = useToast();
  const [search, setSearch] = useState('');
  const { data, error, reload } = useAdminData<StaffSession[]>('/security/sessions');

  const wanted = search.trim().toLowerCase();
  const rows = data?.filter((session) => [session.user, session.role_label, session.device, session.ip ?? ''].some((text) => text.toLowerCase().includes(wanted)));
  const people = new Set(data?.map((session) => session.user_id)).size;
  const othersOf = (id: number) => data?.filter((session) => session.user_id === id && !session.is_current).length ?? 0;

  const end = async (question: { title: string; text: string; confirmLabel: string }, path: string, method: 'del' | 'post', done: string) => {
    if (await confirm({ ...question, danger: true, run: () => adminApi[method](path) })) toast.success(done);
    // Also after a mistake: somebody else may have ended it a moment ago.
    reload();
  };
  const endOne = (session: StaffSession) =>
    end({ title: `Sign out ${session.device}?`, text: `${session.user_id === user.id ? 'You are' : `${session.user} is`} signed out there at once. Work that is not saved there is lost.`, confirmLabel: 'Sign out device' }, `/security/sessions/${session.id}`, 'del', 'Device signed out');
  const endAll = (session: StaffSession) => {
    const isOwn = session.user_id === user.id;
    const devices = plural(othersOf(session.user_id), 'device');
    return end(
      { title: isOwn ? 'Sign out your other devices?' : `Sign out ${session.user} everywhere?`, text: `This signs out ${devices} at once. Work that is not saved there is lost.`, confirmLabel: `Sign out ${devices}` },
      isOwn ? '/profile/sessions' : `/security/users/${session.user_id}/sign-out`,
      isOwn ? 'del' : 'post',
      isOwn ? 'Your other devices are signed out' : `${session.user} is signed out everywhere`,
    );
  };

  const columns: AdminColumn<StaffSession>[] = [
    { key: 'person', header: 'Person', phone: 'title', className: 'md:min-w-44', cell: (session) => <Person name={session.user} note={session.role_label} /> },
    { key: 'device', header: 'Device', cell: (session) => <DeviceCell device={session.device} current={session.is_current} /> },
    { key: 'ip', header: 'Address', cell: (session) => <AddressCell ip={session.ip} /> },
    { key: 'since', header: 'Signed in', from: 'lg', className: 'whitespace-nowrap', cell: (session) => dateTime(session.started_at) },
    { key: 'seen', header: 'Last seen', className: 'whitespace-nowrap', cell: (session) => <span title={dateTime(session.last_seen_at)}>{timeAgo(session.last_seen_at)}</span> },
    {
      key: 'actions',
      header: '',
      phone: 'aside',
      align: 'right',
      cell: (session) => {
        const others = othersOf(session.user_id);
        const isOwn = session.user_id === user.id;
        if (!canEdit || (session.is_current && !others)) return null;
        return (
          <RowMenu
            name={`${session.user}, ${session.device}`}
            items={[
              !session.is_current && { label: 'Sign out this device', icon: <MonitorX size={17} />, onSelect: () => void endOne(session) },
              (isOwn ? others > 0 : others > 1) && { label: isOwn ? `Sign out my other devices (${number(others)})` : `Sign out all ${number(others)} devices`, icon: <LogOut size={17} />, danger: true, onSelect: () => void endAll(session) },
            ]}
          />
        );
      },
    },
  ];

  return (
    <>
      <PageHeader title="Active sessions" description={data ? `${plural(data.length, 'device')}, ${plural(people, 'person', 'people')}` : undefined} />
      <Card flush>
        {error ? (
          <ErrorState compact message={error.message} onRetry={reload} />
        ) : (
          <>
            <div className="border-b border-line p-4">
              <Input type="search" aria-label="Search by name, device or address" placeholder="Search by name, device or address" value={search} onChange={(e) => setSearch(e.target.value)} leading={<Search size={17} />} className="md:max-w-sm [&_input]:text-ellipsis" />
            </div>
            <DataTable
              caption="Devices signed in now"
              columns={columns}
              rows={rows}
              rowKey={(session) => session.id}
              empty={<EmptyState compact icon={<MonitorSmartphone />} title={wanted ? 'No matches' : 'Nobody is signed in'} text={wanted ? 'No device fits this search.' : 'Computers and phones that are signed in to the panel appear here.'} />}
            />
          </>
        )}
      </Card>
    </>
  );
}
