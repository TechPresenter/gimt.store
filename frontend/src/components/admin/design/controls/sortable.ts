import { useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { flushSync } from 'react-dom';

interface SortableOptions {
  count: number;
  /** Called once, when the row is dropped. */
  onMove: (from: number, to: number) => void;
  /** Name of a row for screen readers. */
  nameOf: (index: number) => string;
  /** Before the rows are measured, e.g. to close an opened row. */
  onStart?: () => void;
}

interface Drag {
  from: number;
  to: number;
  /** How far the row has moved, and how far the others make room, in pixels. */
  offset: number;
  room: number;
}

const START_AFTER = 4;
const EDGE = 48;

function scrollerOf(element: HTMLElement): Element {
  for (let parent = element.parentElement; parent; parent = parent.parentElement) {
    if (/auto|scroll/.test(getComputedStyle(parent).overflowY) && parent.scrollHeight > parent.clientHeight) return parent;
  }
  return document.scrollingElement ?? document.documentElement;
}

export const moved = <T,>(items: readonly T[], from: number, to: number): T[] => {
  const next = [...items];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
};

/**
 * Drag and drop for the rows of a list, with a mouse, a finger or the arrow keys on the grip. The rows only change places
 * when the row is dropped, so a drag is one change.
 */
export function useSortable({ count, onMove, nameOf, onStart }: SortableOptions) {
  const list = useRef<HTMLUListElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [status, setStatus] = useState('');

  function drop(from: number, to: number) {
    if (from === to || to < 0 || to >= count) return;
    setStatus(`${nameOf(from)} is now number ${to + 1} of ${count}`);
    onMove(from, to);
  }

  function start(e: ReactPointerEvent, from: number) {
    const root = list.current;
    if (e.button !== 0 || !root) return;
    const startY = e.clientY;
    const stop = new AbortController();
    let y = startY;
    let frame = 0;
    let active: { rows: DOMRect[]; scroller: Element; scrolled: number; gap: number } | null = null;
    let to = from;

    const update = () => {
      const own = active?.rows[from];
      if (!active || !own) return;
      const centre = y + active.scroller.scrollTop - active.scrolled;
      to = active.rows.filter((row, i) => i !== from && row.top + row.height / 2 < centre).length;
      setDrag({ from, to, offset: centre - own.top - own.height / 2, room: own.height + active.gap });
    };
    // Near the upper or lower end the panel scrolls along.
    const scroll = () => {
      if (!active) return;
      const box = active.scroller.getBoundingClientRect();
      const top = Math.max(0, box.top);
      const bottom = Math.min(innerHeight, box.bottom);
      const by = y < top + EDGE ? y - top - EDGE : y > bottom - EDGE ? y - bottom + EDGE : 0;
      if (by) {
        active.scroller.scrollTop += Math.max(-14, Math.min(14, by / 3));
        update();
      }
      frame = requestAnimationFrame(scroll);
    };
    const begin = () => {
      flushSync(() => onStart?.());
      const rows = [...root.children].map((row) => row.getBoundingClientRect());
      const scroller = scrollerOf(root);
      active = { rows, scroller, scrolled: scroller.scrollTop, gap: rows[0] && rows[1] ? rows[1].top - rows[0].bottom : 0 };
      frame = requestAnimationFrame(scroll);
    };
    const end = (keep: boolean) => {
      stop.abort();
      cancelAnimationFrame(frame);
      if (!active) return;
      setDrag(null);
      if (keep) drop(from, to);
    };

    const on = { signal: stop.signal };
    window.addEventListener('pointermove', (move) => {
      y = move.clientY;
      if (!active && Math.abs(y - startY) > START_AFTER) begin();
      update();
    }, on);
    window.addEventListener('pointerup', () => end(true), on);
    window.addEventListener('pointercancel', () => end(false), on);
    window.addEventListener('keydown', (key) => {
      if (key.key !== 'Escape') return;
      key.stopPropagation();
      end(false);
    }, { ...on, capture: true });
  }

  function onKeyDown(e: KeyboardEvent, from: number) {
    const to = { ArrowUp: from - 1, ArrowDown: from + 1, Home: 0, End: count - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    drop(from, to);
  }

  function styleOf(index: number): CSSProperties | undefined {
    if (!drag) return undefined;
    const { from, to, offset, room } = drag;
    if (index === from) return { transform: `translateY(${offset}px)`, zIndex: 10, position: 'relative' };
    const by = index > from && index <= to ? -room : index < from && index >= to ? room : 0;
    return { transform: `translateY(${by}px)`, transition: 'transform 160ms ease' };
  }

  return {
    list,
    /** Said by screen readers after a move; put it into an element with role="status". */
    status,
    isDragged: (index: number) => drag?.from === index,
    styleOf,
    /** Spread on the grip, a <button>. */
    grip: (index: number) => ({
      'aria-label': `Move ${nameOf(index)}. Drag it, or use the arrow keys`,
      title: 'Drag to move',
      onPointerDown: (e: ReactPointerEvent) => start(e, index),
      onKeyDown: (e: KeyboardEvent) => onKeyDown(e, index),
    }),
  };
}
