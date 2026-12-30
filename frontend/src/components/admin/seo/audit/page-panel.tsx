'use client';

import { Pencil } from 'lucide-react';
import type { ReactNode } from 'react';
import { SlideOver } from '@/components/admin/kit/slide-over';
import { Loaded } from '@/components/admin/kit/states';
import { TonePill } from '@/components/admin/kit/status-pill';
import { Button } from '@/components/ui/button';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { fileSize, number, plural } from '@/lib/format';
import type { SeoAuditPageDetail } from '@/types/seo';
import { Facts } from '../../ops/shared';
import { Findings, readable, ScorePill, SeverityPill, ShopLink } from '../shared';
import { PageState } from './page-list';

/** Everything the check read on one page. */
export function PagePanel({ audit, page, open, onClose }: { audit: number; page: number | null; open: boolean; onClose: () => void }) {
  const detail = useAdminData<SeoAuditPageDetail>(page && open ? `/seo/audits/${audit}/pages/${page}` : null);
  return (
    <SlideOver
      open={open}
      onClose={onClose}
      wide
      title={detail.data ? readable(detail.data.path) : 'Page'}
      footer={
        <div className="flex flex-wrap justify-end gap-3">
          {detail.data && (
            <Button variant="outline" icon={<Pencil size={16} />} href={`/admin/seo/meta?q=${encodeURIComponent(readable(detail.data.path))}`}>
              Title and description
            </Button>
          )}
          <Button onClick={onClose}>Close</Button>
        </div>
      }
    >
      <Loaded of={detail}>{(data) => <Detail page={data} />}</Loaded>
    </SlideOver>
  );
}

function Detail({ page }: { page: SeoAuditPageDetail }) {
  const { issues, facts, linked_from } = page;
  return (
    <div className="grid gap-5 text-sm">
      <div className="flex flex-wrap items-center gap-2.5">
        <PageState page={page} />
        {page.score !== null && (
          <span className="flex items-center gap-1.5">
            Score <ScorePill score={page.score} />
          </span>
        )}
        <ShopLink path={page.path} />
      </div>

      <Block title={issues.length ? plural(issues.length, 'problem') : 'No problems on this page'}>
        {issues.length > 0 && (
          <ul className="grid gap-3">
            {issues.map((issue) => (
              <li key={issue.code + issue.detail} className="rounded-xl border border-line p-3.5">
                <p className="flex flex-wrap items-center gap-2">
                  <SeverityPill severity={issue.severity} />
                  <b className="font-semibold text-ink-900">{issue.title}</b>
                  {issue.is_new && <TonePill tone="rose">New</TonePill>}
                </p>
                {issue.detail && <p className="mt-2 rounded-lg bg-soft px-2.5 py-1.5 break-words text-ink-900">{readable(issue.detail)}</p>}
                <p className="mt-2">{issue.fix}</p>
              </li>
            ))}
          </ul>
        )}
      </Block>

      <Block title="What search engines see">
        <Facts
          rows={[
            ['Title', page.title ?? 'none'],
            ['Description', facts?.description],
            ['Main address', facts?.canonical && readable(facts.canonical)],
            ['Leads to', page.redirect_to && readable(page.redirect_to)],
            ['Robots', facts?.robots],
            ['In the sitemap', page.in_sitemap ? 'yes' : 'no'],
            ['Clicks from the homepage', page.depth],
            ['Links to this page', number(page.inlinks)],
            ['Words', page.words === null ? null : number(page.words)],
            ['Pictures', facts && number(facts.images)],
            ['Answer time', page.answer_ms === null ? null : `${number(page.answer_ms)} ms`],
            ['Size of the HTML', page.bytes === null ? null : fileSize(page.bytes)],
          ]}
        />
      </Block>

      {!!facts?.headings.length && (
        <Block title="Headings">
          <ul className="grid gap-1">
            {facts.headings.map(({ level, text }, i) => (
              <li key={i} className="flex gap-2" style={{ paddingLeft: (level - 1) * 14 }}>
                <span className="shrink-0 text-xs font-bold text-brand-600">H{level}</span> <span className="min-w-0 break-words text-ink-900">{text}</span>
              </li>
            ))}
          </ul>
        </Block>
      )}

      {facts && (
        <Block title="Structured data">
          <p className="mb-2">{facts.types.length ? facts.types.join(', ') : 'None on this page.'}</p>
          {facts.types.length > 0 && <Findings findings={facts.findings} good="All required and recommended fields are there." />}
        </Block>
      )}

      {!!facts?.without_alt.length && (
        <Block title="Pictures without a text">
          <Paths paths={facts.without_alt} />
        </Block>
      )}
      {linked_from.length > 0 && (
        <Block title="Pages with a link to it">
          <Paths paths={linked_from} />
        </Block>
      )}
    </div>
  );
}

const Block = ({ title, children }: { title: string; children: ReactNode }) => (
  <section>
    <h3 className="mb-2 text-[15px]">{title}</h3>
    {children}
  </section>
);

const Paths = ({ paths }: { paths: string[] }) => (
  <ul className="grid gap-1">
    {paths.map((path) => (
      <li key={path}>
        <ShopLink path={path} />
      </li>
    ))}
  </ul>
);
