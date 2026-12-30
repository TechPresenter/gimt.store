'use client';

import { useId } from 'react';
import { TextField } from '@/components/admin/kit/form';
import { SlideOverForm } from '@/components/admin/kit/slide-over';
import { adminApi } from '@/lib/admin/api';
import { useAdmin } from '@/lib/admin/session';
import { useAdminForm } from '@/lib/admin/use-admin-form';
import { cn } from '@/lib/cn';
import { plural } from '@/lib/format';
import type { Permissions } from '@/types/admin';
import type { StaffRole } from '@/types/security';
import { AREAS, GRANTS, grantOf, permissionsWith, RANK, type Area, type Grant } from './areas';

/** A role to change, or a new one that may begin with the rights of another. */
export interface RoleTask {
  role: StaffRole | null;
  copyOf?: StaffRole;
}

const LEVELS = ['none', 'view', 'edit'] as const satisfies Grant[];

interface RolePanelProps {
  open: boolean;
  onClose: () => void;
  task: RoleTask;
  onSaved: (roles: StaffRole[]) => void;
}

export function RolePanel({ open, onClose, task: { role, copyOf }, onSaved }: RolePanelProps) {
  const { can } = useAdmin();
  /** Nobody gives or takes away a right they do not have; what the role has may stay. */
  const mayGive = ({ resource }: Area, level: Grant) => {
    const had = grantOf(role?.permissions ?? {}, resource);
    const higher = RANK[level] > RANK[had] ? level : had;
    return level === had || (higher !== 'none' && can(resource, higher));
  };
  const highest = (area: Area, wanted: Grant): Grant => LEVELS.findLast((level) => RANK[level] <= RANK[wanted] && mayGive(area, level)) ?? 'none';

  const form = useAdminForm<{ label: string; permissions: Permissions }, StaffRole[]>({
    initial: {
      label: role?.label ?? (copyOf ? `${copyOf.label} (copy)` : ''),
      permissions: permissionsWith((area) => highest(area, grantOf((role ?? copyOf)?.permissions ?? {}, area.resource))),
    },
    save: (values) => (role ? adminApi.put<StaffRole[]>(`/roles/${role.key}`, values) : adminApi.post<StaffRole[]>('/roles', values)),
    savedMessage: role ? 'Role saved' : 'Role added',
    check: ({ label, permissions }) => ({
      ...(label.trim() ? {} : { label: 'Enter a name.' }),
      ...(Object.keys(permissions).length ? {} : { permissions: 'Choose at least one area.' }),
    }),
    onSaved: (roles) => {
      onSaved(roles);
      onClose();
    },
  });
  const { permissions } = form.values;
  const now = AREAS.map(({ resource }) => grantOf(permissions, resource));
  const problem = form.errors.permissions;

  return (
    <SlideOverForm
      open={open}
      onClose={onClose}
      form={form}
      title={role ? `Change ${role.label}` : copyOf ? `Copy of ${copyOf.label}` : 'Add a role'}
      description={role?.people ? `${plural(role.people, 'person has', 'people have')} this role. Changes count at once.` : undefined}
      saveLabel={role ? 'Save' : 'Add role'}
    >
      <TextField form={form} name="label" label="Name" required maxLength={40} autoComplete="off" data-autofocus={!role || undefined} />
      {/* The form puts the focus on what is wrong. */}
      <fieldset disabled={form.saving} aria-invalid={!!problem || undefined} tabIndex={-1} className="min-w-0 scroll-mt-4 outline-none">
        <legend className="mb-1.5 text-[13px] font-semibold text-ink-900">Rights</legend>
        {problem && (
          <p role="alert" className="mb-2 text-[13px] font-medium text-rose">
            {problem}
          </p>
        )}
        <div className="rounded-xl border border-line">
          <AreaRow className="rounded-t-xl bg-head" label="All areas" value={now.every((level) => level === now[0]) ? now[0] : undefined} onChange={(level) => form.set('permissions', permissionsWith((area) => highest(area, level)))} />
          {AREAS.map((area, i) => (
            <AreaRow
              key={area.resource}
              label={area.label}
              Icon={area.Icon}
              pages={area.pages.length > 1 ? area.pages.join(', ') : undefined}
              className={area.Icon && 'border-t border-line'}
              value={now[i]}
              isAllowed={(level) => mayGive(area, level)}
              onChange={(level) => form.set('permissions', permissionsWith((other) => (other === area ? level : grantOf(permissions, other.resource))))}
            />
          ))}
        </div>
      </fieldset>
    </SlideOverForm>
  );
}

interface AreaRowProps extends Partial<Pick<Area, 'Icon'>> {
  label: string;
  pages?: string;
  value?: Grant;
  isAllowed?: (level: Grant) => boolean;
  onChange: (level: Grant) => void;
  className?: string;
}

function AreaRow({ label, Icon, pages, value, isAllowed, onChange, className }: AreaRowProps) {
  const name = useId();
  return (
    <div role="radiogroup" aria-labelledby={`${name}-label`} aria-describedby={pages && `${name}-pages`} className={cn('flex flex-wrap items-center gap-x-4 gap-y-2 px-3.5 py-2.5', className)}>
      <span aria-hidden className="w-5 shrink-0 text-accent">
        {Icon && <Icon size={18} />}
      </span>
      <span className="min-w-0 flex-1 basis-40">
        <span id={`${name}-label`} className="block text-sm font-semibold text-ink-950">
          {label}
        </span>
        {pages && (
          <span id={`${name}-pages`} className="block text-[12.5px] leading-snug text-ink-500">
            {pages}
          </span>
        )}
      </span>
      <span className="ml-9 inline-flex shrink-0 gap-0.5 rounded-[10px] bg-tile-7 p-0.75 sm:ml-0">
        {LEVELS.map((level) => {
          const isOff = isAllowed && !isAllowed(level);
          return (
            <label
              key={level}
              title={isOff ? 'You do not have this right yourself' : undefined}
              className={cn(
                'flex min-h-8 min-w-15 items-center justify-center rounded-lg px-2.5 text-[13px] font-semibold transition has-focus-visible:outline-2 has-focus-visible:outline-brand-500',
                value === level ? 'bg-surface text-ink-950 shadow-[0_1px_3px_rgb(16_17_46/0.14)]' : isOff ? 'text-ink-500/60' : 'text-ink-600 hover:text-ink-950',
              )}
            >
              <input type="radio" name={name} className="sr-only" checked={value === level} disabled={isOff} onChange={() => onChange(level)} />
              {GRANTS[level].label}
            </label>
          );
        })}
      </span>
    </div>
  );
}
