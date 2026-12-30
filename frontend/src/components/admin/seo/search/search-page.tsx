'use client';

import { PageHeader } from '@/components/admin/kit/page-header';
import { Loaded } from '@/components/admin/kit/states';
import { useAdminData } from '@/lib/admin/use-admin-data';
import type { SeoGoogle } from '@/types/seo';
import { useView, ViewNav } from '../shared';
import { ConnectionView } from './connection-view';
import { IndexView } from './index-view';
import { Report } from './report';

const VIEWS = [
  { value: 'results', label: 'Clicks and search terms' },
  { value: 'indexing', label: 'Index and sitemap' },
  { value: 'connection', label: 'Connection' },
];

export function SearchPage() {
  const google = useAdminData<SeoGoogle>('/seo/google');
  const view = useView(VIEWS);
  return (
    <>
      <PageHeader title="Search Console" />
      <Loaded of={google}>
        {(data) => {
          const isReady = data.connection.has_private_key && !!data.site;
          return (
            <>
              {isReady && <ViewNav label="Search Console" base="/admin/seo/search" views={VIEWS} active={view} />}
              {!isReady || view === 'connection' ? <ConnectionView google={data} onChange={google.setData} reload={google.reload} /> : view === 'indexing' ? <IndexView /> : <Report />}
            </>
          );
        }}
      </Loaded>
    </>
  );
}
