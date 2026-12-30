'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Section, SectionData, SectionType } from '@/types/design';
import { errorMessage } from '@/lib/api-client';
import { adminApi } from '../api';
import { SHOP_CHANGED_EVENT } from '../refresh-shop';

const DELAY_MS = 200;
const WITH_DATA = new Set<SectionType>(['products', 'bestsellers', 'books_by_exam', 'shop_by_goal', 'shop_by_category', 'brands', 'offers', 'reviews', 'blog_posts']);

/** What decides about the products, exams or reviews of a section. Sections with the same key show the same. */
function dataKey({ type, settings }: Section): string {
  const { source, limit, tabs, show_deal, show_classes, show_courses, show_exams } = settings as { [key: string]: unknown; tabs?: { id: string; source: unknown }[] };
  return JSON.stringify([type, source, limit, tabs?.map((tab) => [tab.id, tab.source]), show_deal, show_classes, show_courses, show_exams]);
}

/** The products, categories, reviews… of the sections on screen, asked for only when the choice of a section changes. */
export function useSectionData(sections: Section[]) {
  const [known, setKnown] = useState<ReadonlyMap<string, SectionData>>(() => new Map());
  const [error, setError] = useState<string | null>(null);
  const shown = useRef<Record<string, SectionData>>({});
  const wanted = useMemo(() => sections.filter(({ type }) => WITH_DATA.has(type)).map((section) => ({ section, key: dataKey(section) })), [sections]);

  const reload = useCallback(() => {
    setError(null);
    setKnown(new Map());
  }, []);

  useEffect(() => {
    window.addEventListener(SHOP_CHANGED_EVENT, reload);
    return () => window.removeEventListener(SHOP_CHANGED_EVENT, reload);
  }, [reload]);

  useEffect(() => {
    const missing = new Map(wanted.filter(({ key }) => !known.has(key)).map(({ section, key }) => [key, section]));
    if (!missing.size) return;
    const timer = setTimeout(async () => {
      try {
        const answer = await adminApi.post<Record<string, SectionData>>('/design/resolve', { sections: [...missing.values()] });
        setError(null);
        setKnown((current) => new Map([...current, ...[...missing].map(([key, section]) => [key, answer[section.id] ?? {}] as const)]));
      } catch (cause) {
        setError(errorMessage(cause));
      }
    }, DELAY_MS);
    return () => clearTimeout(timer);
  }, [wanted, known]);

  const data = useMemo(
    () =>
      Object.fromEntries(
        wanted.flatMap(({ section, key }) => {
          // Until the answer arrives a section keeps what it showed before.
          const found = known.get(key) ?? shown.current[section.id];
          return found ? [[section.id, found] as const] : [];
        }),
      ),
    [wanted, known],
  );
  useEffect(() => {
    shown.current = data;
  }, [data]);

  return { data, error, reload };
}
