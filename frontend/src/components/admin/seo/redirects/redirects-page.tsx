'use client';

import { PageHeader } from '@/components/admin/kit/page-header';
import { useView, ViewNav } from '../shared';
import { MissList } from './miss-list';
import { RedirectList } from './redirect-list';

const VIEWS = [
  { value: 'misses', label: 'Page not found', help: 'Addresses that visitors opened although no page is there. Nothing about the visitor is kept; robots and hacking attempts are left out.' },
  { value: 'redirects', label: 'Redirects', help: 'When you change the web address of a product, category or article, its redirect is added for you.' },
];

export function RedirectsPage() {
  const view = useView(VIEWS);
  return (
    <>
      <PageHeader title="Redirects & 404" />
      <ViewNav base="/admin/seo/redirects" label="Redirects & 404" views={VIEWS} active={view} />
      {view === 'redirects' ? <RedirectList /> : <MissList />}
    </>
  );
}
