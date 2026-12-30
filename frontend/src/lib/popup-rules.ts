import type { Popup } from '@/types/design';
import { suits, type Visitor } from './show-rules';
import { readStored, writeStored } from './storage';

/** When a popup may open by itself. What a visitor did with it stays in this browser. */
const KEY = 'gimt_popups';
const SESSION_KEY = 'gimt_popups_seen';
const DAY_MS = 86_400_000;

interface Memory {
  /** Time of the last closing. */
  closed?: number;
  /** Signed up: never again. */
  done?: true;
}
const memory = () => readStored<Record<string, Memory>>(KEY, {});
const remember = (id: string, change: Memory) => writeStored(KEY, { ...memory(), [id]: { ...memory()[id], ...change } });
export const rememberClosed = (id: string) => remember(id, { closed: Date.now() });
export const rememberDone = (id: string) => remember(id, { done: true });

const session = () => {
  try {
    return (sessionStorage.getItem(SESSION_KEY) ?? '').split(' ');
  } catch {
    return [];
  }
};
/** No popup opens twice by itself during one visit. */
export function rememberSeen(id: string) {
  try {
    sessionStorage.setItem(SESSION_KEY, [...session(), id].join(' '));
  } catch {
    // Storage blocked: it may come again on another page.
  }
}

export function mayOpen(popup: Popup, visitor: Visitor, now = Date.now()): boolean {
  if (!suits(popup, visitor)) return false;
  const { closed, done } = memory()[popup.id] ?? {};
  return !done && !session().includes(popup.id) && (!closed || now - closed >= popup.every_days * DAY_MS);
}
