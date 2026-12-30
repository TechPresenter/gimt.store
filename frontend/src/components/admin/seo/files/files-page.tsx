'use client';

import { PageHeader } from '@/components/admin/kit/page-header';
import { Loaded } from '@/components/admin/kit/states';
import { useAdminData } from '@/lib/admin/use-admin-data';
import type { SeoLlms, SeoRobots, SeoSitemap, SeoStructured } from '@/types/seo';
import { useView, ViewNav } from '../shared';
import { LlmsForm } from './llms-form';
import { RobotsForm } from './robots-form';
import { SitemapView } from './sitemap-view';
import { StructuredForm } from './structured-form';

const VIEWS = [
  { value: 'structured', label: 'Structured data', help: 'Tells Google in its own language what the shop is and sells. Products, prices, stock, reviews and articles are described by themselves; here is what belongs to the whole shop.' },
  { value: 'robots', label: 'robots.txt', help: 'Says which pages robots may open. It does not hide a page from Google: for that use “Hide from search engines” in the meta editor.' },
  { value: 'sitemap', label: 'Sitemap' },
  { value: 'llms', label: 'llms.txt', help: 'A short guide to the shop for AI assistants. Some of them read it; the search of Google does not use it.' },
];
const PARTS = { structured: Structured, robots: RobotsFile, sitemap: SitemapFile, llms: LlmsFile };

export function FilesPage() {
  const view = useView(VIEWS);
  const Part = PARTS[view as keyof typeof PARTS];
  return (
    <>
      <PageHeader title="Structured data & files" />
      <ViewNav base="/admin/seo/files" label="Structured data & files" views={VIEWS} active={view} />
      <Part />
    </>
  );
}

function Structured() {
  const data = useAdminData<SeoStructured>('/seo/structured');
  return <Loaded of={data}>{(structured) => <StructuredForm structured={structured} />}</Loaded>;
}
function RobotsFile() {
  const data = useAdminData<SeoRobots>('/seo/robots');
  return <Loaded of={data}>{(robots) => <RobotsForm robots={robots} />}</Loaded>;
}
function SitemapFile() {
  const data = useAdminData<SeoSitemap>('/seo/sitemap');
  return <Loaded of={data}>{(sitemap) => <SitemapView sitemap={sitemap} />}</Loaded>;
}
function LlmsFile() {
  const data = useAdminData<SeoLlms>('/seo/llms');
  return <Loaded of={data}>{(llms) => <LlmsForm llms={llms} />}</Loaded>;
}
