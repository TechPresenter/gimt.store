import type { VisitClick } from '@/types/analytics';
import type { Goal } from './index';
import { BUTTON, goalOf, nameOf } from './words';

/** It is chosen already, so a click has nothing to change. */
const CHOSEN = '[aria-current]:not([aria-current=false]),[aria-selected=true],[aria-checked=true]';
const RAGE_CLICKS = 3;
const RAGE_MS = 700;
const RAGE_PX = 30;
const DEAD_MS = 600;

interface Spot {
  x: number;
  y: number;
}
interface Listener {
  options: AddEventListenerOptions;
  isPrivatePage: () => boolean;
  onClick: (kind: VisitClick['kind'], target: string) => void;
  onGoal: (goal: Goal) => void;
}

const isNear = (a: Spot, b: Spot, px: number) => Math.hypot(a.x - b.x, a.y - b.y) <= px;
const marksText = () => !!getSelection()?.toString();

/** One listener for all clicks of the shop: links that are goals, what is clicked, and clicks that show annoyance. */
export function watchClicks({ options, isPrivatePage, onClick, onGoal }: Listener): void {
  let down: Spot = { x: 0, y: 0 };
  let row: (Spot & { at: number })[] = [];
  let isRage = false;

  function onAnyClick({ target: spot, button, detail, timeStamp: at, clientX: x, clientY: y }: MouseEvent) {
    if (!(spot instanceof Element) || button === 2) return;
    const link = spot.closest<HTMLAnchorElement>('a[href]');
    const goal = link && goalOf(link);
    if (goal) onGoal(goal);
    if (button || spot.closest('input,select,textarea,label,option,[contenteditable]')) return;

    const thing = spot.closest(`a,${BUTTON}`);
    const name = nameOf(thing ?? spot.closest('svg') ?? spot, isPrivatePage());
    if (name === null) return;
    if (thing) onClick('click', name);
    // Pressing Enter on a button is a click without a place. Whoever drags or marks text did not mean to click.
    if (!detail || !isNear(down, { x, y }, 10) || marksText()) return;

    // A row of fast clicks on one spot counts once, however long it is.
    row = [...row.filter((one) => at - one.at <= RAGE_MS && isNear(one, { x, y }, RAGE_PX)), { at, x, y }];
    if (row.length === 1) isRage = false;
    if (row.length >= RAGE_CLICKS && !isRage && !spot.closest('[data-fast-clicks]')) {
      isRage = true;
      onClick('rage', name);
    }
    if (promisesReaction(spot, thing)) whenNothingHappens(() => onClick('dead', name));
  }

  addEventListener('pointerdown', ({ clientX: x, clientY: y }) => (down = { x, y }), options);
  addEventListener('click', onAnyClick, options);
  addEventListener('auxclick', onAnyClick, options);
}

/** Should something happen after a click here? Links do their work by themselves, and nobody expects it of a long text. */
function promisesReaction(spot: Element, thing: Element | null): boolean {
  if (thing) return !thing.matches(CHOSEN) && !thing.closest('a[href]:not([href^="#"])');
  if (getComputedStyle(spot).cursor === 'pointer') return true;
  const hasOwnText = [...spot.childNodes].some((node) => node instanceof Text && node.data.trim());
  return !!spot.closest('main') && (!!spot.closest('img,svg') || (hasOwnText && (spot.textContent ?? '').trim().length <= 60));
}

/** Waits a moment for a change of the page, another page, another focus or a movement. A running clock is no answer to a click. */
function whenNothingHappens(tell: () => void): void {
  const { href } = location;
  const end = new AbortController();
  let isAnswered = false;
  const answer = () => (isAnswered = true);
  const observer = new MutationObserver((changes) => changes.every(({ target }) => (target instanceof Element ? target : target.parentElement)?.closest('[role=timer]')) || answer());
  observer.observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
  for (const name of ['scroll', 'focusin', 'blur', 'change', 'submit', 'play', 'beforeprint']) addEventListener(name, answer, { capture: true, passive: true, signal: end.signal });
  setTimeout(() => {
    observer.disconnect();
    end.abort();
    if (!isAnswered && !document.hidden && location.href === href && !marksText()) tell();
  }, DEAD_MS);
}
