'use client';

import { LockKeyhole, LockKeyholeOpen } from 'lucide-react';
import { useState } from 'react';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { Person } from '@/components/admin/ops/shared';
import { useToast } from '@/components/providers/toast';
import { Button } from '@/components/ui/button';
import { adminApi } from '@/lib/admin/api';
import { today } from '@/lib/admin/dates';
import { useAdmin } from '@/lib/admin/session';
import { errorMessage } from '@/lib/api-client';
import { dateTime, isoDate, time } from '@/lib/format';
import type { SecurityPerson, SecurityUsers } from '@/types/security';
import { AddressCell } from '../shared';

type Lock = SecurityUsers['locked'][number];

export function LockedAccounts({ locked, people, onChange }: { locked: Lock[]; people: SecurityPerson[]; onChange: (users: SecurityUsers) => void }) {
  const canEdit = useAdmin().can('staff', 'edit');
  const toast = useToast();
  const [busy, setBusy] = useState<number | null>(null);

  async function unlock({ id, email }: Lock) {
    setBusy(id);
    try {
      onChange(await adminApi.del<SecurityUsers>(`/security/locks/${id}`));
      toast.success(`${email} is unlocked`);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(null);
    }
  }

  const columns: AdminColumn<Lock>[] = [
    {
      key: 'account',
      header: 'Account',
      phone: 'title',
      cell: (lock) => {
        const person = people.find(({ id }) => id === lock.user_id);
        return <Person name={person?.name ?? lock.email} note={person ? lock.email : 'No account with this address'} />;
      },
    },
    { key: 'ip', header: 'Locked for', cell: ({ ip }) => (ip ? <AddressCell ip={ip} /> : 'Networks not used before') },
    { key: 'until', header: 'Until', className: 'whitespace-nowrap', cell: ({ until }) => (isoDate(until) === today() ? time(until) : dateTime(until)) },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (lock) =>
        canEdit && (
          <Button size="sm" variant="outline" icon={<LockKeyholeOpen size={15} />} loading={busy === lock.id} onClick={() => void unlock(lock)}>
            Unlock
          </Button>
        ),
    },
  ];
  return (
    <ChartCard title="Locked accounts" icon={<LockKeyhole />} flush>
      <DataTable caption="Locked accounts" columns={columns} rows={locked} rowKey={(lock) => lock.id} />
    </ChartCard>
  );
}
