import { readStored, writeStored } from '../storage';
import { newId } from './id';

const KEY = 'gimt_visit';
const PAUSE = 30 * 60_000;
/** 13 months */
const KEPT = 395 * 86_400_000;
const INDIA = 19_800_000;

export interface Visit {
  id: string;
  /** Last sign of life. */
  last: number;
  /** In India: "2026-12-28" */
  day: string;
  campaign: string;
  visitor: string;
  /** Only for somebody who agreed to be recognised: since when, and the visit in which that was. */
  kept?: { since: number; first: string };
}

/** The visit that is going on at this moment: the old one, or a new one after a pause, on a new day and with a new campaign. */
export function visitAt(old: Visit | null, now: number, campaign: string, mayKeep: boolean): Visit {
  const day = new Date(now + INDIA).toISOString().slice(0, 10);
  const isSame = old !== null && old.day === day && Math.abs(now - old.last) < PAUSE && (!campaign || campaign === old.campaign);
  const id = isSame ? old.id : newId();
  const kept = mayKeep && old?.kept && now - old.kept.since < KEPT ? old.kept : undefined;
  const isKnown = kept || (old?.day === day && !old.kept);
  return {
    id,
    last: now,
    day,
    campaign: isSame ? old.campaign : campaign,
    visitor: isKnown && old ? old.visitor : newId(),
    ...(mayKeep && { kept: kept ?? { since: now, first: id } }),
  };
}

export const isReturning = ({ id, kept }: Visit) => kept !== undefined && kept.first !== id;

/** Shared by all tabs; null when there is none, or when the browser stores nothing. */
export const storedVisit = () => readStored<Visit | null>(KEY, null);
export const storeVisit = (visit: Visit) => writeStored(KEY, visit);
