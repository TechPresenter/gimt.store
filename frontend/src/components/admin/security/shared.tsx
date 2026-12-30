import { Globe, Monitor, Smartphone } from 'lucide-react';
import { Fragment } from 'react';
import type { StatusInfo } from '@/lib/order-status';
import type { Backup, SecurityConnection, SecurityIncident, SignInEntry } from '@/types/security';
import { TonePill } from '../kit/status-pill';

const SEVERITY: Record<SecurityIncident['severity'], StatusInfo> = {
  low: { label: 'Low', tone: 'gray' },
  medium: { label: 'Medium', tone: 'amber' },
  high: { label: 'High', tone: 'rose' },
};

export const SeverityPill = ({ severity }: { severity: SecurityIncident['severity'] }) => <TonePill tone={SEVERITY[severity].tone}>{SEVERITY[severity].label}</TonePill>;

const STATES = {
  signIn: {
    ok: { label: 'Signed in', tone: 'mint' },
    failed: { label: 'Failed', tone: 'amber' },
    blocked: { label: 'Blocked', tone: 'rose' },
  } satisfies Record<SignInEntry['result'], StatusInfo>,
  incident: {
    open: { label: 'Open', tone: 'amber' },
    resolved: { label: 'Resolved', tone: 'mint' },
  } satisfies Record<SecurityIncident['state'], StatusInfo>,
  backup: {
    ready: { label: 'Ready', tone: 'mint' },
    working: { label: 'Working', tone: 'blue' },
    failed: { label: 'Failed', tone: 'rose' },
  } satisfies Record<Backup['state'], StatusInfo>,
  connection: {
    on: { label: 'On', tone: 'mint' },
    off: { label: 'Off', tone: 'gray' },
    problem: { label: 'Problem', tone: 'rose' },
  } satisfies Record<SecurityConnection['state'], StatusInfo>,
};
type StateSets = typeof STATES;

/** <StatePill of="incident" state={incident.state} />; `of`: signIn, incident, backup, connection. */
export function StatePill<S extends keyof StateSets>({ of, state }: { of: S; state: keyof StateSets[S] }) {
  const info = (STATES[of] as Record<string, StatusInfo>)[String(state)];
  return <TonePill tone={info?.tone ?? 'gray'}>{info?.label ?? String(state)}</TonePill>;
}

/** "Chrome on Windows" with the sign of a computer or phone. `current`: the one this page is open on. */
export function DeviceCell({ device, current }: { device: string; current?: boolean }) {
  const Icon = / on (Android|\w*iOS)$/i.test(device) ? Smartphone : / on /.test(device) ? Monitor : Globe;
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <Icon size={18} aria-hidden className="shrink-0 text-ink-500" />
      <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
        <span className="font-medium text-ink-900">{device}</span>
        {current && <TonePill tone="mint">This device</TonePill>}
      </span>
    </span>
  );
}

const OWN_COMPUTER = /^(127\.|::1$|::ffff:127\.)/i;
const OWN_NETWORK = /^(::ffff:)?(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)|^f[cd]|^fe[89ab]/i;

/** The server itself, e.g. a sign-in on the computer the shop runs on. Never to be blocked. */
export const isOwnServer = (ip: string) => OWN_COMPUTER.test(ip);

/** The address something came from. Those of the shop's own computer and network are named. */
export function AddressCell({ ip }: { ip: string | null }) {
  if (!ip) return <span className="text-ink-500">Unknown</span>;
  const known = isOwnServer(ip) ? "The server's own address" : OWN_NETWORK.test(ip) ? 'Own network' : null;
  return (
    <span className="block min-w-0">
      <span className="block break-words text-ink-900 tabular-nums">
        {ip.split(/(?<=:)/).map((part, at) => (
          <Fragment key={at}>
            {part}
            <wbr />
          </Fragment>
        ))}
      </span>
      {known && <span className="block text-xs text-ink-500">{known}</span>}
    </span>
  );
}
