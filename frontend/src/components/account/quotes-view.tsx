'use client';

import { FileText } from 'lucide-react';
import { useState } from 'react';
import type { BulkQuoteSummary, PageMeta, QuoteKind } from '@/types/api';
import { Feature } from '@/components/providers/features';
import { useToast } from '@/components/providers/toast';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { ConfirmDialog } from '@/components/ui/overlay';
import { Pagination } from '@/components/ui/pagination';
import { Skeleton } from '@/components/ui/skeleton';
import { api, errorMessage } from '@/lib/api-client';
import { date, inr, isoDate, number } from '@/lib/format';
import { QUOTE_STATUS } from '@/lib/order-status';
import { routes } from '@/lib/urls';
import { useApi, useSubmit } from '@/lib/use-api';
import { AccountHeading } from './account-shell';
import { LoadError } from './load-error';

const KINDS: Record<QuoteKind, string> = {
  bulk_order: 'Bulk order',
  partnership: 'Partnership',
  custom_book_sets: 'Customised book sets',
  lab_stem_kits: 'Lab and STEM kits',
};

function QuoteCard({ quote, onAnswer }: { quote: BulkQuoteSummary; onAnswer: (accept: boolean) => void }) {
  const { quoted_amount, quote_valid_until: validUntil, items } = quote;
  const expired = quote.status === 'quoted' && !!validUntil && validUntil < isoDate(new Date());
  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="flex flex-wrap items-center gap-2 text-base">
            {quote.quote_number}
            <StatusBadge of={expired ? { label: 'Expired', tone: 'gray' } : QUOTE_STATUS[quote.status]} />
          </h2>
          <p className="mt-0.5 text-[13px] text-ink-500">
            {KINDS[quote.kind]} · {quote.institution_name} · {date(quote.created_at)}
          </p>
        </div>
        {quoted_amount !== null && (
          <p className="sm:text-right">
            <span className="block text-xl leading-tight font-bold text-ink-950">{inr(quoted_amount)}</span>
            {validUntil && <span className="text-xs text-ink-500">Valid till {date(validUntil)}</span>}
          </p>
        )}
      </div>
      <p className="mt-3 break-words whitespace-pre-line">{quote.requirement}</p>
      {items.length > 0 && (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-[13px]">
            <caption className="sr-only">Items of quote {quote.quote_number}</caption>
            <thead>
              <tr className="border-b border-line text-left text-ink-500">
                <th className="py-2 pr-3 font-semibold">Item</th>
                <th className="px-3 py-2 text-right font-semibold">Quantity</th>
                <th className="py-2 pl-3 text-right font-semibold">Quoted price</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line text-ink-900">
              {items.map((item, i) => (
                <tr key={i}>
                  <td className="py-2 pr-3">{item.description}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{number(item.qty)}</td>
                  <td className="py-2 pl-3 text-right tabular-nums">{item.quoted_price === null ? '–' : inr(item.quoted_price)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {quote.quote_message && <p className="mt-4 rounded-xl bg-brand-50 px-4 py-3 whitespace-pre-line text-ink-900">{quote.quote_message}</p>}
      {quote.status === 'quoted' &&
        (expired ? (
          <p className="mt-4 text-[13px]">This quote has expired. Send us a new request and we will update the prices.</p>
        ) : (
          <div className="mt-4 flex flex-wrap gap-3">
            <Button onClick={() => onAnswer(true)}>Accept quote</Button>
            <Button variant="outline" onClick={() => onAnswer(false)}>
              Decline
            </Button>
          </div>
        ))}
      {quote.status === 'accepted' && <p className="mt-4 text-[13px] font-medium text-mint-ink">Thank you. Our institutional team will contact you to arrange payment and delivery.</p>}
    </Card>
  );
}

export function QuotesView() {
  const toast = useToast();
  const [page, setPage] = useState(1);
  const { data, meta, error, reload, setData } = useApi<BulkQuoteSummary[], PageMeta>('/account/quotes', { page });
  const [answer, setAnswer] = useState<{ quote: BulkQuoteSummary; accept: boolean } | null>(null);
  const [open, setOpen] = useState(false);
  const send = useSubmit(async () => {
    if (!answer) return;
    try {
      const next = await api.post<BulkQuoteSummary>(`/account/quotes/${answer.quote.quote_number}/respond`, {
        accept: answer.accept,
        // Refused when staff changed the amount after this page was loaded.
        expected_amount: answer.quote.quoted_amount ?? undefined,
      });
      setData((data ?? []).map((q) => (q.quote_number === next.quote_number ? next : q)));
      toast.success(answer.accept ? 'Quote accepted' : 'Quote declined');
    } catch (cause) {
      toast.error(errorMessage(cause));
      reload();
    }
    setOpen(false);
  });
  const newRequest = (
    <Feature name="bulk_orders">
      <Button href={routes.bulkOrder()}>Request a quote</Button>
    </Feature>
  );
  return (
    <>
      <AccountHeading title="Bulk quotes" text="For schools, colleges and institutions." action={data?.length ? newRequest : undefined} />
      {error && !data ? (
        <LoadError error={error} onRetry={reload} />
      ) : !data ? (
        <Skeleton className="h-52 rounded-card" />
      ) : !data.length ? (
        <Card>
          <EmptyState icon={<FileText />} title="No quotes yet" text="Ask for special prices on books, stationery and kits in large quantities." action={newRequest} />
        </Card>
      ) : (
        <div className="space-y-4">
          {data.map((quote) => (
            <QuoteCard
              key={quote.quote_number}
              quote={quote}
              onAnswer={(accept) => {
                setAnswer({ quote, accept });
                setOpen(true);
              }}
            />
          ))}
        </div>
      )}
      {meta && <Pagination page={page} totalPages={meta.total_pages} onPage={setPage} className="mt-6" />}
      <ConfirmDialog
        open={open}
        onClose={() => setOpen(false)}
        onConfirm={() => void send.run()}
        title={answer?.accept ? 'Accept this quote?' : 'Decline this quote?'}
        confirmLabel={answer?.accept ? 'Accept quote' : 'Decline quote'}
        danger={!answer?.accept}
        pending={send.pending}
      >
        <p>
          {answer?.accept
            ? `You accept ${answer.quote.quote_number}${answer.quote.quoted_amount === null ? '' : ` for ${inr(answer.quote.quoted_amount)}`}. Our team contacts you about payment and delivery.`
            : 'The offer will be closed. You can send a new request at any time.'}
        </p>
      </ConfirmDialog>
    </>
  );
}
