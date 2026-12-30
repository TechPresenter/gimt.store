'use client';

import { Earth, MapPinned } from 'lucide-react';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { ViewSwitch } from '@/components/admin/kit/view-switch';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import type { AnalyticsState, ReportMetric } from '@/types/analytics';
import { LocationCredit } from '../shared/location-credit';
import { TrafficTable } from '../shared/traffic-table';
import { usePart } from '../shared/use-part';
import type { Traffic } from '../shared/use-traffic';

const PLACES = [
  { value: 'country', label: 'Countries' },
  { value: 'region', label: 'States' },
  { value: 'city', label: 'Cities' },
] as const;
const COLUMNS: ReportMetric[] = ['sessions', 'visitors', 'bounce_rate', 'orders', 'revenue', 'conversion_rate'];
const SETUP = '/admin/analytics/settings#places';

export function PlacesCard({ traffic, state }: { traffic: Traffic; state?: AnalyticsState }) {
  const [by, setBy] = usePart(['country', 'region', 'city']);
  const isRough = state?.has_location_file === false;
  return (
    <ChartCard title="Where people are" description={isRough ? 'Country, from the time zone of the browser' : 'From the internet address, which is not stored'} icon={<Earth />} action={<ViewSwitch label="Kind of place" value={by} options={PLACES} onChange={setBy} />} flush>
      {isRough && by === 'country' && (
        <Alert className="mx-4.5 mb-4" action={<Button size="sm" variant="outline" href={SETUP}>Set it up</Button>}>
          States and cities need a file on your server. It is free and installed in a few minutes.
        </Alert>
      )}
      {isRough && by !== 'country' && !traffic.filters.region && !traffic.filters.city ? (
        <EmptyState
          compact
          icon={<MapPinned />}
          title={by === 'city' ? 'Cities are not known yet' : 'States are not known yet'}
          text="A free file on your server tells the state and city of an internet address. From then on they appear here for every new visit."
          action={<Button href={SETUP}>Set it up</Button>}
        />
      ) : (
        <TrafficTable key={by} traffic={traffic} by={by} metrics={COLUMNS} perPage={10} />
      )}
      {!isRough && (
        <p className="border-t border-line px-4.5 py-3 text-[13px] text-ink-600 empty:hidden">
          {by !== 'country' && 'States and cities are a good guess, not an exact address. Mobile networks often report the next large city. '}
          <LocationCredit credit={state?.credit} />
        </p>
      )}
    </ChartCard>
  );
}
