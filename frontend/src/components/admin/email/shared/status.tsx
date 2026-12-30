import { TonePill } from '@/components/admin/kit/status-pill';
import type { CampaignStatus, FlowStatus } from '@/types/email';

export const CAMPAIGN_STATUS = {
  draft: { label: 'Draft', tone: 'gray' },
  scheduled: { label: 'Planned', tone: 'blue' },
  sending: { label: 'Sending', tone: 'brand' },
  paused: { label: 'Paused', tone: 'amber' },
  sent: { label: 'Sent', tone: 'mint' },
  cancelled: { label: 'Stopped', tone: 'rose' },
} as const satisfies Record<CampaignStatus, { label: string; tone: string }>;

export const FLOW_STATUS = {
  active: { label: 'Running', tone: 'mint' },
  paused: { label: 'Switched off', tone: 'gray' },
} as const satisfies Record<FlowStatus, { label: string; tone: string }>;

export const CampaignPill = ({ status }: { status: CampaignStatus }) => <TonePill tone={CAMPAIGN_STATUS[status].tone}>{CAMPAIGN_STATUS[status].label}</TonePill>;
export const FlowPill = ({ status }: { status: FlowStatus }) => <TonePill tone={FLOW_STATUS[status].tone}>{FLOW_STATUS[status].label}</TonePill>;
