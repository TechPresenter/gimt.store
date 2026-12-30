'use client';

import { Copy, EllipsisVertical, Megaphone, Plus, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { FilterBar, FilterTabs } from '@/components/admin/kit/filter-bar';
import { PageHeader } from '@/components/admin/kit/page-header';
import { useToast } from '@/components/providers/toast';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dropdown } from '@/components/ui/dropdown';
import { EmptyState } from '@/components/ui/empty-state';
import { TabList, TabPanel, Tabs } from '@/components/ui/tabs';
import { adminApi } from '@/lib/admin/api';
import { withExamples } from '@/lib/admin/email/design';
import { useEmailSchema } from '@/lib/admin/email/schema';
import { useAdmin } from '@/lib/admin/session';
import { useAdminList } from '@/lib/admin/use-admin-list';
import { errorMessage } from '@/lib/api-client';
import { date, dateTime, inr, number } from '@/lib/format';
import type { Campaign, CampaignSummary } from '@/types/email';
import { SegmentsTab } from '../audience/segments-tab';
import { StarterDialog, type Beginning } from '../builder/starters';
import { rate } from '../shared/numbers';
import { CAMPAIGN_STATUS, CampaignPill } from '../shared/status';
import { useCampaignActions } from './use-campaign-actions';

const PAGE = '/admin/email/campaigns';

export function CampaignsPage() {
  const router = useRouter();
  const toast = useToast();
  const mayEdit = useAdmin().can('marketing', 'edit');
  const tab = useSearchParams().get('view') === 'audiences' ? 'audiences' : 'campaigns';
  const [isChoosing, setChoosing] = useState(false);
  const show = (next: string) => history.replaceState(null, '', PAGE + (next === 'audiences' ? '?view=audiences' : ''));

  async function create({ name, design, starter }: Beginning) {
    setChoosing(false);
    try {
      const campaign = await adminApi.post<Campaign>('/email/campaigns', { name: `${name || 'Campaign'}, ${date(new Date())}`, ...(starter && { starter }) });
      if (!starter) {
        const { id, name: given, segment_id, rules, per_minute, revision } = campaign;
        await adminApi.put(`/email/campaigns/${id}`, { name: given, design, segment_id, rules, per_minute, revision });
      }
      router.push(`${PAGE}/${campaign.id}`);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  return (
    <>
      <PageHeader title="Campaigns" actions={mayEdit && <Button icon={<Plus size={18} />} onClick={() => setChoosing(true)}>New campaign</Button>} />
      <Tabs defaultValue="campaigns" value={tab} onChange={show}>
        <TabList look="page" label="Campaigns and audiences" className="mb-4" tabs={[{ value: 'campaigns', label: 'Campaigns' }, { value: 'audiences', label: 'Saved audiences' }]} />
        <TabPanel value="campaigns">{tab === 'campaigns' && <CampaignList onNew={() => setChoosing(true)} />}</TabPanel>
        <TabPanel value="audiences">{tab === 'audiences' && <SegmentsTab />}</TabPanel>
      </Tabs>
      <StarterDialog open={isChoosing} onClose={() => setChoosing(false)} use={{ type: 'campaign' }} onPick={(beginning) => void create(beginning)} />
    </>
  );
}

const timeOf = (campaign: CampaignSummary) => campaign.finished_at ?? campaign.started_at ?? campaign.scheduled_at;

function CampaignList({ onNew }: { onNew: () => void }) {
  const router = useRouter();
  const { variables } = useEmailSchema();
  const mayEdit = useAdmin().can('marketing', 'edit');
  const actions = useCampaignActions();
  const list = useAdminList<CampaignSummary, unknown, 'status'>('/email/campaigns', { filters: ['status'], defaults: { sort: 'newest' } });
  const columns: AdminColumn<CampaignSummary>[] = [
    {
      key: 'name',
      header: 'Campaign',
      phone: 'title',
      cell: (campaign) => (
        <>
          <Link href={`${PAGE}/${campaign.id}`} className="font-medium text-ink-900 hover:text-brand-700 hover:underline">{campaign.name}</Link>
          <span className="line-clamp-1 text-[13px] text-ink-500">{withExamples(campaign.subject, variables) || 'No subject yet'}</span>
        </>
      ),
    },
    { key: 'status', header: 'Status', phone: 'aside', cell: (campaign) => <CampaignPill status={campaign.status} /> },
    { key: 'time', header: 'Time', className: 'whitespace-nowrap', cell: (campaign) => (timeOf(campaign) ? dateTime(timeOf(campaign) ?? '') : <span className="text-ink-500">Not planned</span>) },
    { key: 'sent', header: 'Delivered', align: 'right', cell: (campaign) => number(campaign.mails.delivered) },
    { key: 'opened', header: 'Opened', align: 'right', from: 'xl', cell: (campaign) => rate(campaign.mails.opened, campaign.mails.delivered) },
    { key: 'clicked', header: 'Clicked', align: 'right', cell: (campaign) => rate(campaign.mails.clicked, campaign.mails.delivered) },
    { key: 'revenue', header: 'Sales', align: 'right', cell: (campaign) => inr(campaign.mails.revenue) },
  ];
  if (mayEdit) {
    columns.push({
      key: 'actions',
      header: '',
      align: 'right',
      cell: (campaign) => {
        const isBusy = ['scheduled', 'sending', 'paused'].includes(campaign.status);
        return (
          <Dropdown
            align="end"
            label={`Actions for ${campaign.name}`}
            trigger={<EllipsisVertical size={18} />}
            triggerClass="flex size-8 items-center justify-center rounded-lg text-ink-500 hover:bg-brand-50 hover:text-brand-700"
            items={[
              { label: 'Duplicate', icon: <Copy size={16} />, onSelect: () => void actions.duplicate(campaign.id, (copy) => router.push(`${PAGE}/${copy.id}`)) },
              { label: isBusy ? 'Delete (stop it first)' : 'Delete', icon: <Trash2 size={16} />, danger: true, disabled: isBusy, onSelect: () => void actions.remove(campaign, list.reload) },
            ]}
          />
        );
      },
    });
  }
  return (
    <Card flush>
      <FilterTabs list={list} name="status" label="Status" tabs={[{ value: '', label: 'All' }, ...Object.entries(CAMPAIGN_STATUS).map(([value, { label }]) => ({ value, label }))]} />
      <FilterBar list={list} search="Search by name" />
      <DataTable caption="Campaigns" columns={columns} list={list} rowKey={(campaign) => campaign.id} empty={<EmptyState compact icon={<Megaphone />} title="No campaigns yet" text="Pick a ready-made design, choose who gets it, and send it now or later." action={mayEdit && <Button onClick={onNew}>New campaign</Button>} />} />
    </Card>
  );
}
