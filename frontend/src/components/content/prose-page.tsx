import type { ReactNode } from 'react';
import type { ContentPage } from '@/types/api';
import { Html } from '@/components/ui/html';
import { date } from '@/lib/format';

/** Text of a CMS page beside a column of links or buttons, or alone while there is nothing in that column. */
export function ProsePage({ page, aside }: { page: ContentPage; aside: ReactNode }) {
  return (
    <div className="container-page grid gap-8 py-8 lg:not-has-[>aside:empty]:grid-cols-[minmax(0,1fr)_320px]">
      <article className="min-w-0 sm:rounded-2xl sm:border sm:border-line sm:p-8 sm:shadow-card lg:p-10">
        <Html html={page.body} className="prose max-w-4xl!" />
        <p className="mt-8 text-[13px] text-ink-500">Last updated on {date(page.updated_at)}</p>
      </article>
      <aside className="empty:hidden">{aside}</aside>
    </div>
  );
}
