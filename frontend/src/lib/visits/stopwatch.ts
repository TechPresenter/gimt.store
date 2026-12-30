/** Somebody who has not touched anything for so long is taken to be away. */
const IDLE = 30_000;

/** Time in which a page is in view and in use. */
export class Stopwatch {
  private spent = 0;
  private from: number | null = null;

  /** Somebody is here: time counts from now on, but no longer than until IDLE. */
  go(now: number) {
    this.stop(now);
    this.from = now;
  }
  stop(now: number) {
    this.spent = this.read(now);
    this.from = null;
  }
  /** Milliseconds so far. */
  read(now: number): number {
    return this.spent + (this.from === null ? 0 : Math.min(IDLE, Math.max(0, now - this.from)));
  }
  /** Milliseconds until it stops by itself; 0 while it stands. */
  left(now: number): number {
    return this.from === null ? 0 : Math.max(0, this.from + IDLE - now);
  }
}

/** When the server hears of a page again: after 10, 30, 60, 120, 240 … seconds in use. */
export function nextMark(spent: number): number {
  let mark = 60_000;
  while (mark <= spent) mark *= 2;
  return [10_000, 30_000].find((first) => first > spent) ?? mark;
}
