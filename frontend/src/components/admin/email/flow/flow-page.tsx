'use client';

import { Copy, EllipsisVertical, FlaskConical, Minus, PencilLine, Plus, Power, PowerOff, Redo2, Trash2, Undo2 } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useConfirm } from '@/components/admin/kit/confirm';
import { PageHeader } from '@/components/admin/kit/page-header';
import { Loaded } from '@/components/admin/kit/states';
import { useToast } from '@/components/providers/toast';
import { Alert } from '@/components/ui/alert';
import { Button, IconButton } from '@/components/ui/button';
import { Dropdown } from '@/components/ui/dropdown';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/overlay';
import { TabList, TabPanel, Tabs } from '@/components/ui/tabs';
import { adminApi } from '@/lib/admin/api';
import { copyStep, createStep, findStep, insertStep, moveStep, problemsOf, removeStep, SETUP, updateStep, type Problems, type Spot, type StepPlace } from '@/lib/admin/email/flow';
import { isSame, useHistory } from '@/lib/admin/email/history';
import { useEmailSchema } from '@/lib/admin/email/schema';
import { useAdmin } from '@/lib/admin/session';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { useUnsavedWarning } from '@/lib/admin/use-unsaved-warning';
import { ApiError, errorMessage } from '@/lib/api-client';
import { number, plural } from '@/lib/format';
import type { Flow, FlowDoc, FlowStats, FlowStep, StepType } from '@/types/email';
import { MailStudio } from '../builder/studio';
import { FlowPill } from '../shared/status';
import { ActivateDialog } from './activate-dialog';
import { FlowCanvas } from './canvas';
import { FlowInspector } from './inspector';
import { PeopleTab } from './people-tab';
import { StatsTab } from './stats-tab';
import { TrialPanel } from './trial-panel';
import { useFlowActions } from './use-flow-actions';

const LIST = '/admin/email/flows';
const ZOOMS = [0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.15];

export function FlowPage({ id }: { id: number }) {
  const flow = useAdminData<Flow>(`/email/flows/${id}`);
  return <Loaded of={flow} backHref={LIST}>{(data) => <Editor flow={data} />}</Loaded>;
}

function Editor({ flow: start }: { flow: Flow }) {
  const router = useRouter();
  const schema = useEmailSchema();
  const confirm = useConfirm();
  const toast = useToast();
  const actions = useFlowActions();
  const mayEdit = useAdmin().can('marketing', 'edit');
  const wanted = useSearchParams().get('tab') ?? 'plan';
  const tab = ['plan', 'people', 'stats'].includes(wanted) ? wanted : 'plan';

  const [flow, setFlow] = useState(start);
  const { value: doc, set, undo, redo, reset, canUndo, canRedo } = useHistory(start.doc);
  const [name, setName] = useState(start.name);
  const [problems, setProblems] = useState<Problems>(() => problemsOf(start.doc, start.problems));
  const [selected, setSelected] = useState<Spot | null>(null);
  const [zoom, setZoom] = useState(ZOOMS.indexOf(1));
  const fit = useCallback((size: number) => setZoom(Math.max(0, ZOOMS.findLastIndex((step) => step <= Math.min(1, size)))), []);
  const [mail, setMail] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [open, setOpen] = useState<'trial' | 'activate' | 'rename' | null>(null);
  const stats = useAdminData<FlowStats>(flow.has_people ? `/email/flows/${flow.id}/stats` : null);

  const dirty = name !== flow.name || !isSame(doc, flow.doc);
  useUnsavedWarning(dirty && mayEdit);
  const trigger = schema.triggers.find((item) => item.key === doc.trigger.type);
  const current = findStep(doc.steps, selected)?.step ?? null;
  const mailStep = findStep(doc.steps, mail)?.step;
  const isActive = flow.status === 'active';

  const show = (next: string, step?: string) => {
    const params = new URLSearchParams({ ...(next !== 'plan' && { tab: next }), ...(step && { step }) }).toString();
    history.replaceState(null, '', location.pathname + (params && `?${params}`));
  };
  const showProblems = useCallback((fields: Record<string, string>) => setProblems(problemsOf(doc, fields)), [doc]);

  // ── Changes ───────────────────────────────────────────────
  /** What the server said about a part no longer counts once it is changed. */
  const forget = (...spots: Spot[]) => setProblems((now) => Object.fromEntries(Object.entries(now).filter(([spot]) => !spots.includes(spot) && spot !== 'plan')));
  function change(next: (doc: FlowDoc) => FlowDoc, spot: Spot, key?: string) {
    set(next, key ? `${spot} ${key}` : null);
    forget(...(spot === 'trigger' ? SETUP : [spot]));
  }
  const changeSteps = (next: (steps: FlowStep[]) => FlowStep[]) => {
    set((now) => ({ ...now, steps: next(now.steps) }));
    forget();
  };
  function changeStep(id: string, next: (step: FlowStep) => FlowStep, key?: string) {
    change((now) => ({ ...now, steps: updateStep(now.steps, id, next) }), id, key);
  }
  function add(type: StepType, place: StepPlace) {
    const own = schema.steps.find((item) => item.key === type);
    if (!own) return;
    const step = createStep(own);
    changeSteps((steps) => insertStep(steps, step, place));
    setSelected(step.id);
  }
  function duplicate(id: string) {
    const found = findStep(doc.steps, id);
    if (!found) return;
    const copy = copyStep(found.step);
    changeSteps((steps) => insertStep(steps, copy, { ...found.place, index: found.place.index + 1 }));
    setSelected(copy.id);
  }
  async function remove(id: string) {
    const step = findStep(doc.steps, id)?.step;
    if (!step) return;
    const inside = step.type === 'condition' ? step.yes.length + step.no.length : 0;
    if (inside && !(await confirm({ title: 'Delete the condition with both ways?', text: `${plural(inside, 'step')} on the ways “Yes” and “No” ${inside === 1 ? 'goes' : 'go'} with it.`, confirmLabel: 'Delete', danger: true }))) return;
    changeSteps((steps) => removeStep(steps, id));
    setSelected(null);
    toast.info('Step deleted.', { label: 'Undo', onClick: undo });
  }

  // ── Saving ────────────────────────────────────────────────
  function take(next: Flow) {
    setFlow(next);
    setName(next.name);
    if (!isSame(next.doc, doc)) reset(next.doc);
    setProblems(problemsOf(next.doc, next.problems));
  }
  async function save(): Promise<Flow | null> {
    setSaving(true);
    try {
      const next = await adminApi.put<Flow>(`/email/flows/${flow.id}`, { name: name.trim(), doc, revision: flow.revision });
      take(next);
      return next;
    } catch (error) {
      if (error instanceof ApiError && Object.keys(error.fields).length) {
        showProblems(error.fields);
        toast.error(Object.values(error.fields)[0] ?? error.message);
      } else toast.error(errorMessage(error));
      return null;
    } finally {
      setSaving(false);
    }
  }
  async function saveClick() {
    if (await save()) toast.success(isActive ? 'Saved. Everybody inside goes on with the new plan.' : 'Saved.');
  }
  const onShortcut = useCallback(
    (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || document.querySelector('dialog[open]') || tab !== 'plan' || !mayEdit) return;
      const isTyping = e.target instanceof Element && e.target.closest('input, textarea, select, [contenteditable=true]') !== null;
      const key = e.key.toLowerCase();
      if (isTyping || (key !== 'z' && key !== 'y')) return;
      e.preventDefault();
      if (key === 'y' || e.shiftKey) redo();
      else undo();
    },
    [tab, mayEdit, undo, redo],
  );
  useEffect(() => {
    window.addEventListener('keydown', onShortcut);
    return () => window.removeEventListener('keydown', onShortcut);
  }, [onShortcut]);

  async function activate() {
    if (!dirty || (await save())) setOpen('activate');
  }
  const pause = () =>
    confirm({
      title: 'Switch this flow off?',
      text: flow.people_now ? `Nobody new comes in. ${plural(flow.people_now, 'person', 'people')} inside ${flow.people_now === 1 ? 'waits' : 'wait'} where they are and go on when you switch it on again.` : 'Nobody new comes in until you switch it on again.',
      confirmLabel: 'Switch off',
      run: async () => {
        const next = await adminApi.post<Flow>(`/email/flows/${flow.id}/pause`);
        setFlow(next);
        toast.success('The flow is switched off.');
      },
    });

  const mailErrors = useMemo(() => Object.fromEntries(Object.entries(problems[mail ?? ''] ?? {}).filter(([key]) => key.startsWith('settings.design')).map(([key, message]) => [key.slice('settings.'.length), message])), [problems, mail]);
  if (!trigger) return <Alert tone="error">The start of this flow is not known any more.</Alert>;

  return (
    <>
      <PageHeader
        title={name}
        crumbs={[{ label: 'Flows', href: LIST }]}
        badge={<><FlowPill status={flow.status} />{mayEdit && <IconButton size="sm" label="Rename" icon={<PencilLine size={16} />} onClick={() => setOpen('rename')} />}</>}
        actions={
          <>
            <Button variant="outline" icon={<FlaskConical size={17} />} onClick={() => setOpen('trial')}>Test run</Button>
            {mayEdit && (
              <>
                <Button variant={dirty ? 'primary' : 'outline'} loading={saving} disabled={!dirty} onClick={() => void saveClick()}>{dirty ? 'Save' : 'Saved'}</Button>
                {isActive ? <Button variant="outline" icon={<PowerOff size={17} />} onClick={() => void pause()}>Switch off</Button> : <Button variant={dirty ? 'outline' : 'primary'} icon={<Power size={17} />} disabled={saving} onClick={() => void activate()}>Switch on</Button>}
                <Dropdown
                  align="end"
                  label="More"
                  trigger={<EllipsisVertical size={18} />}
                  triggerClass="flex size-10 items-center justify-center rounded-xl border border-line bg-surface text-ink-900 hover:bg-brand-50"
                  items={[
                    { label: 'Duplicate', icon: <Copy size={16} />, disabled: dirty, onSelect: () => void actions.duplicate(flow.id, (copy) => router.push(`${LIST}/${copy.id}`)) },
                    { label: isActive ? 'Delete (switch it off first)' : 'Delete', icon: <Trash2 size={16} />, danger: true, disabled: isActive, onSelect: () => void actions.remove(flow, () => router.push(LIST)) },
                  ]}
                />
              </>
            )}
          </>
        }
      />
      <Tabs defaultValue="plan" value={tab} onChange={(next) => show(next)}>
        <TabList look="page" label="Parts of the flow" className="mb-4" tabs={[{ value: 'plan', label: 'Plan' }, { value: 'people', label: flow.people_now ? `People (${number(flow.people_now)} inside)` : 'People' }, { value: 'stats', label: 'Statistics' }]} />
        <TabPanel value="plan">
          {mayEdit && <Alert className="mb-4 lg:hidden">To change the plan, open this page on a computer or turn your tablet sideways. Here you can read it, do a test run and switch it on or off.</Alert>}
          <div className="flex h-[calc(100dvh-13.5rem)] min-h-130 overflow-hidden rounded-2xl border border-panel-line bg-surface shadow-card">
            <div className="relative min-w-0 flex-1">
              <PlanCanvas isReadOnly={!mayEdit}>
                {(readOnly) => (
                  <FlowCanvas doc={doc} selected={selected} onSelect={setSelected} problems={problems} stats={stats.data} readOnly={readOnly} zoom={ZOOMS[zoom] ?? 1} onFit={fit} onAdd={add} onMove={(id, place) => changeSteps((steps) => moveStep(steps, id, place))} onCopy={duplicate} onRemove={(id) => void remove(id)} onPeople={(id) => show('people', id)} />
                )}
              </PlanCanvas>
              <div className="absolute bottom-3 left-3 flex items-center gap-0.5 rounded-xl border border-line bg-surface p-1 shadow-lift">
                {mayEdit && (
                  <span className="flex border-r border-line pr-0.5 max-lg:hidden">
                    <IconButton size="sm" label="Undo (Ctrl+Z)" icon={<Undo2 size={17} />} disabled={!canUndo} onClick={undo} />
                    <IconButton size="sm" label="Redo (Ctrl+Y)" icon={<Redo2 size={17} />} disabled={!canRedo} onClick={redo} />
                  </span>
                )}
                <IconButton size="sm" label="Smaller" icon={<Minus size={17} />} disabled={zoom === 0} onClick={() => setZoom(zoom - 1)} />
                <button type="button" title="Back to 100%" onClick={() => setZoom(ZOOMS.indexOf(1))} className="w-12 text-center text-[13px] font-medium text-ink-900 hover:text-brand-700">{Math.round((ZOOMS[zoom] ?? 1) * 100)}%</button>
                <IconButton size="sm" label="Bigger" icon={<Plus size={17} />} disabled={zoom === ZOOMS.length - 1} onClick={() => setZoom(zoom + 1)} />
              </div>
            </div>
            <aside aria-label="Settings" className="flex w-[360px] shrink-0 flex-col border-l border-line max-lg:hidden">
              <FlowInspector doc={doc} description={flow.description} trigger={trigger} selected={selected === 'trigger' ? 'trigger' : current} problems={problems} readOnly={!mayEdit} isTriggerFixed={flow.has_people} onSelect={setSelected} onChange={change} onStep={changeStep} onCopy={duplicate} onRemove={(id) => void remove(id)} onEditMail={setMail} />
            </aside>
          </div>
        </TabPanel>
        <TabPanel value="people">{tab === 'people' && <PeopleTab flow={flow} onChange={() => setFlow((now) => ({ ...now, people_now: Math.max(0, now.people_now - 1) }))} />}</TabPanel>
        <TabPanel value="stats">{tab === 'stats' && <StatsTab flow={flow} />}</TabPanel>
      </Tabs>

      <TrialPanel open={open === 'trial'} onClose={() => setOpen(null)} doc={doc} onErrors={showProblems} />
      <ActivateDialog
        open={open === 'activate'}
        onClose={() => setOpen(null)}
        flow={flow}
        onActivated={(next) => {
          take(next);
          setOpen(null);
          toast.success('The flow is running.');
        }}
        onFix={(spot) => {
          setOpen(null);
          show('plan');
          setSelected(SETUP.includes(spot) ? 'trigger' : spot === 'plan' ? null : spot);
        }}
      />
      <Modal open={open === 'rename'} onClose={() => setOpen(null)} title="Name of the flow" size="sm">
        <RenameForm
          name={name}
          onDone={(next) => {
            setName(next);
            setOpen(null);
          }}
        />
      </Modal>
      {mailStep?.type === 'email' && (
        <MailStudio
          key={mailStep.id}
          title={`Mail of “${name}”`}
          note={trigger.label}
          use={{ type: 'flow', key: doc.trigger.type, is_service: mailStep.settings.purpose === 'service' }}
          design={mailStep.settings.design}
          readOnly={!mayEdit}
          errors={mailErrors}
          backLabel="Back to the flow"
          onClose={() => setMail(null)}
          save={{ label: 'Done', done: '', closes: true, run: async (design) => changeStep(mailStep.id, (step) => (step.type === 'email' ? { ...step, settings: { ...step.settings, design } } : step)) }}
        />
      )}
    </>
  );
}

/** Plans are changed on wide screens only; smaller ones show them. */
function PlanCanvas({ isReadOnly, children }: { isReadOnly: boolean; children: (readOnly: boolean) => ReactNode }) {
  const [isNarrow, setNarrow] = useState(false);
  useEffect(() => {
    const query = window.matchMedia('(width < 64rem)');
    const update = () => setNarrow(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return children(isReadOnly || isNarrow);
}

function RenameForm({ name: start, onDone }: { name: string; onDone: (name: string) => void }) {
  const [name, setName] = useState(start);
  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim()) onDone(name.trim());
      }}
    >
      <Field label="Name" hint="Only you and your team see it. Save the flow afterwards.">
        <Input data-autofocus maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Button type="submit" disabled={!name.trim()}>Use this name</Button>
    </form>
  );
}
