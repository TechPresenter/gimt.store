'use client';

import { MailPlus, Pencil, Plus, Trash2, Users } from 'lucide-react';
import { useConfirm } from '@/components/admin/kit/confirm';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { FilterBar } from '@/components/admin/kit/filter-bar';
import { PhoneField, SwitchField, TextField } from '@/components/admin/kit/form';
import { PageHeader } from '@/components/admin/kit/page-header';
import { SlideOverForm, usePanel } from '@/components/admin/kit/slide-over';
import { StatusPill, TonePill } from '@/components/admin/kit/status-pill';
import { useToast } from '@/components/providers/toast';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { RadioCards } from '@/components/ui/choice';
import { EmptyState } from '@/components/ui/empty-state';
import { adminApi } from '@/lib/admin/api';
import { timeAgo } from '@/lib/admin/dates';
import { useAdmin } from '@/lib/admin/session';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { statusOptions } from '@/lib/admin/status';
import { changes, useAdminForm } from '@/lib/admin/use-admin-form';
import { useAdminList } from '@/lib/admin/use-admin-list';
import { date } from '@/lib/format';
import { readablePhone } from '@/lib/phone';
import type { AdminRole, StaffMember } from '@/types/admin';
import type { StaffRole } from '@/types/security';
import { inWords } from '../../roles/areas';
import { Person } from '../shared';

export function StaffList() {
  const { user, can } = useAdmin();
  const canEdit = can('staff', 'edit');
  const panel = usePanel<StaffMember>();
  const { data, error } = useAdminData<StaffRole[]>('/roles');
  const roles = data ?? [];
  const list = useAdminList<StaffMember, unknown, 'role' | 'status'>('/staff', { filters: ['role', 'status'] });

  const columns: AdminColumn<StaffMember>[] = [
    { key: 'name', header: 'Name', phone: 'title', sort: 'name', cell: (s) => <Person name={s.name} note={s.id === user.id ? `${s.email} (you)` : s.email} /> },
    { key: 'role', header: 'Role', cell: (s) => <TonePill tone={s.role === 'super_admin' ? 'brand' : 'blue'}>{roles.find(({ key }) => key === s.role)?.label ?? (data ? s.role : '…')}</TonePill> },
    { key: 'phone', header: 'Phone', from: 'lg', cell: (s) => (s.phone && readablePhone(s.phone)) ?? <span className="text-ink-500">None</span> },
    { key: 'login', header: 'Last login', className: 'whitespace-nowrap', cell: (s) => (s.last_login_at ? timeAgo(s.last_login_at) : <span className="text-ink-500">Not yet</span>) },
    { key: 'added', header: 'Added', from: 'xl', sort: 'newest', className: 'whitespace-nowrap', cell: (s) => date(s.created_at) },
    { key: 'status', header: 'Status', phone: 'aside', cell: (s) => <StatusPill set="account" value={s.status} /> },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (s) =>
        canEdit && (
          <Button size="sm" variant="outline" icon={<Pencil size={14} />} onClick={() => panel.show(s)}>
            Edit
          </Button>
        ),
    },
  ];
  const add = canEdit && (
    <Button icon={<Plus size={17} />} onClick={() => panel.show(null)}>
      Add colleague
    </Button>
  );

  return (
    <>
      <PageHeader title="Staff" actions={add} />
      {error && (
        <Alert tone="error" title="The roles could not be loaded" className="mb-4">
          {error.message}
        </Alert>
      )}
      <Card flush>
        <FilterBar
          list={list}
          search="Search by name or e-mail"
          filters={[
            { name: 'role', label: 'Role', all: 'All roles', options: roles.map(({ key, label }) => ({ value: key, label })) },
            { name: 'status', label: 'Status', all: 'Active and blocked', options: statusOptions('account') },
          ]}
        />
        <DataTable caption="Staff" columns={columns} list={list} rowKey={(s) => s.id} empty={<EmptyState compact icon={<Users />} title="No colleagues yet" action={add} />} />
      </Card>
      <StaffPanel key={panel.key} roles={roles} open={panel.open} onClose={panel.close} member={panel.item} onSaved={list.reload} />
    </>
  );
}

interface Values {
  name: string;
  email: string;
  phone: string;
  role: AdminRole;
  active: boolean;
}

function StaffPanel({ open, onClose, member, roles, onSaved }: { open: boolean; onClose: () => void; member: StaffMember | null; roles: StaffRole[]; onSaved: () => void }) {
  const { user } = useAdmin();
  const isMe = member?.id === user.id;
  const confirm = useConfirm();
  const toast = useToast();
  const invite = async () => {
    if (!member) return;
    await confirm({
      title: `Invite ${member.name} again?`,
      text: `A new link goes to ${member.email}. The link sent before stops working.`,
      confirmLabel: 'Send invitation',
      run: async () => toast.success((await adminApi.post<{ message: string }>(`/staff/${member.id}/invite`)).message),
    });
  };
  const remove = async () => {
    if (!member) return;
    const done = await confirm({
      title: `Remove ${member.name}?`,
      text: 'The account is deleted and the invitation link stops working.',
      confirmLabel: 'Remove colleague',
      danger: true,
      run: () => adminApi.del(`/staff/${member.id}`),
    });
    if (!done) return;
    onSaved();
    onClose();
  };
  const bodyOf = ({ active, ...values }: Values) => ({ ...values, status: active ? 'active' : 'blocked' });
  const form = useAdminForm<Values, StaffMember>({
    initial: { name: member?.name ?? '', email: member?.email ?? '', phone: member?.phone ?? '', role: member?.role ?? 'orders', active: member?.status !== 'blocked' },
    save: (values, saved) => (member ? adminApi.put<StaffMember>(`/staff/${member.id}`, changes(bodyOf(saved), bodyOf(values))) : adminApi.post<StaffMember>('/staff', bodyOf(values))),
    savedMessage: member ? 'Colleague saved' : 'Invitation sent',
    onSaved: () => {
      onSaved();
      onClose();
    },
  });
  return (
    <SlideOverForm open={open} onClose={onClose} form={form} title={member ? `Edit ${member.name}` : 'Add colleague'} saveLabel={member ? 'Save' : 'Send invitation'}>
      {!member && <Alert>Your colleague gets an e-mail with a link to choose a password. The link works for 3 days.</Alert>}
      <TextField form={form} name="name" label="Name" required maxLength={120} autoComplete="off" />
      <TextField form={form} name="email" label="E-mail" type="email" required autoComplete="off" hint="Used to log in." />
      <PhoneField form={form} name="phone" label="Mobile number" autoComplete="off" />
      {isMe ? (
        <Alert>You cannot change your own role or block yourself. Another Super Admin can do that.</Alert>
      ) : (
        <>
          <div>
            <RadioCards legend="Role" className="gap-2" value={form.values.role} onChange={(role) => form.set('role', role)} options={roles.map(({ key, label, permissions }) => ({ value: key, title: label, description: inWords(permissions) }))} />
            {form.errors.role && <p className="mt-1.5 text-[13px] text-rose">{form.errors.role}</p>}
          </div>
          {member && !member.last_login_at && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line p-3">
              <p className="min-w-full text-[13px]">{member.name} has not logged in yet.</p>
              {member.status === 'active' && (
                <Button size="sm" variant="outline" icon={<MailPlus size={15} />} onClick={invite}>
                  Send the invitation again
                </Button>
              )}
              <Button size="sm" variant="danger" icon={<Trash2 size={15} />} onClick={remove}>
                Remove
              </Button>
            </div>
          )}
          {member && <SwitchField form={form} name="active" label="Can log in" hint="Switch this off when somebody leaves. It logs the person out at once and keeps the history." />}
        </>
      )}
    </SlideOverForm>
  );
}
