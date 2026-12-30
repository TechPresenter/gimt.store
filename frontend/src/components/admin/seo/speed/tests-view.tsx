'use client';

import { FileText, Gauge, GraduationCap, House, KeyRound, LayoutGrid, Monitor, Newspaper, Package, Smartphone, Store, type LucideIcon } from 'lucide-react';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { usePanel } from '@/components/admin/kit/slide-over';
import { Sparkline } from '@/components/admin/kit/sparkline';
import { Loaded } from '@/components/admin/kit/states';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { timeAgo } from '@/lib/admin/dates';
import { useAdminData } from '@/lib/admin/use-admin-data';
import type { SeoSpeed, SeoSpeedResults, SeoStrategy } from '@/types/seo';
import { ScoreRing, ShopLink, useCanEditSeo } from '../shared';
import { SpeedFrame } from './frame';
import { KeyPanel } from './key-panel';
import { CORE, LIGHTHOUSE, METRICS } from './metrics';
import { ResultPanel, type Chosen } from './result-panel';
import { LOOK_AGAIN, orderKey, useSpeedTests } from './use-speed-tests';
import { RatedValue } from './vital-parts';

const DEVICES = [
  { strategy: 'mobile', label: 'Phone', Icon: Smartphone },
  { strategy: 'desktop', label: 'Computer', Icon: Monitor },
] as const;

const KIND_ICONS: Record<string, LucideIcon> = { '': House, product: Package, category: LayoutGrid, shop: Store, exam: GraduationCap, blog: Newspaper };

/** A queued test that nobody has taken yet can be started here. */
const isRunning = ({ latest }: SeoSpeedResults) => latest?.status === 'running';

function PageIcon({ path }: { path: string }) {
  const Icon = KIND_ICONS[path.split('/')[1] ?? ''] ?? FileText;
  return <Icon />;
}

/** One page of each kind, measured by Google PageSpeed Insights. */
export function TestsView() {
  const speed = useAdminData<SeoSpeed>('/seo/speed');
  const { waiting, start } = useSpeedTests(speed.reloadQuietly);
  const canEdit = useCanEditSeo();
  const panel = usePanel<Chosen>();
  const [isKeyOpen, setKeyOpen] = useState(false);
  const canTest = canEdit && !!speed.data?.is_public;
  const isBusy = waiting.length > 0;

  // A test that somebody started before goes on: its result appears here too.
  const { data, error, reloadQuietly } = speed;
  useEffect(() => {
    if (!data?.pages.some(({ mobile, desktop }) => isRunning(mobile) || isRunning(desktop))) return;
    const timer = setTimeout(reloadQuietly, LOOK_AGAIN);
    return () => clearTimeout(timer);
  }, [data, error, reloadQuietly]);

  return (
    <SpeedFrame
      view="tests"
      actions={
        <>
          <Button variant="outline" icon={<KeyRound size={16} />} onClick={() => setKeyOpen(true)}>
            Google key
          </Button>
          {canEdit && (
            <Button icon={<Gauge size={17} />} disabled={!canTest || isBusy} loading={isBusy} onClick={() => void start((speed.data?.pages ?? []).map(({ path }) => ({ path, strategy: 'mobile' })))}>
              Test all on a phone
            </Button>
          )}
        </>
      }
    >
      <Loaded of={speed}>
        {(data) => (
          <div className="grid gap-4">
            {!data.is_public ? (
              <Alert title="Tests start when the shop is online">Google opens the pages over the internet, and this shop still runs on an address that only this computer can reach. As soon as it has its own domain, one test a day also runs by itself.</Alert>
            ) : (
              !data.has_key && <Alert>Without a key Google allows only a few tests and sometimes none. A free key takes two minutes: press “Google key”.</Alert>
            )}
            {isBusy && <Alert title={`${waiting.length} ${waiting.length === 1 ? 'test is' : 'tests are'} running`}>Each takes up to two minutes. You can leave this page; the test that is running is finished anyway.</Alert>}
            <ul className="grid gap-4 xl:grid-cols-2">
              {data.pages.map((page) => (
                <li key={page.path}>
                  <ChartCard title={page.name} icon={<PageIcon path={page.path} />} description={<ShopLink path={page.path} />} flush className="h-full">
                    <div className="grid flex-1 divide-line border-t border-line max-sm:divide-y sm:grid-cols-2 sm:divide-x">
                      {DEVICES.map(({ strategy, label, Icon }) => (
                        <Device
                          key={strategy}
                          label={label}
                          icon={<Icon size={16} aria-hidden className="shrink-0" />}
                          results={page[strategy]}
                          isWaiting={waiting.includes(orderKey({ path: page.path, strategy }))}
                          onOpen={() => panel.show({ name: page.name, label, results: page[strategy] })}
                          onTest={canTest && !isBusy ? () => void start([{ path: page.path, strategy }]) : undefined}
                        />
                      ))}
                    </div>
                  </ChartCard>
                </li>
              ))}
            </ul>
            {canTest && <OtherPage disabled={isBusy} onTest={(path, strategy) => void start([{ path, strategy }])} />}
          </div>
        )}
      </Loaded>
      <ResultPanel chosen={panel.item} open={panel.open} onClose={panel.close} />
      {isKeyOpen && <KeyPanel onClose={() => setKeyOpen(false)} onSaved={speed.reload} />}
    </SpeedFrame>
  );
}

interface DeviceProps {
  label: string;
  icon: ReactNode;
  results: SeoSpeedResults;
  isWaiting: boolean;
  onOpen: () => void;
  onTest?: () => void;
}

function Device({ label, icon, results, isWaiting, onOpen, onTest }: DeviceProps) {
  const { latest, result, history } = results;
  const isTesting = isWaiting || isRunning(results);
  return (
    <section aria-label={label} className="@container flex min-w-0 flex-col gap-3 p-4.5">
      <div className="flex items-center gap-3">
        {result?.score != null ? <ScoreRing score={result.score} size={56} limits={LIGHTHOUSE} /> : <span className="flex size-14 shrink-0 items-center justify-center rounded-full border-[5px] border-track text-ink-500">–</span>}
        <div className="min-w-0 flex-1">
          <h3 className="flex items-center gap-1.5 text-sm">
            {icon} {label}
          </h3>
          <p role="status" className="text-xs text-ink-500">
            {isTesting ? (
              'Test is running …'
            ) : result?.finished_at ? (
              <>
                <span className="sr-only">Tested </span>
                {timeAgo(result.finished_at)}
              </>
            ) : (
              'Not tested yet'
            )}
          </p>
        </div>
        {history.length > 1 && <Sparkline values={history.map(({ score }) => score)} color="var(--chart-1)" className="h-8 w-16 shrink-0 @max-[14.5rem]:hidden" />}
      </div>
      {result?.metrics && (
        <dl className="grid gap-1.5 text-[13px]">
          {CORE.map((metric) => {
            const real = result.metrics?.field[metric];
            // Reactions to a tap can only be measured with real visitors.
            const value = real?.value ?? result.metrics?.lab[metric];
            return (
              <div key={metric} className="flex items-center justify-between gap-3">
                <dt title={METRICS[metric].text}>{METRICS[metric].label}</dt>
                <dd>{value === undefined ? <span className="text-ink-500">no visitors yet</span> : <RatedValue name={metric} value={value} />}</dd>
              </div>
            );
          })}
        </dl>
      )}
      {latest?.status === 'failed' && !isTesting && <p className="text-[13px] font-medium text-rose">Last test: {latest.message}</p>}
      {(result || onTest) && (
        <div className="mt-auto flex gap-2">
          {result && (
            <Button size="sm" variant="outline" className="flex-1" onClick={onOpen}>
              Details
            </Button>
          )}
          {onTest && (
            <Button size="sm" variant={result ? 'ghost' : 'outline'} className="flex-1" disabled={isTesting} onClick={onTest}>
              {result ? 'Test again' : 'Test now'}
            </Button>
          )}
        </div>
      )}
    </section>
  );
}

function OtherPage({ disabled, onTest }: { disabled: boolean; onTest: (path: string, strategy: SeoStrategy) => void }) {
  const [path, setPath] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (path.trim()) onTest(path.trim(), 'mobile');
  };
  return (
    <Card>
      <form onSubmit={submit} className="flex flex-wrap items-end gap-2.5">
        <Field label="Test another page" className="min-w-56 flex-1">
          <Input value={path} maxLength={400} placeholder="/product/…" onChange={(e) => setPath(e.target.value)} />
        </Field>
        <Button type="submit" variant="outline" disabled={disabled || !path.trim()}>
          Test on a phone
        </Button>
      </form>
    </Card>
  );
}
