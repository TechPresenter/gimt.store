import type { VisitBatch, VisitClick, VisitEvent } from '@/types/analytics';
import { entryOf } from './arrival';
import { watchClicks } from './clicks';
import { newId } from './id';
import type { Goal } from './index';
import { pageKind } from './page-kind';
import { isSkipped, refusesTracking } from './skip';
import { nextMark, Stopwatch } from './stopwatch';
import { isReturning, storedVisit, storeVisit, visitAt, type Visit } from './visit';
import { watchVitals } from './vitals';
import { searchWords } from './words';

/** A new page needs a moment until its title is there, and a goal waits for others that come with it. */
const SETTLE = 1000;
/** How often the pause between two visits and the visits of other tabs are looked at. */
const CHECK = 15_000;
/** A film counts as use without a touch, but not for ever: nobody sees from here when it is over. */
const FILM = 10 * 60_000;
/** The server takes no more at once. */
const MOST_EVENTS = 40;

type Head = Pick<VisitBatch, 'visit' | 'visitor' | 'is_returning' | 'arrival'>;
type Timer = ReturnType<typeof setTimeout> | undefined;

export interface Counter {
  goal: (goal: Goal) => void;
  /** The address may have changed: opens the next page when it has. */
  look: () => void;
  stop: () => void;
}

/**
 * Counts what lib/visits/index.ts loaded it for. The rules are those of VisitBatch in types/analytics.ts; numbers of orders
 * are taken out of addresses and titles by the server.
 */
export function startCounter({ skipsStaff, isRecognised }: { skipsStaff: boolean; isRecognised: () => boolean }): Counter {
  const end = new AbortController();
  const speed = watchVitals();
  const loaded = new URL(performance.getEntriesByType('navigation')[0]?.name || location.href);
  /** Until the first page is open. */
  let entry: ReturnType<typeof entryOf> | null = entryOf(loaded, document.referrer);
  let memory: Visit | null = null;

  // The open page. Without a head there is none: the tab was not looked at yet, or is left out.
  let head: Head | null = null;
  let page: VisitBatch['view'] | undefined;
  let watch = new Stopwatch();
  let mark = 0;
  let depth = 0;
  /** Only the first page of a load has measured speed. */
  let hasVitals = false;

  let events: VisitEvent[] = [];
  /** Goals that count once for each opened page. */
  const told = new Set<string>();
  const clicks = new Map<string, VisitClick>();
  let sent = '';
  let [signAt, measuredAt] = [0, 0];
  let [next, soon]: Timer[] = [];

  const visitNow = (campaign = '') => visitAt(storedVisit() ?? memory, Date.now(), campaign, isRecognised() && !refusesTracking());
  function keep(visit: Visit) {
    memory = visit;
    storeVisit(visit);
  }

  function open() {
    leave();
    head = null;
    if (document.hidden || isSkipped(skipsStaff)) return;
    const old = storedVisit() ?? memory;
    const visit = visitNow(Object.values(entry?.tags ?? {}).join());
    keep(visit);
    head = {
      visit: visit.id,
      visitor: visit.visitor,
      is_returning: isReturning(visit),
      ...(visit.id !== old?.id && {
        arrival: { ...(entry ?? { referrer: '', tags: {} }), screen: screen.width, language: navigator.language, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone },
      }),
    };
    const path = location.pathname;
    // A title that has not changed yet still belongs to the page before.
    const title = page && page.path !== path && page.title === document.title ? '' : document.title;
    page = { id: newId(), path, title, kind: pageKind(path), is_missing: false };
    mark = entry ? 0 : SETTLE;
    depth = 0;
    hasVitals = entry !== null && path === loaded.pathname;
    entry = null;
    signAt = Date.now();
    watch = new Stopwatch();
    watch.go(signAt);
    tick();
  }

  /** The last word about a page. */
  function leave() {
    if (!head) return;
    watch.stop(Date.now());
    send(true);
    told.clear();
  }

  function send(isLast = false) {
    clearTimeout(soon);
    soon = undefined;
    if (!head || !page) return;
    const batch: VisitBatch = { ...head, view: page, seconds: Math.round(watch.read(Date.now()) / 1000), scroll: depth, ...(isLast && hasVitals && { vitals: speed() }) };
    const state = JSON.stringify(batch);
    const goals = events;
    if (state === sent && !goals.length && !clicks.size) return;
    sent = state;
    const body = JSON.stringify({ ...batch, events: goals, clicks: [...clicks.values()] });
    events = [];
    clicks.clear();
    fetch('/api/v1/visits', { method: 'POST', keepalive: true, credentials: 'omit', headers: { 'Content-Type': 'application/json', 'X-GIMT-Client': 'web' }, body }).catch(() => {
      // Goals that got lost go along with the next message, whenever that is.
      events = [...goals, ...events].slice(-MOST_EVENTS);
    });
  }

  /** What only shows after a while: title, "not found" and how far down the visitor has seen. */
  function measure() {
    // While the next page appears, the old one can no longer be measured.
    if (page?.path !== location.pathname) return;
    measuredAt = Date.now();
    page = { ...page, title: document.title, is_missing: !!document.querySelector('[data-missing]') };
    depth = Math.max(depth, Math.min(100, Math.round(((scrollY + innerHeight) / document.documentElement.scrollHeight) * 100)));
  }

  function tick() {
    const now = Date.now();
    if (!watch.left(now) && now - signAt < FILM && document.querySelector('iframe[src*="autoplay=1"]')) watch.go(now);
    const isOver = !watch.left(now);
    const spent = watch.read(now);
    if (isOver || spent >= mark) {
      measure();
      send(isOver);
      mark = nextMark(spent);
    }
    plan();
  }
  /** Wakes up at the next mark, or when nobody has done anything for a while. */
  function plan() {
    clearTimeout(next);
    const now = Date.now();
    const left = watch.left(now);
    if (left) next = setTimeout(tick, Math.min(mark - watch.read(now), left));
  }

  /** Is this still the visit in which the page was opened? */
  function goesOn(): boolean {
    const visit = visitNow();
    if (visit.id !== head?.visit) return false;
    keep(visit);
    return true;
  }
  /** Somebody is here. */
  function sign() {
    const now = Date.now();
    if (!head || document.hidden || now - signAt < 1000) return;
    signAt = now;
    if (now - (memory?.last ?? 0) > CHECK && !goesOn()) return open();
    watch.go(now);
    plan();
  }
  function onScroll({ target }: Event) {
    if (target !== document) return;
    sign();
    if (Date.now() - measuredAt >= 200) measure();
  }
  function onHide() {
    clearTimeout(next);
    measure();
    watch.stop(Date.now());
    send(true);
  }
  function onShow() {
    if (!goesOn()) return open();
    signAt = Date.now();
    watch.go(signAt);
    plan();
  }

  const look = () => {
    if (!head || location.pathname !== page?.path) open();
  };
  function goal(reached: Goal) {
    look();
    const event = { ...reached, id: newId() };
    if (event.name === 'search') event.label = searchWords(event.label ?? '');
    // The page says these again once Google may listen, too.
    if (/^(view_item|search|purchase)$/.test(event.name)) {
      const key = [event.name, event.product_id, event.label, event.order_number].join();
      if (told.has(key)) return;
      told.add(key);
    }
    // In a tab that was opened in the background they wait until somebody looks at it.
    events = [...events, event].slice(-MOST_EVENTS);
    soon ??= setTimeout(send, SETTLE);
  }

  const listen = { capture: true, passive: true, signal: end.signal };
  for (const name of ['pointerdown', 'pointermove', 'touchmove', 'wheel', 'keydown']) addEventListener(name, sign, listen);
  addEventListener('scroll', onScroll, listen);
  addEventListener('visibilitychange', () => (document.hidden ? onHide() : onShow()), listen);
  addEventListener('pagehide', onHide, listen);
  // The browser had kept the page and shows it again, without loading it.
  addEventListener('pageshow', ({ persisted }) => persisted && open(), listen);
  watchClicks({
    options: listen,
    isPrivatePage: () => /^(account|checkout)$/.test(pageKind(location.pathname)),
    onGoal: goal,
    onClick(kind, target) {
      const key = kind + target;
      if (head) clicks.set(key, { target, kind, count: (clicks.get(key)?.count ?? 0) + 1 });
    },
  });
  open();

  return {
    goal,
    look,
    stop() {
      end.abort();
      leave();
      clearTimeout(next);
      head = null;
    },
  };
}
