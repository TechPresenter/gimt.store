'use client';

import { ArrowLeft, Pencil } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Loaded } from '@/components/admin/kit/states';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/input';
import { SmartLink } from '@/components/ui/smart-link';
import { Spinner } from '@/components/ui/spinner';
import { pageName, pageOf, sectionsOf } from '@/lib/admin/design/document';
import { usePreview } from '@/lib/admin/design/use-preview';
import { useSectionData } from '@/lib/admin/design/use-section-data';
import { useAdminData } from '@/lib/admin/use-admin-data';
import type { DesignDoc, DesignState, PreviewPage } from '@/types/design';

const NO_OUTLINE = { target: null, scroll: false };
const ignore = () => undefined;

/** The saved draft at full size, as a visitor would use it. The address can be sent to colleagues who may open the admin panel. */
export function DraftPreview() {
  const state = useAdminData<DesignState>('/design');
  return (
    <Loaded
      of={state}
      skeleton={
        <div className="flex h-dvh items-center justify-center">
          <Spinner size={34} label="Loading the draft" />
        </div>
      }
    >
      {({ doc }) => <Draft doc={doc} />}
    </Loaded>
  );
}

function Draft({ doc }: { doc: DesignDoc }) {
  const [page, setPage] = useState<PreviewPage>(() => {
    const wanted = new URLSearchParams(location.search).get('page') as PreviewPage | null;
    return wanted === 'offers' || (wanted && pageOf(doc, wanted)) ? wanted : 'home';
  });
  const { data } = useSectionData(useMemo(() => sectionsOf(doc, page), [doc, page]));
  const { frame, isReady } = usePreview({ doc, page, data, selected: NO_OUTLINE, popup: null, interactive: true, onMessage: ignore });
  const pages: PreviewPage[] = ['home', 'offers', ...doc.pages.map(({ id }): PreviewPage => `page:${id}`)];

  return (
    <div className="flex h-dvh flex-col">
      <header className="flex items-center gap-3 bg-ink-900 px-3 py-2 text-surface">
        <h1 className="sr-only">Draft of the shop</h1>
        <SmartLink href="/admin/design" className="flex size-9 shrink-0 items-center justify-center rounded-lg hover:bg-white/10">
          <ArrowLeft size={19} aria-hidden />
          <span className="sr-only">Back to the design studio</span>
        </SmartLink>
        <p className="hidden min-w-0 flex-1 truncate text-sm sm:block">
          <strong>Draft.</strong> Visitors see it after publishing.
        </p>
        <Select
          aria-label="Page"
          value={page}
          onChange={(e) => setPage(e.target.value as PreviewPage)}
          options={pages.map((value) => ({ value, label: pageName(doc, value) }))}
          className="ml-auto w-48 min-w-0"
        />
        <Button size="sm" variant="white" href={`/admin/design?page=${encodeURIComponent(page)}`} icon={<Pencil size={15} />} className="hidden! lg:inline-flex!">
          Edit
        </Button>
      </header>
      <div className="relative min-h-0 flex-1">
        <iframe ref={frame} src="/studio-preview" title="Draft of the shop" className="absolute inset-0 size-full border-0" />
        {!isReady && (
          <div className="absolute inset-0 flex items-center justify-center bg-surface">
            <Spinner size={34} label="Loading the draft" />
          </div>
        )}
      </div>
    </div>
  );
}
