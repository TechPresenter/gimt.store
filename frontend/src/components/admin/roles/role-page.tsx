'use client';

import { CopyPlus, KeyRound, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { RowMenu } from '@/components/admin/catalog/row-menu';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { useConfirm } from '@/components/admin/kit/confirm';
import { useIsPhone } from '@/components/admin/kit/data-table';
import { PageHeader } from '@/components/admin/kit/page-header';
import { usePanel } from '@/components/admin/kit/slide-over';
import { Loaded } from '@/components/admin/kit/states';
import { TonePill } from '@/components/admin/kit/status-pill';
import { useToast } from '@/components/providers/toast';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { adminApi } from '@/lib/admin/api';
import { useAdmin } from '@/lib/admin/session';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { cn } from '@/lib/cn';
import { plural } from '@/lib/format';
import type { StaffRole } from '@/types/security';
import { AREAS, areasWith, GRANTS, grantOf, type Grant } from './areas';
import { RolePanel, type RoleTask } from './role-panel';

export function RolePage() {
  const { user, can } = useAdmin();
  const canEdit = can('staff', 'edit');
  const confirm = useConfirm();
  const toast = useToast();
  const isPhone = useIsPhone();
  const state = useAdminData<StaffRole[]>('/roles');
  const panel = usePanel<RoleTask>();

  const reset = ({ key, label, people }: StaffRole) =>
    void confirm({
      title: `Give ${label} its original rights?`,
      text: `The rights and the name the role came with replace the present ones.${people ? ` This counts at once for ${plural(people, 'person', 'people')}.` : ''}`,
      confirmLabel: 'Use original rights',
      run: async () => {
        state.setData(await adminApi.post<StaffRole[]>(`/roles/${key}/reset`));
        toast.success('The original rights are back');
      },
    });
  const remove = ({ key, label }: StaffRole) =>
    void confirm({
      title: `Delete the role ${label}?`,
      text: 'Nobody has this role. It cannot be brought back.',
      confirmLabel: 'Delete role',
      danger: true,
      run: async () => {
        state.setData(await adminApi.del<StaffRole[]>(`/roles/${key}`));
        toast.success('Role deleted');
      },
    });

  const actions = (role: StaffRole): ReactNode => {
    if (!canEdit) return null;
    const mayChange = !role.is_fixed && role.key !== user.role;
    return (
      <>
        {mayChange && (
          <Button size="sm" variant="outline" icon={<Pencil size={14} />} aria-label={`Change ${role.label}`} onClick={() => panel.show({ role })}>
            Change
          </Button>
        )}
        <RowMenu
          name={role.label}
          items={[
            { label: 'Copy', icon: <CopyPlus size={17} />, onSelect: () => panel.show({ role: null, copyOf: role }) },
            mayChange && role.is_changed && { label: 'Original rights', icon: <RotateCcw size={17} />, onSelect: () => reset(role) },
            mayChange && role.is_own && { label: role.people ? 'Delete (somebody has it)' : 'Delete', icon: <Trash2 size={17} />, danger: true, disabled: role.people > 0, onSelect: () => remove(role) },
          ]}
        />
      </>
    );
  };
  const View = isPhone ? RoleList : RoleMatrix;

  return (
    <>
      <PageHeader
        title="Roles & permissions"
        actions={
          canEdit && (
            <Button icon={<Plus size={17} />} onClick={() => panel.show({ role: null })}>
              Add a role
            </Button>
          )
        }
      />
      <Loaded of={state}>{(roles) => <View roles={roles} own={user.role} actions={actions} />}</Loaded>
      {panel.item && <RolePanel key={panel.key} open={panel.open} onClose={panel.close} task={panel.item} onSaved={state.setData} />}
    </>
  );
}

interface ViewProps {
  roles: StaffRole[];
  /** Role of the person who looks. */
  own: string;
  actions: (role: StaffRole) => ReactNode;
}

const People = ({ role: { key, people, label } }: { role: StaffRole }) =>
  people ? (
    <Link href={`/admin/staff?role=${key}`} aria-label={`${plural(people, 'person', 'people')} with the role ${label}`} className="text-[13px] font-medium text-accent-ink hover:underline">
      {plural(people, 'person', 'people')}
    </Link>
  ) : (
    <span className="text-[13px] font-medium text-ink-500">Nobody</span>
  );

const Tag = ({ role, own }: { role: StaffRole; own: string }) =>
  role.key === own ? <TonePill tone="brand">Your role</TonePill> : role.is_own ? <TonePill tone="blue">Custom</TonePill> : role.is_changed ? <TonePill tone="amber">Changed</TonePill> : null;

function GrantSign({ grant, className }: { grant: Grant; className?: string }) {
  const { Icon, look } = GRANTS[grant];
  return (
    <span aria-hidden className={cn('inline-flex size-7 items-center justify-center rounded-md', look, className)}>
      <Icon size={15} />
    </span>
  );
}

function RoleMatrix({ roles, own, actions }: ViewProps) {
  return (
    <ChartCard
      title="Rights"
      icon={<KeyRound />}
      flush
      action={
        <ul className="flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-ink-600">
          {Object.entries(GRANTS).map(([grant, { text }]) => (
            <li key={grant} className="flex items-center gap-1.5">
              <GrantSign grant={grant as Grant} className="size-6" /> {text}
            </li>
          ))}
        </ul>
      }
    >
      <div role="region" aria-label="Rights of all roles" tabIndex={0} className="relative overflow-x-auto rounded-b-panel border-t border-line focus-visible:-outline-offset-2">
        <table className="w-full border-separate border-spacing-0 text-sm">
          <caption className="sr-only">Rights of all roles</caption>
          <thead className="bg-head">
            <tr className="[&>*]:border-b [&>*]:border-line">
              <th scope="col" className="sticky left-0 z-1 min-w-52 bg-head px-5 py-3 text-left align-bottom font-semibold text-ink-900">
                Area
              </th>
              {roles.map((role) => (
                <th key={role.key} scope="col" className="min-w-34 px-2 py-3 align-top font-normal">
                  <span className="flex flex-col items-center gap-1">
                    <span className="font-semibold break-words text-ink-950">{role.label}</span>
                    <People role={role} />
                    <span className="flex h-7 items-center">
                      <Tag role={role} own={own} />
                    </span>
                    <span className="flex h-9 items-center">{actions(role)}</span>
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {AREAS.map(({ resource, label, Icon }, i) => (
              <tr key={resource} className={cn('[&>*]:hover:bg-soft', Icon && i > 0 && '[&>*]:border-t [&>*]:border-line')}>
                <th scope="row" className="sticky left-0 z-1 bg-surface px-5 py-1.5 text-left font-medium text-ink-900">
                  <span className="flex items-center gap-2.5">
                    <span aria-hidden className="w-4.5 shrink-0 text-accent">
                      {Icon && <Icon size={18} />}
                    </span>
                    {label}
                  </span>
                </th>
                {roles.map(({ key, permissions }) => {
                  const grant = grantOf(permissions, resource);
                  return (
                    <td key={key} title={GRANTS[grant].text} className="px-2 py-1.5 text-center">
                      <GrantSign grant={grant} />
                      <span className="sr-only">{GRANTS[grant].text}</span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </ChartCard>
  );
}

const RoleList = ({ roles, own, actions }: ViewProps) => (
  <ul aria-label="Roles" className="grid gap-4">
    {roles.map((role) => (
      <li key={role.key}>
        <Card>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-[16.5px] leading-tight font-bold break-words">{role.label}</h2>
              <People role={role} />
            </div>
            <Tag role={role} own={own} />
          </div>
          <dl className="mt-3 grid gap-2.5 text-sm">
            {(['edit', 'view'] as const).map((level) => {
              const areas = areasWith(role.permissions, level);
              if (!areas.length) return null;
              return (
                <div key={level} className="flex items-start gap-2.5">
                  <GrantSign grant={level} className="shrink-0" />
                  <div className="min-w-0 pt-0.5">
                    <dt className="font-semibold text-ink-950">{GRANTS[level].text}</dt>
                    <dd className="text-ink-600">{areas.length === AREAS.length ? 'Everything' : areas.map(({ label }) => label).join(', ')}</dd>
                  </div>
                </div>
              );
            })}
          </dl>
          <div className="mt-3 flex items-center justify-end gap-1 empty:hidden">{actions(role)}</div>
        </Card>
      </li>
    ))}
  </ul>
);
