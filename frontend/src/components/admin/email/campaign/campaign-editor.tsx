'use client';

import { CalendarClock, CircleCheck, Copy, EllipsisVertical, Pencil, Send, Trash2, TriangleAlert, Users } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { SelectBox } from '@/components/admin/design/controls/parts';
import { DateTimeInput } from '@/components/admin/kit/inputs';
import { PageHeader } from '@/components/admin/kit/page-header';
import { useToast } from '@/components/providers/toast';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { RadioCards } from '@/components/ui/choice';
import { Dropdown } from '@/components/ui/dropdown';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/overlay';
import { adminApi } from '@/lib/admin/api';
import { toLocalInput } from '@/lib/admin/dates';
import { withExamples } from '@/lib/admin/email/design';
import { isSame } from '@/lib/admin/email/history';
import { useEmailSchema } from '@/lib/admin/email/schema';
import { useAdmin } from '@/lib/admin/session';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { useUnsavedWarning } from '@/lib/admin/use-unsaved-warning';
import { ApiError, errorMessage } from '@/lib/api-client';
import { number, plural } from '@/lib/format';
import type { Campaign, EmailOverview, RuleSet, Segment } from '@/types/email';
import { AudienceCount } from '../audience/audience-count';
import { SegmentForm } from '../audience/segment-form';
import { Thumbnail } from '../builder/starters';
import { MailStudio } from '../builder/studio';
import { MailFormProvider } from '../form/context';
import { EVERYBODY, RulesEditor } from '../form/rules-editor';
import { ServerNotice } from '../shared/server-notice';
import { CampaignPill } from '../shared/status';
import { PlanFacts } from './plan-facts';
import { useCampaignActions } from './use-campaign-actions';

const LIST = '/admin/email/campaigns';
const SPEEDS = [30, 60, 120, 300, 600];
const USE = { type: 'campaign' } as const;

type Draft = Pick<Campaign, 'name' | 'design' | 'segment_id' | 'rules' | 'per_minute'>;
const draftOf = ({ name, design, segment_id, rules, per_minute }: Campaign): Draft => ({ name, design, segment_id, rules, per_minute });

type Who = 'all' | 'segment' | 'rules';
const whoOf = ({ segment_id, rules }: Draft): Who => (segment_id !== null ? 'segment' : rules.rules.length ? 'rules' : 'all');

export function CampaignEditor({ campaign, onChange }: { campaign: Campaign; onChange: (campaign: Campaign) => void }) {
  const router = useRouter();
  const toast = useToast();
  const actions = useCampaignActions();
  const { variables } = useEmailSchema();
  const mayEdit = useAdmin().can('marketing', 'edit');
  const overview = useAdminData<EmailOverview>('/email/overview').data;
  const segments = useAdminData<Segment[]>('/email/segments');
  const [draft, setDraft] = useState(() => draftOf(campaign));
  const [who, setWho] = useState<Who>(() => whoOf(campaign));
  const [errors, setErrors] = useState<Record<string, string>>(campaign.problems);
  const [when, setWhen] = useState<'now' | 'later'>('now');
  const [at, setAt] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [open, setOpen] = useState<'mail' | 'segment' | 'send' | null>(null);

  // "By conditions" without a condition, or a saved audience not chosen yet, is not finished.
  const sent: Draft = { ...draft, segment_id: who === 'segment' ? draft.segment_id : null, rules: who === 'rules' ? draft.rules : EVERYBODY };
  const saved = draftOf(campaign);
  const dirty = !isSame(sent, { ...saved, rules: whoOf(saved) === 'rules' ? saved.rules : EVERYBODY });
  useUnsavedWarning(dirty && mayEdit);

  const segment = segments.data?.find((item) => item.id === draft.segment_id);
  const audience: RuleSet | null = who === 'segment' ? (segment?.rules ?? null) : sent.rules;
  const mailProblem = Object.entries(errors).find(([key]) => key.startsWith('design'))?.[1];
  const mailErrors = Object.fromEntries(Object.entries(errors).filter(([key]) => key.startsWith('design')));
  const change = (values: Partial<Draft>, ...clears: string[]) => {
    setDraft((now) => ({ ...now, ...values }));
    setErrors((now) => Object.fromEntries(Object.entries(now).filter(([key]) => !clears.some((path) => key.startsWith(path)))));
  };

  /** Throws when the server refuses. */
  async function store(next: Draft): Promise<Campaign> {
    const result = await adminApi.put<Campaign>(`/email/campaigns/${campaign.id}`, { ...next, name: next.name.trim(), revision: campaign.revision });
    onChange(result);
    setDraft((now) => ({ ...now, ...draftOf(result), rules: who === 'rules' ? result.rules : now.rules }));
    setErrors(result.problems);
    return result;
  }
  async function save(): Promise<Campaign | null> {
    if (who === 'segment' && draft.segment_id === null) {
      setErrors((now) => ({ ...now, segment_id: 'Choose an audience.' }));
      return null;
    }
    setSaving(true);
    try {
      return await store(sent);
    } catch (error) {
      const fields = error instanceof ApiError ? error.fields : {};
      setErrors((now) => ({ ...now, ...fields }));
      toast.error(Object.values(fields)[0] ?? errorMessage(error));
      return null;
    } finally {
      setSaving(false);
    }
  }
  async function saveClick() {
    if (await save()) toast.success('Saved.');
  }
  async function review() {
    if (who === 'rules' && !draft.rules.rules.length) return setErrors((now) => ({ ...now, 'rules.rules': 'Add a condition, or choose “Everybody who agreed to offers”.' }));
    if (when === 'later' && !at) return setErrors((now) => ({ ...now, scheduled_at: 'Choose a day and a time.' }));
    const result = dirty ? await save() : campaign;
    if (!result) return;
    if (Object.keys(result.problems).length) return toast.error(Object.values(result.problems)[0] ?? 'Something is missing.');
    setOpen('send');
  }

  const checks: { ok: boolean; text: string }[] = [
    { ok: !!draft.design.subject.trim(), text: draft.design.subject.trim() ? 'The mail has a subject' : 'The subject is missing' },
    { ok: draft.design.blocks.length > 0 && !mailProblem, text: mailProblem ?? (draft.design.blocks.length ? 'The mail is complete' : 'The mail is empty') },
    { ok: who !== 'segment' || draft.segment_id !== null, text: who === 'segment' && draft.segment_id === null ? 'Choose an audience' : 'The audience is chosen' },
  ];

  return (
    <>
      <PageHeader
        title={campaign.name}
        crumbs={[{ label: 'Campaigns', href: LIST }]}
        badge={<CampaignPill status="draft" />}
        actions={
          mayEdit && (
            <>
              <Button variant="outline" loading={saving && open === null} disabled={!dirty} onClick={() => void saveClick()}>{dirty ? 'Save draft' : 'Saved'}</Button>
              <Dropdown
                align="end"
                label="More"
                trigger={<EllipsisVertical size={18} />}
                triggerClass="flex size-10 items-center justify-center rounded-xl border border-line bg-surface text-ink-900 hover:bg-brand-50"
                items={[
                  { label: 'Duplicate', icon: <Copy size={16} />, disabled: dirty, onSelect: () => void actions.duplicate(campaign.id, (copy) => router.push(`${LIST}/${copy.id}`)) },
                  { label: 'Delete', icon: <Trash2 size={16} />, danger: true, onSelect: () => void actions.remove(campaign, () => router.push(LIST)) },
                ]}
              />
            </>
          )
        }
      />
      {overview && !overview.is_delivering && <ServerNotice className="mb-4" />}
      <MailFormProvider disabled={!mayEdit}>
        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
            <Step number={1} title="The mail">
              <div className="grid grid-cols-[minmax(0,1fr)] gap-5 md:grid-cols-[17rem_minmax(0,1fr)]">
                <button type="button" aria-label={mayEdit ? 'Edit the mail' : 'Look at the mail'} onClick={() => setOpen('mail')} className="block h-72 overflow-hidden rounded-2xl border border-line bg-panel hover:border-brand-500">
                  <Thumbnail design={draft.design} use={USE} />
                </button>
                <div className="grid content-start gap-4">
                  <Field label="Name of the campaign" hint="For you and your team. Readers only meet it in the web address after a click." error={errors.name}>
                    <Input maxLength={120} value={draft.name} disabled={!mayEdit} onChange={(e) => change({ name: e.target.value }, 'name')} />
                  </Field>
                  <div>
                    <p className="text-[13px] font-semibold text-ink-900">Subject</p>
                    <p className="mt-0.5 text-ink-900">{withExamples(draft.design.subject, variables) || <span className="text-rose-ink">No subject yet</span>}</p>
                    {draft.design.preheader && <p className="text-sm text-ink-500">{withExamples(draft.design.preheader, variables)}</p>}
                  </div>
                  {mailProblem && <p role="alert" className="text-[13px] font-medium text-rose-ink">{mailProblem}</p>}
                  <Button className="justify-self-start" icon={<Pencil size={17} />} onClick={() => setOpen('mail')}>{mayEdit ? 'Edit the mail' : 'Look at the mail'}</Button>
                </div>
              </div>
            </Step>

            <Step number={2} title="Who gets it?">
              <fieldset disabled={!mayEdit} className="grid gap-4">
                <RadioCards<Who>
                  legend="Who gets it?"
                  hideLegend
                  className="lg:grid-cols-3"
                  value={who}
                  onChange={(next) => {
                    setWho(next);
                    change({}, 'rules', 'segment_id');
                  }}
                  options={[
                    { value: 'all', title: 'Everybody', description: 'All who agreed to offers' },
                    { value: 'segment', title: 'A saved audience', description: segments.data?.length ? plural(segments.data.length, 'audience') : 'None saved yet' },
                    { value: 'rules', title: 'By conditions', description: 'State, orders, class and more' },
                  ]}
                />
                {who === 'segment' && (
                  <Field label="Audience" error={errors.segment_id}>
                    <SelectBox value={draft.segment_id ?? ''} onChange={(e) => change({ segment_id: Number(e.target.value) || null }, 'segment_id')}>
                      <option value="">{segments.data?.length ? 'Choose an audience' : 'No audience saved yet'}</option>
                      {segments.data?.map((item) => <option key={item.id} value={item.id}>{item.name} ({number(item.count)})</option>)}
                    </SelectBox>
                  </Field>
                )}
                {who === 'rules' && <RulesEditor value={draft.rules} onChange={(rules) => change({ rules }, 'rules')} groups={null} path="rules" errors={errors} empty="Add a condition, for example the state or the number of orders." />}
                {audience && <AudienceCount rules={audience} />}
                {mayEdit && who === 'rules' && draft.rules.rules.length > 0 && <Button size="sm" variant="ghost" className="justify-self-start" icon={<Users size={16} />} onClick={() => setOpen('segment')}>Save these conditions as an audience</Button>}
              </fieldset>
            </Step>

            <Step number={3} title="When?">
              <fieldset disabled={!mayEdit} className="grid gap-4">
                <RadioCards
                  legend="When?"
                  hideLegend
                  className="sm:grid-cols-2"
                  value={when}
                  onChange={(next) => {
                    setWhen(next);
                    change({}, 'scheduled_at');
                  }}
                  options={[
                    { value: 'now', title: 'As soon as I send it', description: 'Sending begins within a minute', icon: <Send size={18} /> },
                    { value: 'later', title: 'At a time I choose', description: 'It leaves by itself', icon: <CalendarClock size={18} /> },
                  ]}
                />
                <div className="grid gap-4 sm:grid-cols-2">
                  {when === 'later' && (
                    <Field label="Day and time" hint="Indian time. Weekday evenings from 5 to 8 pm are often read." error={errors.scheduled_at} required>
                      <DateTimeInput
                        label="Day and time"
                        value={at}
                        onChange={(next) => {
                          setAt(next);
                          change({}, 'scheduled_at');
                        }}
                      />
                    </Field>
                  )}
                  <Field label="Speed" hint="A new mail server should start slowly, so that Gmail and others learn to trust it.">
                    <SelectBox value={draft.per_minute} onChange={(e) => change({ per_minute: Number(e.target.value) })}>
                      {[...new Set([...SPEEDS, draft.per_minute])].sort((a, b) => a - b).map((speed) => <option key={speed} value={speed}>{speed} mails a minute{speed === 60 ? ' (recommended)' : ''}</option>)}
                    </SelectBox>
                  </Field>
                </div>
              </fieldset>
            </Step>
          </div>

          <Card className="xl:sticky xl:top-24">
            <h2 className="text-lg">Ready?</h2>
            <ul className="mt-3 grid gap-2.5 text-sm">
              {checks.map((check) => (
                <li key={check.text} className="flex items-start gap-2">
                  {check.ok ? <CircleCheck size={17} aria-label="Done" className="mt-0.5 shrink-0 text-mint-ink" /> : <TriangleAlert size={17} aria-label="Missing" className="mt-0.5 shrink-0 text-amber-ink" />} {check.text}
                </li>
              ))}
              {campaign.warnings.map((warning) => (
                <li key={`${warning.block} ${warning.message}`} className="flex items-start gap-2 text-amber-ink">
                  <TriangleAlert size={17} aria-label="Hint" className="mt-0.5 shrink-0" /> {warning.message}
                </li>
              ))}
            </ul>
            {mayEdit && <Button className="mt-5 w-full" icon={when === 'now' ? <Send size={17} /> : <CalendarClock size={17} />} loading={saving} disabled={checks.some((check) => !check.ok)} onClick={() => void review()}>{when === 'now' ? 'Check and send' : 'Check and plan'}</Button>}
            <p className="mt-3 text-[13px] text-ink-500">You see a last summary before anything leaves. Send yourself a test first: the button is in the mail editor.</p>
          </Card>
        </div>
      </MailFormProvider>

      {open === 'mail' && (
        <MailStudio
          title={draft.name || 'Campaign'}
          note="Campaign"
          use={USE}
          design={draft.design}
          readOnly={!mayEdit}
          errors={mailErrors}
          backLabel="Back to the campaign"
          onClose={() => setOpen(null)}
          save={{ label: 'Save', done: 'The mail is saved.', run: (design) => store({ ...sent, design }) }}
        />
      )}
      <Modal open={open === 'segment'} onClose={() => setOpen(null)} title="Save as an audience" description="You find it again under “Saved audiences”.">
        <SegmentForm
          segment={null}
          rules={draft.rules}
          onSaved={(next) => {
            segments.reload();
            setWho('segment');
            change({ segment_id: next.id }, 'segment_id', 'rules');
            setOpen(null);
          }}
        />
      </Modal>
      <Modal open={open === 'send'} onClose={() => setOpen(null)} title={when === 'now' ? 'Send this campaign now?' : 'Plan this campaign?'}>
        <SendForm campaign={campaign} at={when === 'later' ? at : null} isDelivering={overview?.is_delivering ?? true} onClose={() => setOpen(null)} onError={(fields) => setErrors((now) => ({ ...now, ...fields }))} onSent={onChange} />
      </Modal>
    </>
  );
}

const Step = ({ number: position, title, children }: { number: number; title: string; children: ReactNode }) => (
  <Card>
    <h2 className="mb-4 flex items-center gap-3 text-lg">
      <span aria-hidden className="flex size-8 items-center justify-center rounded-full bg-brand-600 text-[15px] font-bold text-on-brand">{position}</span> {title}
    </h2>
    {children}
  </Card>
);

interface SendFormProps {
  /** As saved. */
  campaign: Campaign;
  at: string | null;
  isDelivering: boolean;
  onClose: () => void;
  onError: (fields: Record<string, string>) => void;
  onSent: (campaign: Campaign) => void;
}

function SendForm({ campaign, at, isDelivering, onClose, onError, onSent }: SendFormProps) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send() {
    setBusy(true);
    setError(null);
    try {
      const next = await adminApi.post<Campaign>(`/email/campaigns/${campaign.id}/schedule`, at ? { at: toLocalInput(at) } : {});
      toast.success(at ? 'Planned. It leaves by itself.' : 'On its way.');
      onSent(next);
    } catch (failure) {
      const fields = failure instanceof ApiError ? failure.fields : {};
      onError(fields);
      setError(Object.values(fields)[0] ?? errorMessage(failure));
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-4">
      <PlanFacts campaign={campaign} at={at} />
      {!isDelivering && <Alert tone="warning">No mail server is connected: the mails only land in a folder of the shop and reach nobody.</Alert>}
      {error && <Alert tone="error">{error}</Alert>}
      <p className="text-[13px] text-ink-500">Whoever has unsubscribed by then, or has reached the weekly limit, is left out.</p>
      <div className="flex justify-end gap-3">
        <Button variant="outline" onClick={onClose} disabled={busy}>Not yet</Button>
        <Button icon={at ? <CalendarClock size={17} /> : <Send size={17} />} loading={busy} onClick={() => void send()}>{at ? 'Plan it' : 'Send now'}</Button>
      </div>
    </div>
  );
}
