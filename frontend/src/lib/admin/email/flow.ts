import { plural } from '@/lib/format';
import type { ConditionSchema, ConditionStep, EmailSchema, FlowDoc, FlowStep, MailDesign, MailFieldSchema, Rule, RuleSet, StepOutcome, StepSchema } from '@/types/email';
import { copyDesign, newId, withExamples } from './design';

export type Branch = 'yes' | 'no';

/** Where a step stands: in the main line (parent null), or on one of the ways of a condition. */
export interface StepPlace {
  parent: string | null;
  branch: Branch;
  index: number;
}

export const MAX_STEPS = 60;
const MAX_DEPTH = 5;

const branchesOf = (step: FlowStep): FlowStep[][] => (step.type === 'condition' ? [step.yes, step.no] : []);

const MINUTES = { minutes: 1, hours: 60, days: 1440 } as const;

/** Minutes from the first step to the last on the slowest way. Waiting for a time of day is not counted. */
export const longestWait = (steps: FlowStep[]): number =>
  steps.reduce((sum, step) => sum + (step.type === 'wait' && step.settings.mode === 'time' ? step.settings.amount * MINUTES[step.settings.unit] : Math.max(0, ...branchesOf(step).map(longestWait))), 0);

export const allSteps = (steps: FlowStep[]): FlowStep[] => steps.flatMap((step) => [step, ...branchesOf(step).flatMap(allSteps)]);

export function findStep(steps: FlowStep[], id: string | null, parent: string | null = null, branch: Branch = 'yes'): { step: FlowStep; place: StepPlace; count: number } | null {
  if (!id) return null;
  for (const [index, step] of steps.entries()) {
    if (step.id === id) return { step, place: { parent, branch, index }, count: steps.length };
    if (step.type !== 'condition') continue;
    const found = findStep(step.yes, id, step.id, 'yes') ?? findStep(step.no, id, step.id, 'no');
    if (found) return found;
  }
  return null;
}

/** "steps.0.yes.1", as the server names a step in its errors. */
export function stepPath(steps: FlowStep[], id: string, path = 'steps'): string | null {
  for (const [index, step] of steps.entries()) {
    if (step.id === id) return `${path}.${index}`;
    if (step.type !== 'condition') continue;
    const found = stepPath(step.yes, id, `${path}.${index}.yes`) ?? stepPath(step.no, id, `${path}.${index}.no`);
    if (found) return found;
  }
  return null;
}

function withList(steps: FlowStep[], { parent, branch }: StepPlace, change: (list: FlowStep[]) => FlowStep[]): FlowStep[] {
  if (parent === null) return change(steps);
  return steps.map((step) => {
    if (step.type !== 'condition') return step;
    if (step.id === parent) return { ...step, [branch]: change(step[branch]) };
    return { ...step, yes: withList(step.yes, { parent, branch, index: 0 }, change), no: withList(step.no, { parent, branch, index: 0 }, change) };
  });
}

export const insertStep = (steps: FlowStep[], step: FlowStep, place: StepPlace) => withList(steps, place, (list) => list.toSpliced(place.index, 0, step));

export function removeStep(steps: FlowStep[], id: string): FlowStep[] {
  const found = findStep(steps, id);
  return found ? withList(steps, found.place, (list) => list.filter((step) => step.id !== id)) : steps;
}

/** A condition cannot move into one of its own ways. */
export const mayMoveTo = (step: FlowStep, { parent }: StepPlace) => parent !== step.id && !allSteps([step]).some((inner) => inner.id === parent);

export function moveStep(steps: FlowStep[], id: string, to: StepPlace): FlowStep[] {
  const found = findStep(steps, id);
  if (!found || !mayMoveTo(found.step, to)) return steps;
  const { step, place: from } = found;
  const isSameList = from.parent === to.parent && (from.parent === null || from.branch === to.branch);
  const index = isSameList && from.index < to.index ? to.index - 1 : to.index;
  return isSameList && index === from.index ? steps : insertStep(removeStep(steps, id), step, { ...to, index });
}

export function updateStep(steps: FlowStep[], id: string, change: (step: FlowStep) => FlowStep): FlowStep[] {
  const found = findStep(steps, id);
  return found ? withList(steps, found.place, (list) => list.map((step) => (step.id === id ? change(step) : step))) : steps;
}

/** Conditions inside each other above this place. */
export function depthAt(steps: FlowStep[], { parent }: StepPlace): number {
  const found = findStep(steps, parent);
  return found ? 1 + depthAt(steps, found.place) : 0;
}
const heightOf = (step: FlowStep): number => (step.type === 'condition' ? 1 + Math.max(0, ...branchesOf(step).flat().map(heightOf)) : 0);
export const fitsAt = (steps: FlowStep[], step: FlowStep, place: StepPlace) => depthAt(steps, place) + heightOf(step) <= MAX_DEPTH;

/** Nobody gets past the end of this list: it closes with "Stop", or with a condition whose two ways both do. */
export function endsHere(steps: FlowStep[]): boolean {
  const last = steps.at(-1);
  return last?.type === 'stop' || (last?.type === 'condition' && endsHere(last.yes) && endsHere(last.no));
}

const EMPTY_MAIL: MailDesign = { subject: '', preheader: '', blocks: [] };

export function createStep(schema: StepSchema): FlowStep {
  const settings = structuredClone(Object.fromEntries(schema.fields.map((field) => [field.key, field.default])));
  if (schema.key === 'email') settings.design = EMPTY_MAIL;
  return { id: newId(), type: schema.key, settings, ...(schema.key === 'condition' && { yes: [], no: [] }) } as FlowStep;
}

export function copyStep(step: FlowStep): FlowStep {
  const copy = { ...structuredClone(step), id: newId() } as FlowStep;
  if (copy.type === 'condition') return { ...copy, yes: copy.yes.map(copyStep), no: copy.no.map(copyStep) };
  return copy.type === 'email' ? { ...copy, settings: { ...copy.settings, design: copyDesign(copy.settings.design) } } : copy;
}

// ── In words ────────────────────────────────────────────────
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const listed = (items: string[]) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`);

/** 90 → "1 hour 30 minutes" */
export function spanText(minutes: number): string {
  const parts = [[Math.floor(minutes / 1440), 'day'], [Math.floor((minutes % 1440) / 60), 'hour'], [minutes % 60, 'minute']] as const;
  const used = parts.filter(([count]) => count > 0).slice(0, 2);
  return used.length ? used.map(([count, unit]) => plural(count, unit)).join(' ') : 'at once';
}

function valueText(field: MailFieldSchema | null, value: unknown): string {
  if (!field || value === null || value === undefined || value === '') return '';
  if (Array.isArray(value)) {
    const names = value.map((item) => String(field.options?.find((option) => option.value === item)?.label ?? item));
    if (field.type === 'products') return plural(names.length, 'chosen product');
    if (field.type === 'categories') return names.length === 1 ? 'the chosen category' : `${names.length} chosen categories`;
    if (field.type === 'terms') return plural(names.length, 'chosen exam or class', 'chosen exams or classes');
    return names.length > 3 ? `${names.slice(0, 2).join(', ')} and ${names.length - 2} more` : listed(names);
  }
  const text = String(field.options?.find((option) => option.value === value)?.label ?? value);
  return field.unit === '₹' ? `₹${text}` : field.unit ? `${text} ${field.unit}` : text;
}

/** "Number of orders at least 2", "Has an account: yes", "State: Bihar", "Placed an order in the last 30 days" */
export function ruleText(rule: Rule, conditions: ConditionSchema[]): string {
  const condition = conditions.find((item) => item.key === rule.rule);
  if (!condition) return 'Unknown condition';
  const operator = condition.operators.find((option) => option.value === rule.op)?.label ?? '';
  if (!condition.value) return `${condition.label}: ${operator.toLowerCase()}`;
  const value = valueText(condition.value, rule.value);
  if (Array.isArray(rule.value)) return `${condition.label}: ${rule.op === 'none_of' ? 'not ' : ''}${value || 'not chosen yet'}`;
  return operator.includes('…') ? `${condition.label} ${operator.replace('…', String(rule.value))}` : [condition.label, operator, value].filter(Boolean).join(' ');
}

export function rulesText({ match, rules }: RuleSet, conditions: ConditionSchema[]): string {
  const [first, second] = rules;
  if (!first) return '';
  const rest = rules.length - 2;
  return [ruleText(first, conditions), ...(second ? [ruleText(second, conditions)] : [])].join(match === 'all' ? ', and ' : ', or ') + (rest > 0 ? `, ${match === 'all' ? 'and' : 'or'} ${rest} more` : '');
}

/** What a step does, in one line for its card. Empty while the step is not filled in. */
export function stepText(step: FlowStep, schema: EmailSchema): string {
  switch (step.type) {
    case 'wait': {
      const { mode, amount, unit, time, weekdays } = step.settings;
      if (mode === 'time') return plural(amount, unit.slice(0, -1));
      return `Until ${time}${weekdays.length === 1 ? ` on ${DAY_NAMES[(weekdays[0] ?? 1) - 1]}` : weekdays.length ? ` on ${listed(weekdays.map((day) => DAYS[day - 1] ?? ''))}` : ''}`;
    }
    case 'condition':
      return rulesText(step.settings.rules, schema.conditions);
    case 'email':
      return withExamples(step.settings.design.subject, schema.variables);
    case 'whatsapp':
      return step.settings.template;
    case 'coupon': {
      const { type, value, days, min_subtotal } = step.settings;
      return `${type === 'percent' ? `${value}%` : `₹${value}`} off for ${plural(days, 'day')}${min_subtotal ? `, from ₹${min_subtotal}` : ''}`;
    }
    case 'notify':
      return withExamples(step.settings.title, schema.variables);
    case 'tag':
      return step.settings.tag;
    case 'stop':
      return 'Nothing more happens';
  }
}

export const OUTCOMES: Record<StepOutcome, string> = { waited: 'Waited', yes: 'Yes', no: 'No', sent: 'Sent', skipped: 'Left out', done: 'Done' };

// ── Problems by step ────────────────────────────────────────
/** Whole flow: "trigger", "entry", "goal"; else the id of a step. */
export type Spot = string;
export const SETUP: readonly Spot[] = ['trigger', 'entry', 'goal'];

/** Messages of the server by the part of the plan they belong to; the paths inside start there, e.g. "settings.tag". */
export type Problems = Record<Spot, Record<string, string>>;

export function problemsOf(doc: FlowDoc, errors: Record<string, string>): Problems {
  const places = allSteps(doc.steps).map((step) => ({ spot: step.id, path: stepPath(doc.steps, step.id) ?? '' }));
  // The deepest step wins: "steps.0.yes.1.…" belongs to the step on the way "yes", not to the condition.
  places.sort((a, b) => b.path.length - a.path.length);
  const result: Problems = {};
  for (const [path, message] of Object.entries(errors)) {
    const direct = /^steps\.([\w-]{6,})\.(.+)$/.exec(path);
    const place = direct && places.find((item) => item.spot === direct[1]) ? { spot: direct[1] ?? '', path: `steps.${direct[1]}` } : places.find((item) => path === item.path || path.startsWith(`${item.path}.`));
    const setup = SETUP.find((spot) => path === spot || path.startsWith(`${spot}.`));
    const spot = place?.spot ?? setup ?? 'plan';
    const inner = place ? path.slice(place.path.length + 1) : setup ? path.slice(setup.length + 1) : path;
    result[spot] = { ...result[spot], [inner || 'step']: message };
  }
  return result;
}

export const isCondition = (step: FlowStep): step is ConditionStep => step.type === 'condition';
