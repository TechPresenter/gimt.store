import type { ReactNode } from 'react';
import { PageHeader } from '@/components/admin/kit/page-header';
import { ViewNav } from '../shared';

export const VIEWS = [
  { value: 'tests', label: 'Tests by Google', help: 'Google PageSpeed Insights opens a page once and measures it. One page of each kind stands for all.' },
  { value: 'visitors', label: 'Real visitors' },
] as const;

/** Heading and parts of the page; each part has buttons of its own. */
export const SpeedFrame = ({ view, actions, children }: { view: (typeof VIEWS)[number]['value']; actions?: ReactNode; children: ReactNode }) => (
  <>
    <PageHeader title="Speed & vitals" actions={actions} />
    <ViewNav label="Speed & vitals" base="/admin/seo/speed" views={VIEWS} active={view} />
    {children}
  </>
);
