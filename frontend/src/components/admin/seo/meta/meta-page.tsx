'use client';

import { PageHeader } from '@/components/admin/kit/page-header';
import { useView, ViewNav } from '../shared';
import { OverrideList } from './override-list';
import { PatternTab } from './pattern-form';
import { RecordList } from './record-list';

const VIEWS = [
  { value: 'pages', label: 'Pages' },
  { value: 'patterns', label: 'Patterns', help: 'A pattern writes the title and description of every page that has no text of its own.' },
  { value: 'special', label: 'Special addresses', help: 'An entry wins over the texts in “Pages”, over the pattern and over the page itself. Use it for a campaign, or for an address that is not in the list of pages.' },
];
const PARTS = { pages: RecordList, patterns: PatternTab, special: OverrideList };

export function MetaPage() {
  const view = useView(VIEWS);
  const Part = PARTS[view as keyof typeof PARTS];
  return (
    <>
      <PageHeader title="Meta editor" />
      <ViewNav label="Meta editor" base="/admin/seo/meta" views={VIEWS} active={view} />
      <Part />
    </>
  );
}
