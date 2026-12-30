import type { AnnouncementBar } from '@/types/design';
import { readStored, writeStored } from './storage';

/** Announcement bars that a visitor has closed. They come back after some days, or at once with a new text or a new date. */
const KEY = 'gimt_bars';
/** From the time when there was one bar: only its text and date. */
const OLD_KEY = 'gimt_notice';
const DAY_MS = 86_400_000;

type Bar = Pick<AnnouncementBar, 'id' | 'texts' | 'rules' | 'every_days'>;
type Memory = Record<string, [message: string, time: number]>;
const messageOf = ({ texts, rules }: Bar) => `${texts[0]?.text ?? ''}|${rules.ends_at ?? ''}`;

export function rememberClosedBar(bar: Bar) {
  const entry: Memory[string] = [messageOf(bar), Date.now()];
  writeStored(KEY, { ...readStored<Memory>(KEY, {}), [bar.id]: entry });
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ ...(JSON.parse(sessionStorage.getItem(KEY) ?? '{}') as Memory), [bar.id]: entry }));
  } catch {
    // Storage blocked: the bar is back on the next page.
  }
}

/**
 * Runs before the page is drawn, so that a closed bar never shows up for a moment: notes the ids in <html data-closed="…">.
 * `styles` hides them.
 */
export function closedBarsScript(bars: Bar[]): string {
  const list = JSON.stringify(bars.map((bar) => [bar.id, messageOf(bar), bar.every_days * DAY_MS])).replaceAll('<', '\\u003c');
  return `try{const p=(s,k)=>JSON.parse(s.getItem(k)||'{}'),l=p(localStorage,'${KEY}'),v=p(sessionStorage,'${KEY}'),o=localStorage.getItem('${OLD_KEY}');document.documentElement.dataset.closed=${list}.filter(([i,m,d])=>o===m||v[i]?.[0]===m||l[i]?.[0]===m&&Date.now()-l[i][1]<d).map(([i])=>i).join(' ')}catch{}`;
}
export const closedBarsStyle = (bars: Bar[]) => bars.map(({ id }) => `[data-closed~="${id}"] [data-bar-id="${id}"]`).join() + '{display:none}';
