'use client';

import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/cn';

/** Widths at which a mail is shown: a mail program on a computer, and a phone. */
export const DEVICES = { desktop: 680, phone: 375 } as const;
export type Device = keyof typeof DEVICES;

/** A mail for a frame of the admin panel: light or dark as wished instead of as the computer is set, and without fonts from other websites. */
export const forFrame = (html: string, dark = false, css = '') =>
  html
    .replace(/<!--\[if !mso\]><!--><link rel="stylesheet"[^>]*><!--<!\[endif\]-->/, '')
    .replace('@media (prefers-color-scheme:dark)', dark ? '@media all' : '@media not all')
    .replace(':root{color-scheme:light dark;supported-color-schemes:light dark}', `:root{color-scheme:${dark ? 'dark' : 'light'}}${css}`);

/** Links of a mail that is only looked at must not lead away. */
const keepHere = (e: Event) => e.preventDefault();

interface MailFrameProps {
  html: string;
  title: string;
  width?: number;
  dark?: boolean;
  /** Shrinks the mail to the width of its box and cuts it off below: for cards and lists. */
  isThumbnail?: boolean;
  className?: string;
}

/** A finished mail to look at, as high as its content. */
export function MailFrame({ html, title, width = DEVICES.desktop, dark, isThumbnail, className }: MailFrameProps) {
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(600);
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setScale(Math.min(1, el.clientWidth / width)));
    observer.observe(el);
    return () => observer.disconnect();
  }, [width]);

  function measure() {
    const doc = frame.current?.contentDocument;
    if (!doc?.body) return;
    doc.addEventListener('click', keepHere);
    const update = () => setHeight(Math.ceil(doc.body.getBoundingClientRect().height) || 600);
    update();
    // Pictures arrive later and change the height.
    doc.addEventListener('load', update, { capture: true });
  }

  return (
    <div ref={box} className={cn('relative overflow-hidden', className)} style={isThumbnail ? undefined : { height: height * scale }}>
      <iframe
        ref={frame}
        title={title}
        sandbox="allow-same-origin"
        srcDoc={forFrame(html, dark)}
        onLoad={measure}
        tabIndex={isThumbnail ? -1 : undefined}
        aria-hidden={isThumbnail || undefined}
        style={{ width, height, transform: `scale(${scale})`, left: `max(0px, calc(50% - ${(width * scale) / 2}px))` }}
        className={cn('absolute top-0 max-w-none origin-top-left border-0', isThumbnail && 'pointer-events-none')}
      />
    </div>
  );
}
