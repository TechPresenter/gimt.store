import type { SiteSettings } from '@/types/api';
import type { ActiveScript } from './custom-scripts';

type Ids = SiteSettings['analytics'];
/** What visitors are asked for. What the shop cannot work without is never asked. */
export type ConsentGroup = 'analytics' | 'marketing';
/** What a visitor said to each group; a group that is missing was not asked for yet. */
export type Answers = Partial<Record<ConsentGroup, boolean>> & {
  /** A yes to being recognised by the shop itself, when nothing else was asked for. Google or Clarity, added later, ask again. */
  recognition?: boolean;
};

const GROUP_OF: Record<keyof Ids, ConsentGroup> = { ga4_id: 'analytics', gtm_id: 'analytics', clarity_id: 'analytics', meta_pixel_id: 'marketing' };

/** The tags a visitor has agreed to; the others get no id. */
export const idsFor = (ids: Ids, allowed: ConsentGroup[]): Ids =>
  Object.fromEntries(Object.entries(ids).map(([name, id]) => [name, allowed.includes(GROUP_OF[name as keyof Ids]) ? id : ''])) as unknown as Ids;

/** Groups whose tags and scripts store something. */
export const groupsInUse = (ids: Ids, scripts: ActiveScript[]): ConsentGroup[] =>
  (['analytics', 'marketing'] as const).filter((group) => Object.values(idsFor(ids, [group])).some(Boolean) || scripts.some((script) => script.consent === group));

/** Which questions the shop has to ask. Its own counter needs an answer only to know visitors again when they come back. */
export const groupsToAsk = (inUse: ConsentGroup[], recognises: boolean): ConsentGroup[] => (recognises && !inUse.includes('analytics') ? ['analytics', ...inUse] : inUse);

/** The answer to a group; undefined = not asked for yet. */
export const answerTo = (group: ConsentGroup, answers: Answers, onlyRecognises: boolean): boolean | undefined => (onlyRecognises ? (answers.recognition ?? answers[group]) : answers[group]);

/** The answers after a visitor has chosen some of the groups that were asked for. */
export const answersAfter = (chosen: ConsentGroup[], groups: ConsentGroup[], answers: Answers, onlyRecognises: boolean): Answers =>
  onlyRecognises && chosen.length ? { ...answers, recognition: true } : { ...answers, recognition: undefined, ...Object.fromEntries(groups.map((group) => [group, chosen.includes(group)])) };
