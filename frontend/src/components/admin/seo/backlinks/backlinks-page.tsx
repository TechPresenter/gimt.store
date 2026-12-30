'use client';

import { PageHeader } from '@/components/admin/kit/page-header';
import { Loaded } from '@/components/admin/kit/states';
import { Alert } from '@/components/ui/alert';
import { useAdminData } from '@/lib/admin/use-admin-data';
import type { SeoBacklinks } from '@/types/seo';
import { useCanEditSeo, useView, ViewNav } from '../shared';
import { AddLinks } from './add-links';
import { LinkList } from './link-list';
import { BASE } from './names';
import { Overview } from './overview';

const VIEWS = [
  { value: 'overview', label: 'Overview' },
  { value: 'links', label: 'All links' },
];
const ADD = { value: 'add', label: 'Bring links in', help: 'No free service knows all links, so this list puts several sources together. Import the list of Google about once a month; the rest comes by itself.' };

export function BacklinksPage() {
  const canEdit = useCanEditSeo();
  const views = canEdit ? [...VIEWS, ADD] : VIEWS;
  const view = useView(views);
  const overview = useAdminData<SeoBacklinks>('/seo/backlinks/overview');
  return (
    <>
      <PageHeader title="Backlinks" />
      <ViewNav label="Backlinks" base={BASE} views={views} active={view} />
      <Loaded of={overview}>
        {(data) => (
          <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
            {!data.is_checking && <Alert title="The shop is not online yet">Links can be collected already. Whether they are still there is checked as soon as the shop runs on its own domain.</Alert>}
            {view === 'links' ? <LinkList overview={data} onChange={overview.reload} /> : view === ADD.value ? <AddLinks overview={data} onChange={overview.reload} /> : <Overview data={data} onChange={overview.reload} />}
          </div>
        )}
      </Loaded>
    </>
  );
}
