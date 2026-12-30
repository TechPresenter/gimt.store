'use client';

import { useEffect, useRef } from 'react';

const DURATION_MS = 1200;

/** Counts up to the first number of a text such as "29,000+" when it comes into view. The server HTML holds the full text. */
export function CountUp({ value }: { value: string }) {
  const node = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const element = node.current;
    const digits = /\d[\d,]*/.exec(value)?.[0];
    if (!element || !digits || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const goal = Number(digits.replaceAll(',', ''));
    const format = new Intl.NumberFormat('en-IN', { useGrouping: digits.includes(',') });
    let frame = 0;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      observer.disconnect();
      const start = performance.now();
      const step = (time: number) => {
        const share = Math.min(1, (time - start) / DURATION_MS);
        element.textContent = share < 1 ? value.replace(digits, format.format(Math.round(goal * (1 - (1 - share) ** 3)))) : value;
        if (share < 1) frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      element.textContent = value;
    };
  }, [value]);

  return <span ref={node}>{value}</span>;
}
