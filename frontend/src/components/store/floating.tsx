'use client';

import dynamic from 'next/dynamic';
import { useEffect, useState, type ComponentProps } from 'react';

const Late = dynamic(() => import('./floating-widgets').then((file) => file.FloatingWidgets), { ssr: false });

/** WhatsApp button, "back to top" and popups. Their code is fetched when the page has loaded and the browser has nothing else to do. */
export function Floating(props: ComponentProps<typeof Late>) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let stop: (() => void) | undefined;
    const wait = () => {
      if ('requestIdleCallback' in window) {
        const id = requestIdleCallback(() => setReady(true), { timeout: 3000 });
        stop = () => cancelIdleCallback(id);
      } else {
        const id = setTimeout(() => setReady(true), 1000);
        stop = () => clearTimeout(id);
      }
    };
    if (document.readyState === 'complete') wait();
    else window.addEventListener('load', wait, { once: true });
    return () => {
      window.removeEventListener('load', wait);
      stop?.();
    };
  }, []);
  return ready ? <Late {...props} /> : null;
}
