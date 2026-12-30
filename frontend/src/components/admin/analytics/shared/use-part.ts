'use client';

import { useSearchParams } from 'next/navigation';

/** Open part of a page with a switch, kept in the address. Search, sorting and page of the list start again in the next part. */
export function usePart<P extends string>(parts: readonly [P, ...P[]]): [P, (part: P) => void] {
  const wanted = useSearchParams().get('view');
  const open = parts.find((part) => part === wanted) ?? parts[0];
  return [
    open,
    (part) => {
      const params = new URLSearchParams(location.search);
      for (const name of ['view', 'q', 'sort', 'page']) params.delete(name);
      if (part !== parts[0]) params.set('view', part);
      history.replaceState(null, '', location.pathname + (params.size ? `?${params}` : ''));
    },
  ];
}
