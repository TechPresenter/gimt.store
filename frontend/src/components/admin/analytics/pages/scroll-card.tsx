import { ArrowDownToLine, MoveVertical } from 'lucide-react';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { EmptyState } from '@/components/ui/empty-state';
import { percent } from '@/lib/format';

/** How far down people get: the page from top to bottom in ten parts, each as wide as the share of visitors who saw it. */
export function ScrollCard({ reached, average }: { reached: number[]; average: number | null }) {
  // Rounded like the numbers beside the bars, or the sentence would contradict them.
  const half = reached.findLastIndex((share) => Math.round(share) >= 50);
  return (
    <ChartCard
      title="How far people scroll"
      icon={<MoveVertical />}
      help="The page from top to bottom, and how many of its readers saw each part"
      footer={average === null ? undefined : `On average people see ${percent(average)} of the page.`}
    >
      {reached.some(Boolean) ? (
        <>
          <p className="mb-3 text-[13.5px] text-ink-900">{sentence(half, reached.length)}</p>
          <ol className="grid flex-1 auto-rows-fr gap-0.75">
            {reached.map((share, i) => (
              <li key={i} className="grid min-h-6 grid-cols-[3.25rem_minmax(0,1fr)_3rem] items-center gap-2 text-[12.5px] text-ink-600 tabular-nums">
                <span>
                  <span className="sr-only">Down to </span>
                  {(i + 1) * 10}%
                </span>
                <span aria-hidden className="h-full rounded-[4px] bg-soft">
                  <span className="mx-auto block h-full rounded-[4px]" style={{ width: `${share}%`, background: `color-mix(in srgb, var(--chart-1) ${Math.round(18 + share * 0.67)}%, var(--color-surface))` }} />
                </span>
                <span className="text-right font-semibold text-ink-950">{percent(share)}</span>
              </li>
            ))}
          </ol>
        </>
      ) : (
        <EmptyState compact icon={<ArrowDownToLine />} title="Not measured yet" text="As soon as somebody scrolls on this page, it is shown here how far they get." className="my-auto" />
      )}
    </ChartCard>
  );
}

function sentence(half: number, parts: number): string {
  if (half < 0) return 'Fewer than half of the readers scroll at all: the most important things belong at the very top.';
  if (half === parts - 1) return 'More than half of the readers reach the end of the page.';
  return `Half of the readers get down to ${(half + 1) * 10}% of the page. What lies below is seen by fewer.`;
}
