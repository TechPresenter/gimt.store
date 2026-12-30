'use client';

import { ChartSpline, Trash2, TriangleAlert } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { TextField } from '@/components/admin/kit/form';
import { SlideOver, SlideOverForm } from '@/components/admin/kit/slide-over';
import { ErrorState } from '@/components/admin/kit/states';
import { TrendChart } from '@/components/admin/kit/trend-chart';
import { ViewSwitch } from '@/components/admin/kit/view-switch';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { adminApi } from '@/lib/admin/api';
import { addDays, shortDate } from '@/lib/admin/dates';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { useAdminForm } from '@/lib/admin/use-admin-form';
import { number, percent, plural } from '@/lib/format';
import type { SeoKeyword, SeoKeywordDetail, SeoRankings } from '@/types/seo';
import { Figures } from '../overview/figures';
import { dayLabels } from '../overview/traffic';
import { ShopLink, toPath, useCanEditSeo } from '../shared';
import { place } from './bands';
import { Moved } from './moved';
import { PERIODS, type Period } from './summary';
import { TagField } from './tag-field';

interface WordPanelProps {
  open: boolean;
  onClose: () => void;
  word: SeoKeyword;
  until: string | null;
  tags: SeoRankings['tags'];
  onSaved: () => void;
  onRemove: () => void;
}

/** Everything about one search word; who may edit also finds its settings here. */
export function WordPanel(props: WordPanelProps) {
  const canEdit = useCanEditSeo();
  if (canEdit) return <Editor {...props} />;
  return (
    <SlideOver wide open={props.open} onClose={props.onClose} title={props.word.phrase}>
      <div className="grid gap-5">
        <Facts {...props} />
      </div>
    </SlideOver>
  );
}

function Editor({ onSaved, onRemove, ...props }: WordPanelProps) {
  const { word, tags } = props;
  const form = useAdminForm({
    initial: { wanted_page: word.wanted_page ?? '', tag: word.tag },
    save: ({ wanted_page, tag }) => adminApi.patch<SeoKeyword>(`/seo/rankings/${word.id}`, { wanted_page: toPath(wanted_page), tag: tag.trim() }),
    savedMessage: 'Saved',
    onSaved,
  });
  return (
    <SlideOverForm
      wide
      open={props.open}
      onClose={props.onClose}
      form={form}
      title={word.phrase}
      extra={
        <Button variant="ghost" icon={<Trash2 size={16} />} onClick={onRemove} disabled={form.saving} className="-ml-3 text-rose! hover:bg-rose-soft!">
          Stop following
        </Button>
      }
    >
      <Facts {...props} onWant={(page) => form.set('wanted_page', page)} wanted={form.values.wanted_page} />
      <Part title="What you want">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField form={form} name="wanted_page" label="Page that should be found" maxLength={400} placeholder="/category/…" hint="You are told when Google shows another page instead. Leave it empty if it does not matter." />
          <TagField form={form} tags={tags} />
        </div>
      </Part>
    </SlideOverForm>
  );
}

const Part = ({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) => (
  <section aria-label={title} className="border-t border-line pt-4.5">
    <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <h3 className="font-body text-[15px] font-semibold text-ink-950">{title}</h3>
      {action}
    </div>
    {children}
  </section>
);

interface FactsProps extends Pick<WordPanelProps, 'word' | 'until'> {
  /** Page in the field "Page that should be found". */
  wanted?: string;
  onWant?: (page: string) => void;
}

function Facts({ word, until, wanted, onWant }: FactsProps) {
  const [period, setPeriod] = useState<Period>('90');
  const detail = useAdminData<SeoKeywordDetail>(`/seo/rankings/${word.id}`, { days: period });
  const { position, change_7d, change_28d, best, clicks, impressions, ctr, warning, page, page_before } = word;
  return (
    <>
      <Figures
        figures={[
          { label: 'Place', value: place(position), note: position === null ? (word.is_waiting ? 'Waiting for Google' : 'Not shown') : best && `Best ${place(best.position)}`, help: 'Average of the last seven days that Google has finished.' },
          {
            label: 'Won or lost',
            value: change_7d === null ? '–' : <Moved places={change_7d} className="text-base!" />,
            note: (
              <span className="flex flex-wrap items-center gap-x-1">
                in 7 days{change_28d !== null && <>, <Moved places={change_28d} /> in 28</>}
              </span>
            ),
            help: 'Places against a week and against four weeks before.',
          },
          { label: 'Clicks', value: number(clicks), note: '28 days' },
          { label: 'Shown', value: number(impressions), note: `${percent(ctr, 1)} clicked`, help: 'How often the shop stood in the results for this word in the last 28 days.' },
        ]}
      />
      {warning && (
        <Alert tone="warning" title={warning === 'other_page' ? 'Google shows another page' : 'Google shows another page than a week ago'}>
          {warning === 'other_page' ? (
            <>
              You want <ShopLink path={word.wanted_page ?? '/'} />, but people see {page ? <ShopLink path={page} /> : 'another page'}. Use the word in the title and text of the page you want, and link to it from the other one.
            </>
          ) : (
            <>
              Before it was {page_before ? <ShopLink path={page_before} /> : 'another page'}, now it is {page ? <ShopLink path={page} /> : 'not known'}. Two pages may compete for this word.
            </>
          )}
        </Alert>
      )}
      <Part title="Place over time, 1 is the top" action={<ViewSwitch label="Period" value={period} options={PERIODS} onChange={setPeriod} />}>
        {detail.error ? (
          <ErrorState compact message={detail.error.message} onRetry={detail.reload} />
        ) : !detail.data ? (
          <Skeleton className="h-64 rounded-xl" />
        ) : (
          <History days={detail.data.days} until={until} period={Number(period)} isWaiting={word.is_waiting} />
        )}
      </Part>
      {!!detail.data?.pages.length && (
        <Part title={detail.data.pages.length > 1 ? 'Pages that Google showed' : 'Page that Google shows'}>
          <ul className="divide-y divide-line rounded-xl border border-line">
            {detail.data.pages.map(({ page: path, days, last_day }) => (
              <li key={path} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-3.5 py-2.5 text-sm">
                <span className="min-w-0 flex-1 basis-52">
                  <ShopLink path={path} />
                  <span className="block text-[13px] text-ink-600">
                    on {plural(days, 'day')}, last on {shortDate(last_day)}
                  </span>
                </span>
                {onWant &&
                  (wanted === path ? (
                    <span className="text-[13px] font-semibold text-mint-ink">This page is wanted</span>
                  ) : (
                    <Button size="sm" variant="ghost" className="max-sm:-ml-3" onClick={() => onWant(path)}>
                      Want this page
                    </Button>
                  ))}
              </li>
            ))}
          </ul>
          {detail.data.pages.length > 1 && (
            <p className="mt-2.5 flex gap-2 text-[13px] text-ink-600">
              <TriangleAlert size={16} aria-hidden className="mt-px shrink-0 text-orange-ink" /> Several pages compete for this word. Usually it helps to decide on one of them and to link to it from the others.
            </p>
          )}
        </Part>
      )}
    </>
  );
}

function History({ days, until, period, isWaiting }: { days: SeoKeywordDetail['days']; until: string | null; period: number; isWaiting: boolean }) {
  const first = days[0]?.day;
  if (!first || !until) {
    return <EmptyState compact icon={<ChartSpline />} title={isWaiting ? 'The first numbers are on their way' : 'Not shown in this period'} text={isWaiting ? 'The history of the last months arrives with the next fetch.' : 'Google did not show the shop for this word. A longer period may have more.'} />;
  }
  const byDay = new Map(days.map((day) => [day.day, day.position]));
  const start = addDays(until, 1 - period);
  // Older days are left out when Google's memory or the shop does not reach that far.
  const length = Math.round((Date.parse(until) - Date.parse(first > start ? first : start)) / 86_400_000) + 1;
  return (
    <TrendChart
      label="Place in Google per day, place 1 is at the top"
      series={[{ key: 'place', label: 'Place' }]}
      data={Array.from({ length }, (_, i) => {
        const day = addDays(until, i + 1 - length);
        return { ...dayLabels(day), values: { place: byDay.get(day) ?? null } };
      })}
      format={place}
      reversed
    />
  );
}
