'use client';

import { ArrowDown, ArrowUp, Copy, EllipsisVertical, Flag, Plus, Trash2, TriangleAlert, Users } from 'lucide-react';
import { createContext, use, useEffect, useRef, useState, type ReactNode } from 'react';
import { Flyout } from '@/components/admin/design/controls/parts';
import { Dropdown } from '@/components/ui/dropdown';
import { fitsAt, MAX_STEPS, allSteps, endsHere, mayMoveTo, rulesText, stepText, type Branch, type Problems, type Spot, type StepPlace } from '@/lib/admin/email/flow';
import { mailIcon } from '@/lib/admin/email/icons';
import { useEmailSchema } from '@/lib/admin/email/schema';
import { cn } from '@/lib/cn';
import { number, plural } from '@/lib/format';
import type { ConditionStep, FlowDoc, FlowStats, FlowStep, StepType } from '@/types/email';
import { rate } from '../shared/numbers';

interface FlowCanvasProps {
  doc: FlowDoc;
  selected: Spot | null;
  onSelect: (spot: Spot | null) => void;
  problems: Problems;
  /** null while nobody has come in. */
  stats: FlowStats | null;
  readOnly: boolean;
  /** 1 = as drawn. */
  zoom: number;
  /** Once, when the plan is first drawn: the size at which all its ways fit side by side. */
  onFit: (zoom: number) => void;
  onAdd: (type: StepType, place: StepPlace) => void;
  onMove: (id: string, place: StepPlace) => void;
  onCopy: (id: string) => void;
  onRemove: (id: string) => void;
  /** Shows the people who are in this step. */
  onPeople: (id: string) => void;
}

interface CanvasContext extends FlowCanvasProps {
  dragged: FlowStep | null;
  setDragged: (step: FlowStep | null) => void;
}
const Context = createContext<CanvasContext | null>(null);
function useCanvas() {
  const context = use(Context);
  if (!context) throw new Error('Parts of a flow need <FlowCanvas>');
  return context;
}

const CARD = 256;
/** Width of one way with its free space. */
const LANE = CARD + 40;
const LINE = 'bg-brand-200';

/** Colour of a step by what it does: waiting and deciding, writing to the person, everything else. */
const TONES: Record<StepType, string> = {
  wait: 'bg-amber-soft text-amber-ink',
  condition: 'bg-tile-9 text-blue-ink',
  email: 'bg-brand-50 text-brand-700',
  whatsapp: 'bg-mint-soft text-mint-ink',
  coupon: 'bg-orange-soft text-orange-ink',
  notify: 'bg-tile-7 text-ink-900',
  tag: 'bg-tile-7 text-ink-900',
  stop: 'bg-rose-soft text-rose-ink',
};

/** The whole plan from top to bottom. The two ways of a condition meet again below it. */
export function FlowCanvas(props: FlowCanvasProps) {
  const { doc, zoom, onSelect, onFit } = props;
  const [dragged, setDragged] = useState<FlowStep | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const view = useRef<HTMLDivElement>(null);
  const plan = useRef<HTMLDivElement>(null);
  const grip = useRef<{ x: number; y: number; left: number; top: number } | null>(null);

  useEffect(() => {
    const el = plan.current;
    if (!el) return;
    let isFirst = true;
    const observer = new ResizeObserver(() => {
      setSize({ width: el.offsetWidth, height: el.offsetHeight });
      if (isFirst && view.current && el.offsetWidth) {
        isFirst = false;
        onFit(view.current.clientWidth / el.offsetWidth);
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [onFit]);

  // A plan wider than the window starts with its middle in sight.
  const isWide = size.width * zoom > (view.current?.clientWidth ?? 0);
  useEffect(() => {
    const el = view.current;
    if (el && isWide) el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2;
  }, [isWide, zoom]);

  return (
    <Context value={{ ...props, dragged, setDragged }}>
      <div
        ref={view}
        className="h-full cursor-grab overflow-auto overscroll-contain bg-[radial-gradient(var(--color-edge)_1px,transparent_1px)] bg-size-[22px_22px] active:cursor-grabbing"
        // The free space moves the plan, like a map.
        onPointerDown={(e) => {
          const el = e.currentTarget;
          if (e.pointerType !== 'mouse' || e.button || (e.target as Element).closest('button, [draggable=true], [popover]')) return;
          grip.current = { x: e.clientX, y: e.clientY, left: el.scrollLeft, top: el.scrollTop };
          el.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!grip.current) return;
          e.currentTarget.scrollLeft = grip.current.left - (e.clientX - grip.current.x);
          e.currentTarget.scrollTop = grip.current.top - (e.clientY - grip.current.y);
        }}
        onPointerUp={(e) => {
          if (grip.current && Math.hypot(e.clientX - grip.current.x, e.clientY - grip.current.y) < 4) onSelect(null);
          grip.current = null;
        }}
      >
        <div className="mx-auto" style={{ width: size.width * zoom || undefined, height: size.height * zoom || undefined }}>
          <div ref={plan} className="flex w-max flex-col items-center px-6 pt-8 pb-16" style={{ transform: `scale(${zoom})`, transformOrigin: '0 0' }}>
            <StartCard />
            <StepList steps={doc.steps} parent={null} branch="yes" />
            {!endsHere(doc.steps) && <p className="rounded-full border border-line bg-surface px-4 py-1.5 text-[13px] font-medium text-ink-500">End of the flow</p>}
          </div>
        </div>
      </div>
    </Context>
  );
}

const cardClass = (isSelected: boolean, hasProblem: boolean) =>
  cn('relative rounded-2xl border bg-surface text-left shadow-card transition-[border-color,box-shadow,opacity]', isSelected ? 'border-brand-600 ring-2 ring-brand-600/25' : hasProblem ? 'border-rose/60 hover:border-rose' : 'border-panel-line hover:border-brand-400');

const Problem = ({ text }: { text: string }) => (
  <span className="flex items-start gap-1.5 rounded-b-2xl border-t border-rose/20 bg-rose-soft px-3 py-1.5 text-xs font-medium text-rose-ink">
    <TriangleAlert size={13} aria-hidden className="mt-0.5 shrink-0" /> {text}
  </span>
);

const firstProblem = (problems: Problems, ...spots: Spot[]) => spots.flatMap((spot) => Object.values(problems[spot] ?? {}))[0];

/** How the flow starts, who may come in, and when it is reached. */
function StartCard() {
  const { doc, selected, onSelect, problems, stats } = useCanvas();
  const schema = useEmailSchema();
  const trigger = schema.triggers.find((item) => item.key === doc.trigger.type);
  const Glyph = mailIcon(trigger?.icon ?? '');
  const problem = firstProblem(problems, 'trigger', 'entry', 'goal');
  const goal = schema.goals.find((item) => item.value === doc.goal);
  const limit = doc.entry.limit === 'once' ? 'Once per person' : doc.entry.limit === 'every' ? 'Every time' : `Again after ${plural(doc.entry.days, 'day')}`;
  const rules = rulesText(doc.entry.rules, schema.conditions);
  const entered = stats && Object.entries(stats.people).reduce((sum, [status, count]) => sum + (status === 'refused' ? 0 : count), 0);
  return (
    <button type="button" aria-pressed={selected === 'trigger'} onClick={() => onSelect('trigger')} className={cardClass(selected === 'trigger', !!problem)} style={{ width: CARD + 40 }}>
      <span className="flex items-start gap-3 p-3.5">
        <span aria-hidden className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand-600 text-on-brand"><Glyph size={21} /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-xs font-semibold text-brand-700">Starts when</span>
          <span className="block leading-snug font-semibold text-ink-900">{trigger?.label}</span>
          <span className="block text-[13px] leading-snug text-ink-500">{trigger?.description}</span>
        </span>
      </span>
      <span className="grid gap-1 border-t border-line px-3.5 py-2.5 text-[13px] leading-snug">
        <span className="flex gap-2"><Users size={14} aria-hidden className="mt-0.5 shrink-0 text-ink-500" /> <span>{limit}{rules && <>, only if {rules}</>}</span></span>
        {doc.goal !== 'none' && <span className="flex gap-2"><Flag size={14} aria-hidden className="mt-0.5 shrink-0 text-ink-500" /> <span>Ends early once the person {goal?.label.toLowerCase()}</span></span>}
      </span>
      {!!entered && <span className="block border-t border-line px-3.5 py-1.5 text-xs font-medium text-ink-900">{plural(entered, 'person', 'people')} came in{!!stats?.people.goal && ` · ${number(stats.people.goal)} reached the goal`}</span>}
      {problem && <Problem text={problem} />}
    </button>
  );
}

/** Ways side by side that the steps of a list need. */
const lanesOf = (steps: FlowStep[]): number => Math.max(1, ...steps.map((step) => (step.type === 'condition' ? lanesOf(step.yes) + lanesOf(step.no) : 1)));

function StepList({ steps, parent, branch }: { steps: FlowStep[]; parent: string | null; branch: Branch }) {
  return (
    <>
      <Connector place={{ parent, branch, index: 0 }} />
      {steps.map((step, i) => (
        <div key={step.id} className="contents">
          <StepCard step={step} index={i} count={steps.length} place={{ parent, branch, index: i }} />
          {step.type === 'condition' && <Ways step={step} />}
          {(i < steps.length - 1 || !endsHere(steps)) && <Connector place={{ parent, branch, index: i + 1 }} />}
        </div>
      ))}
    </>
  );
}

/** The two ways of a condition. All positions follow from the number of lanes, so that the lines always meet the cards. */
function Ways({ step }: { step: ConditionStep }) {
  const { stats } = useCanvas();
  const [yesWidth, noWidth] = [lanesOf(step.yes) * LANE, lanesOf(step.no) * LANE];
  const [yesAt, noAt, middle] = [yesWidth / 2, yesWidth + noWidth / 2, (yesWidth + noWidth) / 2];
  const [yesEnds, noEnds] = [endsHere(step.yes), endsHere(step.no)];
  const from = yesEnds ? middle : yesAt;
  const to = noEnds ? middle : noAt;
  const outcomes = stats?.steps[step.id]?.outcomes;
  const line = (left: number, right: number, className: string) => <span aria-hidden className={cn('absolute h-0.5 rounded-full', LINE, className)} style={{ left: Math.min(left, right) - 1, width: Math.abs(right - left) + 2 }} />;
  const way = (branch: Branch, width: number, ends: boolean) => (
    <div className="flex flex-col items-center" style={{ width }}>
      <span aria-hidden className={cn('h-4 w-0.5', LINE)} />
      <span className={cn('rounded-full px-3 py-0.5 text-[13px] font-semibold', branch === 'yes' ? 'bg-mint-soft text-mint-ink' : 'bg-rose-soft text-rose-ink')}>
        {branch === 'yes' ? 'Yes' : 'No'}{outcomes && <span className="font-normal"> · {number(outcomes[branch] ?? 0)}</span>}
      </span>
      <StepList steps={step[branch]} parent={step.id} branch={branch} />
      {!ends && <span aria-hidden className={cn('min-h-2 w-0.5 flex-1', LINE)} />}
    </div>
  );
  return (
    <>
      <span aria-hidden className={cn('h-4 w-0.5', LINE)} />
      <div className="relative flex items-stretch">
        {line(yesAt, noAt, 'top-0')}
        {way('yes', yesWidth, yesEnds)}
        {way('no', noWidth, noEnds)}
        {!(yesEnds && noEnds) && line(from, to, 'bottom-0')}
      </div>
    </>
  );
}

/** Line between two steps with the place where a new one can be put. */
function Connector({ place }: { place: StepPlace }) {
  const { doc, readOnly, dragged, onMove, onAdd } = useCanvas();
  const [isOver, setOver] = useState(false);
  const isFull = allSteps(doc.steps).length >= MAX_STEPS;
  const accepts = dragged !== null && mayMoveTo(dragged, place) && fitsAt(doc.steps, dragged, place);
  if (readOnly) return <span aria-hidden className={cn('h-8 w-0.5', LINE)} />;
  return (
    <div
      className="relative flex flex-col items-center"
      onDragOver={(e) => {
        if (!accepts) return;
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        if (accepts && dragged) onMove(dragged.id, place);
      }}
    >
      <span aria-hidden className={cn('h-3 w-0.5', LINE)} />
      {accepts ? (
        <span className={cn('flex h-9 items-center justify-center rounded-xl border-2 border-dashed px-6 text-[13px] font-semibold transition-colors', isOver ? 'border-brand-600 bg-brand-600 text-on-brand' : 'border-brand-300 bg-surface text-brand-700')} style={{ width: CARD }}>Put it here</span>
      ) : (
        <Flyout
          label="Add a step here"
          disabled={isFull}
          panelClass="w-80"
          triggerClass="relative flex size-7 items-center justify-center rounded-full border border-brand-300 bg-surface text-brand-700 transition-colors after:absolute after:-inset-2 enabled:hover:border-brand-600 enabled:hover:bg-brand-600 enabled:hover:text-on-brand disabled:opacity-50"
          trigger={<Plus size={16} aria-hidden />}
        >
          {(close) => (
            <StepMenu
              place={place}
              onPick={(type) => {
                close();
                onAdd(type, place);
              }}
            />
          )}
        </Flyout>
      )}
      <span aria-hidden className={cn('h-3 w-0.5', LINE)} />
    </div>
  );
}

function StepMenu({ place, onPick }: { place: StepPlace; onPick: (type: StepType) => void }) {
  const { steps } = useEmailSchema();
  const { doc } = useCanvas();
  // "Stop" makes sense only where nothing follows.
  const list = place.parent === null ? doc.steps : (allSteps(doc.steps).find((step): step is ConditionStep => step.id === place.parent && step.type === 'condition')?.[place.branch] ?? []);
  const usable = steps.filter((step) => (step.key !== 'stop' || place.index === list.length) && (step.key !== 'condition' || fitsAt(doc.steps, { id: '', type: 'condition', settings: { rules: { match: 'all', rules: [] } }, yes: [], no: [] }, place)));
  return (
    <div className="grid gap-0.5">
      <p className="px-2 pb-1 text-[13px] font-semibold text-ink-500">What happens here?</p>
      {usable.map((step) => {
        const Glyph = mailIcon(step.icon);
        return (
          <button key={step.key} type="button" onClick={() => onPick(step.key)} className="flex items-center gap-3 rounded-lg px-2 py-1.5 text-left hover:bg-brand-50">
            <span aria-hidden className={cn('flex size-9 shrink-0 items-center justify-center rounded-lg', TONES[step.key])}><Glyph size={18} /></span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-ink-900">{step.label}</span>
              <span className="block text-xs text-ink-500">{step.description}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

function StepCard({ step, place, index, count }: { step: FlowStep; place: StepPlace; index: number; count: number }) {
  const { doc, selected, onSelect, problems, stats, readOnly, dragged, setDragged, onMove, onCopy, onRemove, onPeople } = useCanvas();
  const schema = useEmailSchema();
  const own = schema.steps.find((item) => item.key === step.type);
  const Glyph = mailIcon(own?.icon ?? '');
  const isSelected = selected === step.id;
  const problem = firstProblem(problems, step.id);
  const text = stepText(step, schema);
  const numbers = stats?.steps[step.id];
  return (
    <div
      data-step={step.id}
      draggable={!readOnly}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', text);
        // Chrome ends the drag when the page changes while it begins.
        setTimeout(() => setDragged(step));
      }}
      onDragEnd={() => setDragged(null)}
      className={cn(cardClass(isSelected, !!problem), !readOnly && 'cursor-grab', dragged?.id === step.id && 'opacity-40')}
      style={{ width: CARD }}
    >
      <button type="button" aria-pressed={isSelected} onClick={() => onSelect(step.id)} className={cn('flex w-full items-start gap-3 rounded-2xl p-3 text-left', !readOnly && 'pr-9')}>
        <span aria-hidden className={cn('flex size-10 shrink-0 items-center justify-center rounded-xl', TONES[step.type])}><Glyph size={19} /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm leading-5 font-semibold text-ink-900">{own?.label}</span>
          <span className={cn('line-clamp-2 text-[13px] leading-snug wrap-anywhere', text ? 'text-ink-600' : 'text-ink-500 italic')}>{text || 'Not filled in yet'}</span>
        </span>
      </button>
      {!readOnly && (
        <div className="absolute top-2 right-1.5">
          <Dropdown
            align="end"
            label={`Actions for ${own?.label}: ${text}`}
            trigger={<EllipsisVertical size={16} />}
            triggerClass="flex size-7 items-center justify-center rounded-lg text-ink-500 hover:bg-brand-50 hover:text-brand-700"
            items={[
              { label: 'Move up', icon: <ArrowUp size={16} />, disabled: index === 0, onSelect: () => onMove(step.id, { ...place, index: index - 1 }) },
              { label: 'Move down', icon: <ArrowDown size={16} />, disabled: index === count - 1, onSelect: () => onMove(step.id, { ...place, index: index + 2 }) },
              { label: step.type === 'condition' ? 'Duplicate with both ways' : 'Duplicate', icon: <Copy size={16} />, disabled: allSteps(doc.steps).length + allSteps([step]).length > MAX_STEPS, onSelect: () => onCopy(step.id) },
              null,
              { label: 'Delete', icon: <Trash2 size={16} />, danger: true, onSelect: () => onRemove(step.id) },
            ]}
          />
        </div>
      )}
      {numbers && <StepNumbers numbers={numbers} onPeople={() => onPeople(step.id)} />}
      {problem && <Problem text={problem} />}
    </div>
  );
}

function StepNumbers({ numbers: { outcomes, here_now, mails }, onPeople }: { numbers: NonNullable<FlowStats['steps'][string]>; onPeople: () => void }) {
  const through = Object.values(outcomes).reduce((sum, count) => sum + count, 0);
  let text: ReactNode = through ? `${plural(through, 'person', 'people')} so far` : null;
  if (mails) text = <>{number(mails.delivered)} sent · {rate(mails.opened, mails.delivered)} opened · {rate(mails.clicked, mails.delivered)} clicked</>;
  else if (outcomes.skipped) text = <>{number(through - outcomes.skipped)} done · {number(outcomes.skipped)} left out</>;
  if (!text && !here_now) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 border-t border-line px-3 py-1.5 text-xs text-ink-600">
      <span>{text}</span>
      {here_now > 0 && <button type="button" onClick={onPeople} className="rounded-full bg-brand-50 px-2 py-0.5 font-semibold text-brand-700 hover:bg-brand-100">{number(here_now)} here now</button>}
    </div>
  );
}
