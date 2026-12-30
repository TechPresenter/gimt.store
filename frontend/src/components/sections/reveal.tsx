'use client';

import { useEffect } from 'react';

/**
 * Entrance of the sections: those below the visible part wait (see [data-reveal] in globals.css) until they come into view.
 * What is on screen when the page opens never moves. `sections` names what is on the page, so a change starts it again.
 */
export function Reveal({ sections }: { sections: string }) {
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const { target, isIntersecting, boundingClientRect } of entries) {
          if (isIntersecting) {
            target.removeAttribute('data-wait');
            observer.unobserve(target);
          } else if (boundingClientRect.top > 0) target.setAttribute('data-wait', '');
        }
      },
      { rootMargin: '0px 0px -6%' },
    );
    const parts = document.querySelectorAll('[data-reveal]');
    parts.forEach((part) => observer.observe(part));
    return () => {
      observer.disconnect();
      parts.forEach((part) => part.removeAttribute('data-wait'));
    };
  }, [sections]);
  return null;
}
