'use client';

import { CircleAlert, CircleCheck, ExternalLink, Info } from 'lucide-react';
import Link from 'next/link';
import { notFound, useParams } from 'next/navigation';
import type { ReactNode } from 'react';
import { Hint } from '@/components/admin/kit/hint';
import { TonePill } from '@/components/admin/kit/status-pill';
import { Alert } from '@/components/ui/alert';
import { pagePill } from '@/components/ui/tabs';
import { useAdmin } from '@/lib/admin/session';
import { refreshShop } from '@/lib/admin/refresh-shop';
import { cn } from '@/lib/cn';
import type { SeoFinding, Severity } from '@/types/seo';
import { STATE_COLORS } from './overview/share-bar';

export const useCanEditSeo = () => useAdmin().can('seo', 'edit');

/** Waits for a change to be saved and shows it in the shop right away. */
export async function shown<T>(change: Promise<T>): Promise<T> {
  const result = await change;
  void refreshShop();
  return result;
}

/** People paste whole links of the shop where only the part after its name belongs. */
export function toPath(text: string): string {
  const path = text.trim();
  return path.startsWith(`${location.origin}/`) || path === location.origin ? path.slice(location.origin.length) || '/' : path;
}

/** "/class/%E0%A4%95" is easier to read as "/class/क". */
export function readable(path: string): string {
  try {
    return decodeURI(path);
  } catch {
    return path;
  }
}

/** Address of a page that opens the shop in a new tab. */
export const ShopLink = ({ path, className }: { path: string; className?: string }) => (
  <a href={path} target="_blank" rel="noreferrer" className={cn('inline-flex max-w-full items-start gap-1.5 text-left font-medium break-all text-brand-700 hover:underline', className)}>
    {readable(path)}
    <ExternalLink size={14} className="mt-0.5 shrink-0" aria-hidden />
    <span className="sr-only">(opens in a new tab)</span>
  </a>
);

interface SeoView {
  value: string;
  label: string;
  /** Behind the small “i” that follows the parts while this one is open. */
  help?: string;
}

/** The parts of one SEO page have addresses of their own ("/admin/seo/files/robots"), so filters start fresh and unsaved changes are asked about. */
export function useView(views: readonly SeoView[]): string {
  const { view } = useParams<{ view?: string[] }>();
  const active = view ? views.find(({ value }) => value === view[0]) : views[0];
  if (!active) notFound();
  return active.value;
}

/** `query` goes along to the other parts, e.g. the site check that was chosen. */
export const ViewNav = ({ label, base, views, active, query = '' }: { label: string; base: string; views: readonly SeoView[]; active: string; query?: string }) => {
  const open = views.find(({ value }) => value === active);
  return (
    <nav aria-label={label} className="mb-5 flex flex-wrap items-center gap-2">
      {views.map(({ value, label: text }, i) => (
        <Link
          key={value}
          href={`${base}${i ? `/${value}` : ''}${query}`}
          aria-current={value === active ? 'page' : undefined}
          className={pagePill(value === active)}
        >
          {text}
        </Link>
      ))}
      {open?.help && <Hint label={open.label} text={open.help} className="-mx-1" />}
    </nav>
  );
};

export const SEVERITY = {
  high: { label: 'Important', tone: 'rose' },
  medium: { label: 'Medium', tone: 'amber' },
  low: { label: 'Small', tone: 'gray' },
} as const satisfies Record<Severity, { label: string; tone: 'rose' | 'amber' | 'gray' }>;

export const SeverityPill = ({ severity }: { severity: Severity }) => <TonePill tone={SEVERITY[severity].tone}>{SEVERITY[severity].label}</TonePill>;

/** From these scores on a result is good, or fair. */
export interface Limits {
  good: number;
  fair: number;
}
const AUDIT: Limits = { good: 90, fair: 70 };

const scoreColor = (score: number, { good, fair }: Limits) => (score >= good ? STATE_COLORS.good : score >= fair ? STATE_COLORS.fair : STATE_COLORS.poor);
const scoreWord = (score: number, { good, fair }: Limits) => (score >= good ? 'Good' : score >= fair ? 'Could be better' : 'Needs work');

interface ScoreRingProps {
  score: number;
  /** Diameter in px. */
  size?: number;
  limits?: Limits;
  className?: string;
}

/** Score out of 100 in a ring; the colour is also said in words. */
export function ScoreRing({ score, size = 96, limits = AUDIT, className }: ScoreRingProps) {
  const stroke = size > 60 ? 9 : 5;
  const radius = (size - stroke) / 2;
  const length = 2 * Math.PI * radius;
  return (
    <span className={cn('relative inline-flex shrink-0 items-center justify-center', className)} style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="var(--color-track)" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke={scoreColor(score, limits)} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={`${(score / 100) * length} ${length}`} />
      </svg>
      <span className="absolute font-extrabold text-ink-950" style={{ fontSize: size * 0.32 }}>
        {score}
        <span className="sr-only"> of 100, {scoreWord(score, limits)}</span>
      </span>
    </span>
  );
}

export function ScorePill({ score, limits = AUDIT }: { score: number; limits?: Limits }) {
  return <TonePill tone={score >= limits.good ? 'mint' : score >= limits.fair ? 'amber' : 'rose'}>{score}</TonePill>;
}

/** Said on every page whose tools need a shop that search engines can reach. */
export const LocalNote = ({ url, className, children }: { url: string; className?: string; children: ReactNode }) => (
  <Alert title="The shop is not online yet" className={className}>
    It runs on {url}, where no search engine can visit it. {children}
  </Alert>
);

const FINDINGS = {
  missing: { Icon: CircleAlert, color: 'text-rose', label: 'Missing' },
  advice: { Icon: Info, color: 'text-amber-ink', label: 'Advice' },
} as const;

/** What a check of structured data found, worst first. */
export const Findings = ({ findings, good }: { findings: SeoFinding[]; good: string }) =>
  findings.length ? (
    <ul className="grid gap-1.5 text-[13px]">
      {[...findings]
        .sort((a, b) => b.level.localeCompare(a.level))
        .map(({ type, level, text }) => {
          const { Icon, color, label } = FINDINGS[level];
          return (
            <li key={type + text} className="flex gap-2">
              <Icon size={16} aria-label={label} className={cn('mt-px shrink-0', color)} />
              <span>
                <b className="font-semibold text-ink-900">{type}:</b> {text}
              </span>
            </li>
          );
        })}
    </ul>
  ) : (
    <p className="flex gap-2 text-[13px]">
      <CircleCheck size={16} aria-hidden className="mt-px shrink-0 text-mint" /> {good}
    </p>
  );
