'use client';

import type { ComponentProps } from 'react';
import { useFeatures } from '@/components/providers/features';
import { liveHtml } from '@/lib/features';

/** Formatted text from the panel; the API has cleaned it. Links to pages that are switched off leave only their words. */
export function Html({ html, ...props }: { html: string } & Omit<ComponentProps<'div'>, 'children' | 'dangerouslySetInnerHTML'>) {
  return <div {...props} dangerouslySetInnerHTML={{ __html: liveHtml(html, useFeatures()) }} />;
}
