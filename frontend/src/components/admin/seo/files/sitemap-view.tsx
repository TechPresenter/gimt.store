'use client';

import { Map as MapIcon } from 'lucide-react';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { timeAgo } from '@/lib/admin/dates';
import { number, plural } from '@/lib/format';
import type { SeoSitemap } from '@/types/seo';
import { KINDS } from '../indexing/names';
import { ShopLink } from '../shared';

type Group = SeoSitemap['groups'][number];

const COLUMNS: AdminColumn<Group>[] = [
  { key: 'name', header: 'Kind of page', phone: 'title', cell: ({ name }) => <span className="font-semibold text-ink-900">{KINDS[name] ?? name}</span> },
  { key: 'pages', header: 'Pages', align: 'right', phone: 'aside', cell: ({ pages }) => number(pages) },
  { key: 'images', header: 'With a picture', align: 'right', cell: ({ with_image }) => (with_image ? number(with_image) : '–') },
  { key: 'changed', header: 'Last change', cell: ({ changed_at }) => (changed_at ? timeAgo(changed_at) : '–') },
  {
    key: 'files',
    header: 'File',
    cell: ({ files }) => (
      <span className="grid gap-1">
        {files.map((file) => (
          <ShopLink key={file} path={file} />
        ))}
      </span>
    ),
  },
];

export function SitemapView({ sitemap }: { sitemap: SeoSitemap }) {
  return (
    <Card flush>
      <CardHeader
        className="mb-0! flex-wrap p-4"
        icon={<MapIcon size={20} />}
        title={`${plural(sitemap.total, 'page')} for search engines`}
        action={
          <div className="flex flex-wrap gap-2.5">
            <Button variant="outline" size="sm" href="/sitemap.xml" target="_blank">
              Open the sitemap
            </Button>
            <Button size="sm" href="/admin/seo/search/indexing">
              Send it to Google
            </Button>
          </div>
        }
      />
      <DataTable caption="Files of the sitemap" rows={sitemap.groups.filter((group) => group.pages > 0)} rowKey={(group) => group.name} columns={COLUMNS} />
    </Card>
  );
}
