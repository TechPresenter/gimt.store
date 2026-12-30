import { Gauge, Radar } from 'lucide-react';
import Link from 'next/link';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { Hint } from '@/components/admin/kit/hint';
import { TonePill } from '@/components/admin/kit/status-pill';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import type { SeoOverview } from '@/types/seo';
import { ScoreRing } from '../shared';
import { STATE_COLORS } from './share-bar';

type Scores = SeoOverview['scores'];

const PARTS: { key: Exclude<keyof Scores, 'all'>; label: string; href: string; help: string }[] = [
  { key: 'technology', label: 'Technology', href: '/admin/seo/audit', help: 'Can search engines read the pages without trouble? From the last site audit: errors, dead links, slow answers and the like.' },
  { key: 'content', label: 'Content', href: '/admin/seo/meta', help: 'Do the pages say enough? One half are the titles and texts of the last site audit, the other the share of products with a description, a picture, an ISBN and a title that fits.' },
  { key: 'speed', label: 'Speed', href: '/admin/seo/speed', help: 'How fast the main pages open on a phone. The average of the speed tests of the last 60 days.' },
  { key: 'visibility', label: 'Visibility', href: '/admin/seo/rankings', help: 'How much Google shows of the shop. One half is the share of pages in its index, the other the places of the search words you follow.' },
];

const LOOKS = {
  good: { word: 'Good', tone: 'mint', color: STATE_COLORS.good },
  fair: { word: 'Could be better', tone: 'amber', color: STATE_COLORS.fair },
  poor: { word: 'Needs work', tone: 'rose', color: STATE_COLORS.poor },
} as const;

/** The mark in a word, with the same limits as <ScoreRing>. */
const lookOf = (score: number) => LOOKS[score >= 90 ? 'good' : score >= 70 ? 'fair' : 'poor'];

export function ScoreCard({ scores, className }: { scores: Scores; className?: string }) {
  return (
    <ChartCard title="How the shop stands" icon={<Gauge />} help="Marks from 0 to 100, from what the shop knows about itself. The large one is the average of the others." className={className}>
      {scores.all === null ? (
        <EmptyState compact icon={<Gauge />} title="No marks yet" text="The first ones appear after a site audit, which reads the pages like a search engine does." action={<Button icon={<Radar size={16} />} href="/admin/seo/audit">Go to the site audit</Button>} className="my-auto" />
      ) : (
        <div className="flex flex-1 items-center gap-x-7 gap-y-5 max-sm:flex-col">
          <div className="flex flex-col items-center gap-3">
            <ScoreRing score={scores.all} size={150} />
            <TonePill tone={lookOf(scores.all).tone}>{lookOf(scores.all).word}</TonePill>
          </div>
          <ul aria-label="Parts of the mark" className="grid w-full min-w-0 flex-1 gap-5">
            {PARTS.map(({ key, ...part }) => (
              <Part key={key} {...part} score={scores[key]} />
            ))}
          </ul>
        </div>
      )}
    </ChartCard>
  );
}

function Part({ label, href, help, score }: { label: string; href: string; help: string; score: number | null }) {
  const look = score === null ? null : lookOf(score);
  return (
    <li>
      <div className="flex items-baseline justify-between gap-3 text-[13.5px]">
        <span className="flex items-center gap-1">
          <Link href={href} className="font-semibold text-ink-900 hover:text-brand-700 hover:underline">
            {label}
          </Link>
          <Hint label={label} text={help} />
        </span>
        <span className="text-[13px] text-ink-600">
          {look ? (
            <>
              {look.word} <b className="ml-1 font-bold text-ink-950 tabular-nums">{score}</b>
            </>
          ) : (
            'No data yet'
          )}
        </span>
      </div>
      <div aria-hidden className="mt-1.5 h-2 overflow-hidden rounded-full bg-track">
        {look && <div className="h-full rounded-full" style={{ width: `${score}%`, background: look.color }} />}
      </div>
    </li>
  );
}
