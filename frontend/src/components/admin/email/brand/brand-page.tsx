'use client';

import { useState } from 'react';
import { PageHeader } from '@/components/admin/kit/page-header';
import { TabList, TabPanel, Tabs } from '@/components/ui/tabs';
import { LookForm } from './look-form';
import { RulesForm } from './rules-form';

export function BrandPage() {
  const [tab, setTab] = useState('look');
  return (
    <>
      <PageHeader title="Mail look & limits" />
      <Tabs defaultValue="look" value={tab} onChange={setTab}>
        <TabList look="page" label="Settings of all mails" className="mb-4" tabs={[{ value: 'look', label: 'Look' }, { value: 'rules', label: 'Quiet hours & limits' }]} />
        <TabPanel value="look"><LookForm /></TabPanel>
        <TabPanel value="rules"><RulesForm /></TabPanel>
      </Tabs>
    </>
  );
}
