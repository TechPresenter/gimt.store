import { Bike, Rocket, Route, type LucideIcon } from 'lucide-react';
import type { AdminSettings, CourierPartner, CourierPartnerName } from '@/types/admin';
import { NOT_CONNECTED, REFUSED, SWITCHED_OFF, type ServiceState } from '../service-card';

interface Company {
  label: string;
  icon: LucideIcon;
  /** Start and end of the colour of its sign. */
  colors: readonly [from: string, to: string];
  about: string;
}
export const COMPANIES: Record<CourierPartnerName, Company> = {
  shiprocket: { label: 'Shiprocket', icon: Rocket, colors: ['#6d28d9', '#a78bfa'], about: 'Many couriers through one account.' },
  shipway: { label: 'Shipway', icon: Route, colors: ['#0369a1', '#38bdf8'], about: 'Many couriers through one account.' },
  shadowfax: { label: 'Shadowfax', icon: Bike, colors: ['#0f766e', '#2dd4bf'], about: 'Collects and delivers with its own people.' },
};

type Facts = AdminSettings['integrations']['couriers'][CourierPartnerName];

/** The page of a partner knows more than the settings; this is the part both have. */
export const factsOf = ({ name, connection: { is_saved, is_active, check }, settings, is_ready, missing }: CourierPartner): Facts => ({
  is_ready,
  is_saved,
  is_active,
  is_refused: is_active && check?.ok === false,
  is_test: name === 'shadowfax' && settings.mode === 'test',
  missing,
});

/** State of a partner and what it means for the shop. */
export function courierState(name: CourierPartnerName, { is_ready, is_saved, is_active, is_refused, is_test, missing }: Facts): [state: ServiceState, text: string] {
  if (!is_saved) return [NOT_CONNECTED, COMPANIES[name].about];
  if (!is_active) return [SWITCHED_OFF, 'No new parcels are booked.'];
  if (is_refused) return [REFUSED, 'Parcels may not be booked.'];
  if (!is_ready) return [{ tone: 'amber', label: 'To do' }, missing ?? 'Something is still missing.'];
  return is_test ? [{ tone: 'amber', label: 'Test mode' }, 'Nobody collects these parcels.'] : [{ tone: 'mint', label: 'Connected' }, 'Parcels are booked on the order page.'];
}
