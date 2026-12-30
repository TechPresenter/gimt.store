import { BellRing, History, KeyRound, MonitorSmartphone, ShieldCheck, UserRound } from 'lucide-react';

const BASE = '/admin/profile';

/** Parts of "My profile" in the order of the list. Each has an address of its own; the first one is the page itself. */
export const PARTS = [
  { key: 'personal', href: BASE, label: 'Personal information', short: 'Personal', icon: UserRound },
  { key: 'password', href: `${BASE}/password`, label: 'Password', short: 'Password', icon: KeyRound },
  { key: 'two-factor', href: `${BASE}/two-factor`, label: 'Two-factor sign-in', short: 'Two-factor', icon: ShieldCheck },
  { key: 'devices', href: `${BASE}/devices`, label: 'Devices', short: 'Devices', icon: MonitorSmartphone },
  { key: 'notifications', href: `${BASE}/notifications`, label: 'Notifications', short: 'Notifications', icon: BellRing },
  { key: 'activity', href: `${BASE}/activity`, label: 'Activity', short: 'Activity', icon: History },
] as const;

export type PartKey = (typeof PARTS)[number]['key'];

export const partAt = (path: string) => PARTS.find((part) => part.href === path);
