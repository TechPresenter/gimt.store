import { CalendarClock, Clock, Flame, ListVideo, MousePointerClick, ScanEye, TriangleAlert } from 'lucide-react';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { ConnectPrompt } from '@/components/admin/kit/connect-prompt';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { dateTime, number } from '@/lib/format';
import type { ClarityLatest, ClarityState } from '@/types/clarity';
import { Outside } from '../../integrations/parts';
import { share, time, TROUBLE, TROUBLES } from './names';

/** Microsoft's own rule, said before anybody switches Clarity on. */
export const AgeNotice = ({ state }: { state: ClarityState }) => (
  <Alert tone="warning" title="Please read this first">
    {state.age_notice.text} <Outside href={state.age_notice.url}>Read it at Microsoft</Outside>
  </Alert>
);

export const Intro = ({ state, onSetup }: { state: ClarityState; onSetup: () => void }) => (
  <>
    <AgeNotice state={state} />
    <ConnectPrompt
      icon={<ScanEye />}
      title="See the shop through the eyes of your visitors"
      text="Clarity is a free service of Microsoft without a limit of visits. The shop loads it only for visitors who agree to cookies, and hides names, addresses and everything people type."
      gains={[
        { icon: <ListVideo />, title: 'Session recordings', text: 'Watch how people move through the shop, as a film.' },
        { icon: <Flame />, title: 'Heatmaps', text: 'Where people click and how far they scroll, on every page.' },
        { icon: <MousePointerClick />, title: 'Rage and dead clicks', text: 'Places that look like a button and are none, day by day in this panel.' },
        { icon: <TriangleAlert />, title: 'What needs attention', text: 'Pages that people leave at once, endless scrolling and errors.' },
      ]}
      steps={[
        <>
          Create a free project at <Outside href="https://clarity.microsoft.com/">clarity.microsoft.com</Outside> with the address of your shop.
        </>,
        <>Copy the project ID into this panel. From then on Clarity sees the visitors who agree.</>,
        <>In Clarity open Settings, Data Export, make a token and enter it here. Then the numbers arrive in this panel every morning.</>,
      ]}
      action={
        <Button onClick={onSetup}>{state.can_change ? 'Connect Clarity' : 'See the connection'}</Button>
      }
    />
  </>
);

/** Connected, but no day has come to an end yet. */
export const Waiting = ({ state, latest }: { state: ClarityState; latest: ClarityLatest | null }) => (
  <>
    {latest && <LatestCard latest={latest} />}
    <Card>
      <EmptyState
        icon={<CalendarClock />}
        title="The first day is on its way"
        text={state.next_fetch_at ? `The shop asks Clarity once a day. The next numbers arrive ${dateTime(state.next_fetch_at)}. With “Fetch now” you can see the last 24 hours at once.` : 'The shop asks Clarity once a day, early in the morning.'}
      />
    </Card>
  </>
);

/** Stands beside the days and is never added to them. */
export const LatestCard = ({ latest: { ends_at, numbers } }: { latest: ClarityLatest }) => (
  <ChartCard title="Last 24 hours" description={`Until ${dateTime(ends_at)}`} icon={<Clock />}>
    <dl className="grid grid-cols-2 gap-x-4 gap-y-3.5 sm:grid-cols-3 lg:grid-cols-5">
      {[
        { label: 'Visits', value: number(numbers.sessions) },
        { label: 'Scroll depth', value: share(numbers.scroll) },
        { label: 'Active time', value: time(numbers.active_seconds) },
        ...TROUBLES.slice(0, 2).map((key) => ({ label: TROUBLE[key].label, value: share(numbers.trouble[key].share) })),
      ].map(({ label, value }) => (
        <div key={label}>
          <dt className="text-[13px] text-ink-600">{label}</dt>
          <dd className="mt-0.5 text-xl leading-tight font-bold tracking-tight text-ink-950 tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  </ChartCard>
);
