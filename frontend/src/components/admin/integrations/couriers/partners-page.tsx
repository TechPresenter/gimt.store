'use client';

import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { PageHeader } from '@/components/admin/kit/page-header';
import { Loaded } from '@/components/admin/kit/states';
import { TabList, TabPanel, Tabs } from '@/components/ui/tabs';
import { useAdminData } from '@/lib/admin/use-admin-data';
import type { CourierPartner, CourierPartners } from '@/types/admin';
import { ParcelTab } from './parcel-tab';
import { PartnerTab } from './partner-tab';

export function PartnersPage() {
  const partners = useAdminData<CourierPartners>('/shipping/partners');
  return (
    <>
      <PageHeader title="Shipping partners" />
      <Loaded of={partners}>{(data) => <Content data={data} onChange={partners.setData} reload={partners.reload} />}</Loaded>
    </>
  );
}

function Content({ data, onChange, reload }: { data: CourierPartners; onChange: (data: CourierPartners) => void; reload: () => void }) {
  const wanted = useSearchParams().get('tab');
  const tabs = [...data.partners.map(({ name, label }) => ({ value: name as string, label })), { value: 'parcels', label: 'Parcels' }];
  const [first] = useState((data.partners.find(({ connection }) => connection.is_saved) ?? data.partners[0])?.name ?? 'parcels');
  const tab = tabs.find(({ value }) => value === wanted)?.value ?? first;
  const replace = (next: CourierPartner) => onChange({ ...data, partners: data.partners.map((partner) => (partner.name === next.name ? next : partner)) });

  return (
    <Tabs defaultValue={tab} value={tab} onChange={(next) => history.replaceState(null, '', `${location.pathname}?tab=${next}`)}>
      <TabList look="page" label="Shipping partners" tabs={tabs} className="mb-4" />
      {data.partners.map((partner) => (
        <TabPanel key={partner.name} value={partner.name}>
          <PartnerTab partner={partner} dispatch={data} onSaved={replace} reload={reload} />
        </TabPanel>
      ))}
      <TabPanel value="parcels">
        <ParcelTab data={data} onSaved={(parcel) => onChange({ ...data, parcel })} />
      </TabPanel>
    </Tabs>
  );
}
