'use client';

import { CircleCheck, CornerDownRight, Unlink } from 'lucide-react';
import { useState } from 'react';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { ErrorState } from '@/components/admin/kit/states';
import { usePanel } from '@/components/admin/kit/slide-over';
import { useToast } from '@/components/providers/toast';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { adminApi } from '@/lib/admin/api';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { errorMessage } from '@/lib/api-client';
import type { AdminRedirect, SeoBacklink } from '@/types/seo';
import { RedirectPanel, type RedirectDraft } from '../redirects/redirect-panel';
import { readable, ShopLink, useCanEditSeo } from '../shared';
import { BASE } from './names';

/** Redirects for pages that are gone. What was made stays on screen, so that the result can be seen and tried. */
export function useQuickRedirect(onMade: () => void) {
  const toast = useToast();
  const panel = usePanel<RedirectDraft>();
  /** Old page → page it leads to now. */
  const [made, setMade] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);

  async function make(from: string, to: string) {
    setBusy(from);
    try {
      const { to_path } = await adminApi.post<AdminRedirect>('/seo/redirects', { from_path: from, to_path: to });
      setMade((current) => ({ ...current, [from]: to_path }));
      onMade();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(null);
    }
  }
  return { made, busy, make, panel, choose: (from: string) => panel.show({ from_path: from, to_path: '', code: 301 }) };
}
type QuickRedirect = ReturnType<typeof useQuickRedirect>;

/** Below a page that is gone: the button that leads its visitors on, and afterwards where they arrive. */
export function MissingAction({ link: { target, suggestion }, quick: { made, busy, make, choose } }: { link: SeoBacklink; quick: QuickRedirect }) {
  const canEdit = useCanEditSeo();
  if (!target) return null;
  const to = made[target];
  if (to) {
    return (
      <p role="status" className="flex items-start gap-1.5 text-[13px] text-mint-ink">
        <CircleCheck size={16} aria-hidden className="mt-px shrink-0" />
        <span>
          Redirect made. It now leads to <ShopLink path={to} />
        </span>
      </p>
    );
  }
  if (!canEdit) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {suggestion && (
        <Button size="sm" icon={<CornerDownRight size={15} />} loading={busy === target} disabled={busy !== null} title={suggestion.path} onClick={() => void make(target, suggestion.path)} className="max-w-full min-w-0 shrink!">
          <span className="truncate">Redirect to “{suggestion.name}”</span>
        </Button>
      )}
      <Button size="sm" variant={suggestion ? 'ghost' : 'outline'} disabled={busy !== null} onClick={() => choose(target)}>
        {suggestion ? 'Another page' : 'Choose a page'}
      </Button>
    </div>
  );
}

export const ChooseTarget = ({ quick: { panel }, onSaved }: { quick: QuickRedirect; onSaved: () => void }) => <RedirectPanel key={panel.key} open={panel.open} onClose={panel.close} redirect={panel.item} onSaved={onSaved} />;

const SHOWN = 4;

/** On the overview: links whose visitors land on "page not found". `count` is how many there are. */
export function MissingCard({ count, onChange }: { count: number; onChange: () => void }) {
  const list = useAdminData<SeoBacklink[]>('/seo/backlinks', { state: 'missing', per_page: SHOWN });
  const quick = useQuickRedirect(onChange);
  if (list.data ? !list.data.length : !count) return null;
  return (
    <ChartCard title="Links that lead to a missing page" icon={<Unlink />} help="Visitors land on “page not found”. A redirect leads them to the right page." viewAll={`${BASE}/links?state=missing`} flush>
      {list.data ? (
        <ul className="divide-y divide-line border-t border-line">
          {list.data.map((link) => (
            <li key={link.id} className="flex flex-wrap items-center gap-x-6 gap-y-2 px-4.5 py-3">
              <span className="min-w-0 flex-1 basis-64">
                <span className="block text-sm font-semibold break-all text-ink-950">{readable(link.target ?? '')}</span>
                <span className="mt-0.5 block text-[13px] break-words text-ink-600">
                  Link on{' '}
                  <a href={link.url} target="_blank" rel="noreferrer" className="font-medium text-brand-700 hover:underline">
                    {link.domain}
                    <span className="sr-only"> (opens in a new tab)</span>
                  </a>
                  {link.anchor && <>, with the words “{link.anchor}”</>}
                </span>
              </span>
              <MissingAction link={link} quick={quick} />
            </li>
          ))}
        </ul>
      ) : list.error ? (
        <ErrorState compact message={list.error.message} onRetry={list.reload} />
      ) : (
        <div className="grid gap-5 px-4.5 pb-4.5">
          {Array.from({ length: Math.min(count, SHOWN) }, (_, i) => (
            <Skeleton key={i} className="h-11" />
          ))}
        </div>
      )}
      <ChooseTarget
        quick={quick}
        onSaved={() => {
          list.reload();
          onChange();
        }}
      />
    </ChartCard>
  );
}
