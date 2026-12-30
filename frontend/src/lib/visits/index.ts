import type { VisitEvent } from '@/types/analytics';
import type { Counter } from './counter';
import { isRobot, isSkipped } from './skip';

/**
 * The shop's own visitor statistics, the side of the browser. Only this file is part of every page; the counter itself is
 * loaded when the page is ready and the browser has nothing else to do.
 */

export type Goal = Omit<VisitEvent, 'id'>;

let counter: Counter | null = null;
let isRecognised = false;
/** Reached before the counter was there. */
let waiting: Goal[] = [];

/** Needs no consent: nobody is recognised by it. */
export function countGoal(goal: Goal): void {
  if (counter) counter.goal(goal);
  else if (waiting.length < 20) waiting.push(goal);
}

/** The visitor agreed to be known again when they come back. */
export const recogniseVisitor = (agreed: boolean) => void (isRecognised = agreed);

export const pageChanged = () => counter?.look();

/** Safari has no requestIdleCallback. */
const whenIdle = (run: () => void) => ('requestIdleCallback' in window ? requestIdleCallback(run, { timeout: 3000 }) : setTimeout(run, 500));

/** Returns the function that ends the counting. */
export function startCounting(skipsStaff: boolean): () => void {
  if (isRobot() || isSkipped(skipsStaff)) return () => {};
  let isOver = false;
  const start = () =>
    whenIdle(() => {
      void import('./counter').then(
        ({ startCounter }) => {
          if (isOver) return;
          counter = startCounter({ skipsStaff, isRecognised: () => isRecognised });
          waiting.forEach(counter.goal);
          waiting = [];
        },
        // Not loaded, not counted: the visitor must not notice.
        () => undefined,
      );
    });
  if (document.readyState === 'complete') start();
  else window.addEventListener('load', start, { once: true });
  return () => {
    isOver = true;
    window.removeEventListener('load', start);
    counter?.stop();
    counter = null;
  };
}
