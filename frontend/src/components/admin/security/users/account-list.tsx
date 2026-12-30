'use client';

import { KeyRound, LogOut, MonitorSmartphone, ShieldCheck, ShieldOff, ShieldX, UserCheck, UserCog, UserRound, Users } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { RowMenu } from '@/components/admin/catalog/row-menu';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { useConfirm } from '@/components/admin/kit/confirm';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { PageHeader } from '@/components/admin/kit/page-header';
import { PasswordConfirm } from '@/components/admin/kit/password-confirm';
import { StatCard, StatRow } from '@/components/admin/kit/stat-card';
import { Loaded } from '@/components/admin/kit/states';
import { StatusPill, TonePill } from '@/components/admin/kit/status-pill';
import { linkClass, Person } from '@/components/admin/ops/shared';
import { useToast } from '@/components/providers/toast';
import { Button } from '@/components/ui/button';
import { adminApi } from '@/lib/admin/api';
import { timeAgo } from '@/lib/admin/dates';
import { useAdmin } from '@/lib/admin/session';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { dateTime, number, plural } from '@/lib/format';
import type { SecurityPerson, SecurityUsers } from '@/types/security';
import { LockedAccounts } from './locked-accounts';

export function AccountList() {
  const users = useAdminData<SecurityUsers>('/security/users');
  return (
    <>
      <PageHeader title="Accounts & 2FA" />
      <Loaded of={users}>{(data) => <Accounts users={data} onChange={users.setData} />}</Loaded>
    </>
  );
}

const age = (iso: string) => {
  const days = Math.floor((Date.now() - Date.parse(iso)) / 86_400_000);
  if (days < 1) return 'Today';
  if (days < 60) return plural(days, 'day');
  return days < 730 ? plural(Math.floor(days / 30.44), 'month') : plural(Math.floor(days / 365.25), 'year');
};

function Accounts({ users: { locked, people }, onChange }: { users: SecurityUsers; onChange: (users: SecurityUsers) => void }) {
  const canEdit = useAdmin().can('staff', 'edit');
  const confirm = useConfirm();
  const toast = useToast();
  const [reset, setReset] = useState<{ person: SecurityPerson; open: boolean } | null>(null);

  const act = (person: SecurityPerson, path: string, done: string) => async () => {
    onChange(await adminApi.post<SecurityUsers>(`/security/users/${person.id}/${path}`));
    toast.success(done);
  };
  const requirePassword = (person: SecurityPerson) =>
    confirm({
      title: `Ask ${person.name} for a new password?`,
      text: person.sessions ? `${person.name} is signed out at once and chooses a new password at the next sign-in. Work that is not saved there is lost.` : `${person.name} chooses a new password at the next sign-in.`,
      confirmLabel: 'Ask for new password',
      run: act(person, 'require-password', `${person.name} has to choose a new password`),
    });
  const signOut = (person: SecurityPerson) =>
    confirm({
      title: `Sign out ${person.name} everywhere?`,
      text: `${person.sessions === 1 ? 'One device is' : `${number(person.sessions)} devices are`} signed out at once. Work that is not saved there is lost.`,
      confirmLabel: 'Sign out everywhere',
      danger: true,
      run: act(person, 'sign-out', `${person.name} is signed out everywhere`),
    });

  const columns: AdminColumn<SecurityPerson>[] = [
    {
      key: 'person',
      header: 'Name',
      phone: 'title',
      className: 'md:min-w-52',
      cell: (person) => (
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Person name={person.name} note={person.is_self ? `${person.email} (you)` : person.email} />
          {person.status === 'blocked' && <StatusPill set="account" value="blocked" />}
        </span>
      ),
    },
    { key: 'role', header: 'Role', from: 'lg', className: 'whitespace-nowrap', cell: (person) => person.role_label },
    { key: 'two_factor', header: 'Two-factor', phone: 'aside', cell: (person) => <TwoFactor person={person} /> },
    {
      key: 'password',
      header: 'Password age',
      from: 'lg',
      className: 'whitespace-nowrap',
      cell: (person) => {
        if (person.must_change_password) return <TonePill tone="amber">New one asked for</TonePill>;
        return person.password_changed_at ? <span title={dateTime(person.password_changed_at)}>{age(person.password_changed_at)}</span> : <span className="text-ink-500">Unknown</span>;
      },
    },
    { key: 'last', header: 'Last sign-in', className: 'whitespace-nowrap', cell: (person) => (person.last_login_at ? <span title={dateTime(person.last_login_at)}>{timeAgo(person.last_login_at)}</span> : <span className="text-ink-500">Not yet</span>) },
    { key: 'devices', header: 'Devices', align: 'right', cell: (person) => (person.sessions ? <Link href="/admin/security/sessions" className={linkClass}>{number(person.sessions)}</Link> : <span className="text-ink-500">0</span>) },
    {
      key: 'actions',
      header: '',
      phone: 'aside',
      align: 'right',
      cell: (person) =>
        person.is_self ? (
          <Button size="sm" variant="outline" href="/admin/profile" icon={<UserRound size={15} />}>
            My profile
          </Button>
        ) : (
          <RowMenu
            name={person.name}
            items={[
              canEdit && person.two_factor && { label: 'Reset two-factor', icon: <ShieldOff size={17} />, onSelect: () => setReset({ person, open: true }) },
              canEdit && !person.must_change_password && { label: 'Ask for new password', icon: <KeyRound size={17} />, onSelect: () => void requirePassword(person) },
              canEdit && person.sessions > 0 && { label: 'Sign out everywhere', icon: <LogOut size={17} />, danger: true, onSelect: () => void signOut(person) },
              { label: 'Open in Staff', icon: <UserCog size={17} />, href: `/admin/staff?q=${encodeURIComponent(person.email)}` },
            ]}
          />
        ),
    },
  ];

  const active = people.filter((person) => person.status === 'active');
  const withTwoFactor = active.filter((person) => person.two_factor).length;
  return (
    <div className="grid gap-4">
      {locked.length > 0 && <LockedAccounts locked={locked} people={people} onChange={onChange} />}
      <StatRow>
        <StatCard label="Active accounts" value={number(active.length)} icon={<UserCheck />} />
        <StatCard label="With two-factor" value={number(withTwoFactor)} icon={<ShieldCheck />} />
        <StatCard label="Without two-factor" value={number(active.length - withTwoFactor)} icon={<ShieldX />} />
        <StatCard label="Devices signed in" value={number(people.reduce((sum, person) => sum + person.sessions, 0))} icon={<MonitorSmartphone />} />
      </StatRow>
      <ChartCard title="People" icon={<Users />} flush>
        <DataTable caption="People" columns={columns} rows={people} rowKey={(person) => person.id} />
      </ChartCard>
      <PasswordConfirm
        open={!!reset?.open}
        onClose={() => setReset((current) => current && { ...current, open: false })}
        title={`Reset two-factor of ${reset?.person.name}?`}
        text={`For a lost phone. ${reset?.person.name} is signed out, and signs in with the password alone until two-factor is set up again. Do this only when you are sure who asked for it: call the person if the request came by message.`}
        confirmLabel="Reset two-factor"
        danger
        run={(password) => adminApi.post<SecurityUsers>(`/security/users/${reset?.person.id}/reset-two-factor`, { password })}
        onDone={(answer) => {
          onChange(answer);
          toast.success(`Two-factor of ${reset?.person.name} is reset`);
        }}
      />
    </div>
  );
}

function TwoFactor({ person }: { person: SecurityPerson }) {
  const [tone, word] = person.two_factor ? (['mint', 'on'] as const) : person.two_factor_missing ? (['rose', 'missing'] as const) : (['gray', 'off'] as const);
  return (
    <TonePill tone={tone}>
      <span className="md:hidden">2FA</span>
      <span className="md:first-letter:uppercase">{word}</span>
    </TonePill>
  );
}
