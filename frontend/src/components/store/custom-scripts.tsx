'use client';

import { usePathname } from 'next/navigation';
import { useLayoutEffect, useRef, useState } from 'react';
import { useConsent } from '@/components/providers/consent';
import type { ActiveScript } from '@/lib/custom-scripts';
import { isOnPath } from '@/lib/show-rules';

function run({ id, kind, code, place }: ActiveScript) {
  const add = () => {
    const element = document.createElement('script');
    element.dataset.custom = String(id);
    if (kind === 'file') element.src = code;
    else element.textContent = code;
    (place === 'head' ? document.head : document.body).append(element);
  };
  if (place === 'head' || document.readyState === 'complete') add();
  else window.addEventListener('load', add, { once: true });
}

/**
 * Scripts from Appearance > Custom scripts, on the pages they are for and after the visitor's consent. Nothing can take a
 * script out of a page again, and the security policy belongs to the page that was loaded first. So the page is loaded anew
 * where a running script does not belong, such as the checkout, and where one is due that the policy of this page would block.
 */
export function CustomScripts({ scripts }: { scripts: ActiveScript[] }) {
  const path = usePathname();
  const { allows } = useConsent();
  const [loadedAt] = useState(path);
  const running = useRef(new Set<number>());

  useLayoutEffect(() => {
    if (new URLSearchParams(location.search).get('plain') === '1') return;
    if (scripts.some((script) => running.current.has(script.id) && !isOnPath(script, path))) return location.reload();
    const due = scripts.filter((script) => !running.current.has(script.id) && isOnPath(script, path) && (script.consent === 'necessary' || allows.includes(script.consent)));
    if (path !== loadedAt && due.some((script) => script.hosts.length > 0 && !isOnPath(script, loadedAt))) return location.reload();
    for (const script of due) {
      running.current.add(script.id);
      run(script);
    }
  }, [scripts, path, allows, loadedAt]);
  return null;
}
