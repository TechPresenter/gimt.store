'use client';

import { Laptop, LogOut, MonitorSmartphone, ShieldCheck, Smartphone, Trash2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useToast } from '@/components/providers/toast';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { adminApi } from '@/lib/admin/api';
import { timeAgo } from '@/lib/admin/dates';
import { errorMessage } from '@/lib/api-client';
import { date, time } from '@/lib/format';
import type { OwnProfile, SignedInDevice, TrustedDevice } from '@/types/security';
import { ChartCard } from '../kit/chart-card';
import { useConfirm } from '../kit/confirm';
import { DataTable, type AdminColumn } from '../kit/data-table';
import { TonePill } from '../kit/status-pill';
import { useProfile } from './profile-frame';

const isPhone = (device: string) => /android|iphone|ipad|ios|phone|mobile/i.test(device);

function Device({ name, children }: { name: string; children?: ReactNode }) {
  const Icon = isPhone(name) ? Smartphone : Laptop;
  return (
    <span className="flex items-center gap-2.5">
      <Icon size={18} aria-hidden className="shrink-0 text-accent" />
      <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
        <span className="font-medium whitespace-nowrap text-ink-950">{name}</span>
        {children}
      </span>
    </span>
  );
}

/** Only the long addresses of IPv6 go on in a second line. */
function Address({ ip }: { ip: string | null }) {
  return <span className={ip?.includes(':') ? 'wrap-anywhere' : 'whitespace-nowrap'}>{ip ?? '–'}</span>;
}

/** Breaks between date and time only. */
function Moment({ at }: { at: string }) {
  return (
    <>
      <span className="whitespace-nowrap">{date(at)},</span> <span className="whitespace-nowrap">{time(at)}</span>
    </>
  );
}

export function Devices() {
  const { profile, setProfile, reload } = useProfile();
  const confirm = useConfirm();
  const toast = useToast();
  const [removing, setRemoving] = useState<number | null>(null);
  const others = profile.sessions.filter((device) => !device.is_current).length;

  /** A device that is refused may be gone already, so the list is asked for again. */
  async function remove(path: string) {
    try {
      setProfile(await adminApi.del<OwnProfile>(path));
    } catch (error) {
      reload();
      throw error;
    }
  }
  async function end(title: string, path: string, done: string) {
    const run = () => remove(path);
    if (await confirm({ title, text: 'Work that is not saved there is lost.', confirmLabel: 'Sign out', danger: true, run })) toast.success(done);
  }
  async function forget({ id, device }: TrustedDevice) {
    setRemoving(id);
    try {
      await remove(`/profile/trusted-devices/${id}`);
      toast.success(`${device} has to enter a code again`);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setRemoving(null);
    }
  }

  const signedIn: AdminColumn<SignedInDevice>[] = [
    { key: 'device', header: 'Device', phone: 'title', cell: (s) => <Device name={s.device}>{s.is_current && <TonePill tone="mint">This device</TonePill>}</Device> },
    { key: 'ip', header: 'IP address', cell: (s) => <Address ip={s.ip} /> },
    { key: 'since', header: 'Signed in', from: 'xl', cell: (s) => <Moment at={s.started_at} /> },
    { key: 'seen', header: 'Last active', className: 'whitespace-nowrap', cell: (s) => (s.is_current ? 'now' : timeAgo(s.last_seen_at)) },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (s) =>
        !s.is_current && (
          <Button size="sm" variant="outline" icon={<LogOut size={15} />} aria-label={`Sign out ${s.device}`} onClick={() => void end(`Sign out ${s.device}?`, `/profile/sessions/${s.id}`, `${s.device} was signed out`)}>
            Sign out
          </Button>
        ),
    },
  ];
  const trusted: AdminColumn<TrustedDevice>[] = [
    { key: 'device', header: 'Device', phone: 'title', cell: (t) => <Device name={t.device} /> },
    { key: 'ip', header: 'IP address', cell: (t) => <Address ip={t.ip} /> },
    { key: 'used', header: 'Last used', from: 'xl', className: 'whitespace-nowrap', cell: (t) => timeAgo(t.last_used_at) },
    { key: 'until', header: 'No code until', className: 'whitespace-nowrap', cell: (t) => date(t.expires_at) },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (t) => (
        <Button size="sm" variant="outline" icon={<Trash2 size={15} />} aria-label={`Remove ${t.device}`} loading={removing === t.id} disabled={removing !== null} onClick={() => void forget(t)}>
          Remove
        </Button>
      ),
    },
  ];

  return (
    <>
      <ChartCard
        title="Signed in now"
        icon={<MonitorSmartphone />}
        flush
        action={
          others > 0 && (
            <Button size="sm" variant="outline" icon={<LogOut size={15} />} onClick={() => void end('Sign out all other devices?', '/profile/sessions', 'All other devices were signed out')}>
              Sign out all others
            </Button>
          )
        }
      >
        <DataTable caption="Devices that are signed in now" columns={signedIn} rows={profile.sessions} rowKey={(s) => s.id} />
      </ChartCard>
      <ChartCard title="Trusted computers" help="On these computers the password is enough: the code of the two-factor sign-in is not asked for." icon={<ShieldCheck />} flush>
        <DataTable caption="Trusted computers" columns={trusted} rows={profile.trusted_devices} rowKey={(t) => t.id} empty={<EmptyState compact icon={<ShieldCheck />} title="No trusted computers" text="A computer appears here after you tick “Trust this computer” while entering a code." />} />
      </ChartCard>
    </>
  );
}
