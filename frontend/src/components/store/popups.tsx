'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Popup } from '@/types/design';
import { useAuth } from '@/components/providers/auth';
import { api } from '@/lib/api-client';
import { deviceNow } from '@/lib/design/devices';
import { isLive } from '@/lib/design/paint';
import { mayOpen, rememberClosed, rememberDone, rememberSeen } from '@/lib/popup-rules';
import { isReturning } from '@/lib/show-rules';
import { PopupView } from './popup-view';

const RETRY_MS = 1500;
/** On phones nobody leaves through the top of the window: scrolling back up quickly counts instead. */
const SCROLL_BACK_PX = 500;

type PopupEvent = 'view' | 'click' | 'submit' | 'close';
const count = (id: string, event: PopupEvent) => void api.post(`/popups/${encodeURIComponent(id)}/event`, { event }).catch(() => undefined);

/** Something else needs the visitor now: an open window, the cookie question, or a field they are typing in. */
const isBusy = () => !!document.querySelector('dialog[open], [data-consent]') || !!document.activeElement?.matches('input, textarea, select, [contenteditable]');

/** Opens the popups of the design document at their moment, one at a time and at most one by itself on each page. */
export function Popups({ popups, pathname }: { popups: Popup[]; pathname: string }) {
  const { status } = useAuth();
  const [open, setOpen] = useState<Popup | null>(null);
  /** Path on which one has opened by itself. */
  const usedOn = useRef<string | null>(null);

  const show = useCallback((popup: Popup) => {
    setOpen(popup);
    rememberSeen(popup.id);
    count(popup.id, 'view');
  }, []);

  useEffect(() => {
    if (status === 'loading' || usedOn.current === pathname) return;
    const visitor = { path: pathname, isMember: status === 'member', isReturning: isReturning(), device: deviceNow() };
    const waiting = popups.filter((popup) => popup.trigger.type !== 'click' && isLive(popup) && mayOpen(popup, visitor));
    if (!waiting.length) return;

    const stops: (() => void)[] = [];
    const openWhenFree = (popup: Popup) => {
      if (usedOn.current === pathname) return;
      if (isBusy()) {
        const timer = setTimeout(() => openWhenFree(popup), RETRY_MS);
        stops.push(() => clearTimeout(timer));
        return;
      }
      usedOn.current = pathname;
      show(popup);
    };
    const listen = (popup: Popup) => {
      const { type, seconds, percent } = popup.trigger;
      if (type === 'delay') {
        const timer = setTimeout(() => openWhenFree(popup), seconds * 1000);
        return () => clearTimeout(timer);
      }
      let deepest = 0;
      let isDone = false;
      const fire = () => {
        if (isDone) return;
        isDone = true;
        openWhenFree(popup);
      };
      const onScroll = () => {
        const room = document.documentElement.scrollHeight - window.innerHeight;
        deepest = Math.max(deepest, window.scrollY);
        if (type === 'scroll' ? room > 0 && (window.scrollY / room) * 100 >= percent : visitor.device === 'phone' && deepest - window.scrollY > SCROLL_BACK_PX) fire();
      };
      const onLeave = (event: MouseEvent) => {
        if (type === 'exit' && !event.relatedTarget && event.clientY <= 0) fire();
      };
      window.addEventListener('scroll', onScroll, { passive: true });
      document.addEventListener('mouseout', onLeave);
      return () => {
        window.removeEventListener('scroll', onScroll);
        document.removeEventListener('mouseout', onLeave);
      };
    };
    for (const popup of waiting) stops.push(listen(popup));
    return () => stops.forEach((stop) => stop());
  }, [popups, pathname, status, show]);

  useEffect(() => {
    const byAnchor = popups.filter((popup) => popup.trigger.type === 'click' && popup.trigger.selector && isLive(popup));
    if (!byAnchor.length) return;
    function onClick(event: MouseEvent) {
      const node = event.target;
      if (!(node instanceof Element) || event.metaKey || event.ctrlKey) return;
      const anchor = node.closest('a')?.hash;
      const popup = byAnchor.find(({ trigger: { selector } }) => selector && (anchor === selector || node.closest(`[id="${CSS.escape(selector.slice(1))}"]`)));
      if (!popup) return;
      event.preventDefault();
      event.stopPropagation();
      // The phone menu or another window would stay behind it.
      document.querySelectorAll<HTMLDialogElement>('dialog[open]').forEach((dialog) => dialog.close());
      show(popup);
    }
    window.addEventListener('click', onClick, { capture: true });
    return () => window.removeEventListener('click', onClick, { capture: true });
  }, [popups, show]);

  if (!open) return null;
  const { id } = open;
  return (
    <PopupView
      key={id}
      popup={open}
      onAction={() => count(id, 'click')}
      onSubmitted={() => {
        rememberDone(id);
        count(id, 'submit');
      }}
      onClose={(isAnswered) => {
        rememberClosed(id);
        if (!isAnswered) count(id, 'close');
        setOpen(null);
      }}
    />
  );
}
