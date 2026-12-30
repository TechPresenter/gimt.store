import type { Device, ShowRules } from '@/types/design';
import { fits } from './design/devices';
import { isLive } from './design/paint';

/** When a popup, a floating button or a bar is shown: page, person, device and time. */

/** Pages where nothing may stand in the way of paying or signing in: no buttons, popups or bars at the bottom edge. */
export const QUIET_PAGES = /^\/(cart|checkout|account|login|register|forgot-password|reset-password|verify-email)(\/|$)/;

export interface Visitor {
  path: string;
  device: Device;
  isMember: boolean;
  isReturning: boolean;
}

const VISITS_KEY = 'gimt_visits';
const INDIA_MS = 19_800_000;

/** Whether this browser was here before the present visit. */
export function isReturning(): boolean {
  try {
    const known = sessionStorage.getItem(VISITS_KEY);
    if (known !== null) return known === 'returning';
    const returning = localStorage.getItem(VISITS_KEY) !== null;
    localStorage.setItem(VISITS_KEY, '1');
    sessionStorage.setItem(VISITS_KEY, returning ? 'returning' : 'new');
    return returning;
  } catch {
    return false;
  }
}

/** "/" is the homepage alone; everything else is the beginning of an address, ending at a whole word unless it ends with "/". */
const matchesPath = (rule: string, path: string) => (rule === '/' ? path === '/' : path === rule || path.startsWith(rule.endsWith('/') ? rule : `${rule}/`));
const isHiddenOn = ({ hide_on }: Pick<ShowRules, 'hide_on'>, path: string) => hide_on.some((rule) => matchesPath(rule, path));
export const isOnPath = (rules: Pick<ShowRules, 'show_on' | 'hide_on'>, path: string) =>
  (rules.show_on.length === 0 || rules.show_on.some((rule) => matchesPath(rule, path))) && !isHiddenOn(rules, path);

export function suits(rules: Pick<ShowRules, 'show_on' | 'hide_on' | 'audience' | 'devices'>, visitor: Visitor): boolean {
  if (!isOnPath(rules, visitor.path) || !fits(rules.devices, visitor.device)) return false;
  return { all: true, new: !visitor.isReturning, returning: visitor.isReturning, guest: !visitor.isMember, customer: visitor.isMember }[rules.audience];
}

/** Inside its dates, on its weekdays and between its times in India. An end before the start runs over midnight. */
export function isTimeFor({ hours, starts_at, ends_at }: Pick<ShowRules, 'hours' | 'starts_at' | 'ends_at'>, now: number): boolean {
  if (!isLive({ starts_at, ends_at }, now)) return false;
  if (!hours) return true;
  const india = new Date(now + INDIA_MS);
  const day = india.getUTCDay() || 7;
  const time = india.toISOString().slice(11, 16);
  const isDay = (wanted: number) => hours.days.length === 0 || hours.days.includes(wanted);
  if (hours.from < hours.to) return isDay(day) && time >= hours.from && time < hours.to;
  return (isDay(day) && time >= hours.from) || (isDay(day === 1 ? 7 : day - 1) && time < hours.to);
}
