'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { DesignDoc, FromPreview, PreviewPage, SectionData, ToPreview } from '@/types/design';

const PATIENCE_MS = 25_000;

interface PreviewInput {
  doc: DesignDoc;
  page: PreviewPage;
  data: Record<string, SectionData>;
  /** Outlined part and whether to scroll to it. */
  selected: { target: string | null; scroll: boolean };
  /** Popup that stays open while it is edited. */
  popup: string | null;
  interactive: boolean;
  onMessage: (message: FromPreview) => void;
  /** Keys pressed inside the frame. */
  onKey?: (event: KeyboardEvent) => void;
}

/** Keeps the frame of /studio-preview in step with the editor. */
export function usePreview({ doc, page, data, selected, popup, interactive, onMessage, onKey }: PreviewInput) {
  const frame = useRef<HTMLIFrameElement>(null);
  /** Number of times the frame has reported ready: a reloaded frame gets everything again. */
  const [ready, setReady] = useState(0);
  const [isLate, setLate] = useState(false);
  const handlers = useRef({ onMessage, onKey });
  useEffect(() => {
    handlers.current = { onMessage, onKey };
  });

  const send = useCallback((message: ToPreview) => frame.current?.contentWindow?.postMessage(message, location.origin), []);

  useEffect(() => {
    const forwardKey = (event: KeyboardEvent) => handlers.current.onKey?.(event);
    let inner: Window | null = null;
    const onMessageEvent = (event: MessageEvent<FromPreview | undefined>) => {
      const own = frame.current?.contentWindow;
      if (event.origin !== location.origin || !own || event.source !== own || !event.data?.type?.startsWith('design:')) return;
      if (event.data.type === 'design:ready') {
        inner?.removeEventListener('keydown', forwardKey);
        inner = own;
        inner.addEventListener('keydown', forwardKey);
        setLate(false);
        setReady((count) => count + 1);
      } else handlers.current.onMessage(event.data);
    };
    window.addEventListener('message', onMessageEvent);
    return () => {
      window.removeEventListener('message', onMessageEvent);
      inner?.removeEventListener('keydown', forwardKey);
    };
  }, []);

  useEffect(() => {
    if (ready) return;
    const timer = setTimeout(() => setLate(true), PATIENCE_MS);
    return () => clearTimeout(timer);
  }, [ready, isLate]);

  useEffect(() => {
    if (!ready) return;
    // Fast typing and dragging send one document per frame.
    const request = requestAnimationFrame(() => send({ type: 'design:doc', doc, page, data }));
    return () => cancelAnimationFrame(request);
  }, [ready, send, doc, page, data]);

  useEffect(() => {
    if (ready) send({ type: 'design:interactive', on: interactive });
  }, [ready, send, interactive]);

  useEffect(() => {
    if (ready) send({ type: 'design:popup', id: popup });
  }, [ready, send, popup]);

  useEffect(() => {
    if (!ready) return;
    // After the document, which may have just added the part.
    const request = requestAnimationFrame(() => send({ type: 'design:select', target: selected.target, scroll: selected.scroll }));
    return () => cancelAnimationFrame(request);
  }, [ready, send, selected]);

  const reload = useCallback(() => {
    setLate(false);
    setReady(0);
    frame.current?.contentWindow?.location.reload();
  }, []);

  return { frame, isReady: ready > 0, isLate, send, reload };
}
