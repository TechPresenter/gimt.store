import { TonePill } from '@/components/admin/kit/status-pill';
import type { Tone } from '@/lib/order-status';

interface Period {
  starts_at: string | null;
  ends_at: string | null;
  is_active: boolean;
}

export type PeriodState = 'running' | 'scheduled' | 'ended' | 'off';

export function periodState({ starts_at, ends_at, is_active }: Period): PeriodState {
  if (ends_at && Date.parse(ends_at) < Date.now()) return 'ended';
  if (!is_active) return 'off';
  return starts_at && Date.parse(starts_at) > Date.now() ? 'scheduled' : 'running';
}

const LOOK: Record<PeriodState, [Tone, string]> = { running: ['mint', 'Running'], scheduled: ['blue', 'Scheduled'], ended: ['gray', 'Ended'], off: ['gray', 'Switched off'] };

export function PeriodPill({ offer }: { offer: Period }) {
  const [tone, label] = LOOK[periodState(offer)];
  return <TonePill tone={tone}>{label}</TonePill>;
}
