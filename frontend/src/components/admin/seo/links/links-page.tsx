'use client';

import { PageHeader } from '@/components/admin/kit/page-header';
import { useView, ViewNav } from '../shared';
import { ImageList } from './image-list';
import { WeakPageList } from './weak-page-list';

const VIEWS = [
  { value: 'links', label: 'Pages with few links', help: 'Links in texts and lists count, menu and footer do not. A link from a fitting article or description tells Google that the page matters.' },
  { value: 'images', label: 'Picture texts', help: 'One short sentence about what can be seen, such as “Front cover of Concepts of Physics, volume 1”. People who cannot see the picture hear it, and Google Images finds the picture by it.' },
];

export function LinksPage() {
  const view = useView(VIEWS);
  return (
    <>
      <PageHeader title="Links & images" />
      <ViewNav base="/admin/seo/links" label="Links & images" views={VIEWS} active={view} />
      {view === 'images' ? <ImageList /> : <WeakPageList />}
    </>
  );
}
