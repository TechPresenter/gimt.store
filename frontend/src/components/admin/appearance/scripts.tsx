'use client';

import { ExternalLink, FileCode, History, LockKeyhole, Pencil, Plus, SquareCode, Trash2 } from 'lucide-react';
import { useState, type SyntheticEvent } from 'react';
import { useToast } from '@/components/providers/toast';
import { Alert } from '@/components/ui/alert';
import { Button, IconButton } from '@/components/ui/button';
import { Switch } from '@/components/ui/choice';
import { Field } from '@/components/ui/field';
import { Input, Select, Textarea } from '@/components/ui/input';
import { Modal } from '@/components/ui/overlay';
import { Skeleton } from '@/components/ui/skeleton';
import { adminApi } from '@/lib/admin/api';
import { timeAgo } from '@/lib/admin/dates';
import { refreshShop } from '@/lib/admin/refresh-shop';
import { useAdmin } from '@/lib/admin/session';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { ApiError, errorMessage } from '@/lib/api-client';
import { dateTime } from '@/lib/format';
import type { CustomScript } from '@/types/appearance';
import { Segmented } from '../design/controls/parts';
import { useConfirm } from '../kit/confirm';
import { Loaded } from '../kit/states';
import { Block, WIDE } from './block';
import { CodeEditor } from './code-editor';

const PATH = '/scripts';
type Draft = Omit<CustomScript, 'id' | 'updated_at' | 'updated_by'>;
const BLANK: Draft = { name: '', active: false, kind: 'inline', code: '', place: 'body', consent: 'marketing', show_on: [], hide_on: [], hosts: [] };
const CONSENT = { necessary: 'Always, needed for the shop', analytics: 'After consent to statistics', marketing: 'After consent to marketing' } as const;

const RISK = 'A script can read everything visitors type and change every page. Only use code from services you trust, copied from their own website.';

export function Scripts() {
  const { user } = useAdmin();
  const isAllowed = user.role === 'super_admin';
  return (
    <Block id="scripts" Icon={SquareCode} title="Custom scripts" text="Chat windows, heat maps and other services that give you a piece of code" className={WIDE}>
      {isAllowed ? (
        <List />
      ) : (
        <p className="flex items-start gap-3 rounded-xl bg-soft px-4 py-3.5 text-sm text-ink-600">
          <LockKeyhole size={19} aria-hidden className="mt-0.5 shrink-0 text-brand-600" /> Scripts can read what visitors type, so only a Super Admin may add them. Please ask one if you need this.
        </p>
      )}
    </Block>
  );
}

function List() {
  const toast = useToast();
  const confirm = useConfirm();
  const list = useAdminData<CustomScript[]>(PATH);
  const [editing, setEditing] = useState<CustomScript | Draft | null>(null);
  const [looking, setLooking] = useState<CustomScript | null>(null);

  async function save(script: CustomScript, change: Partial<Draft>, done: string) {
    try {
      await adminApi.put(`${PATH}/${script.id}`, { ...script, ...change });
      list.reload();
      void refreshShop();
      toast.success(done);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }
  async function onSwitch(script: CustomScript, active: boolean) {
    if (active && !(await confirmStart(confirm, script.name))) return;
    await save(script, { active }, active ? `“${script.name}” runs in the shop now.` : `“${script.name}” is off.`);
  }
  async function onDelete({ id, name }: CustomScript) {
    if (!(await confirm({ title: `Delete “${name}”?`, text: 'It stops running for all visitors at once. The code cannot be brought back.', confirmLabel: 'Delete script', danger: true, run: () => adminApi.del(`${PATH}/${id}`) }))) return;
    list.reload();
    void refreshShop();
  }

  return (
    <>
      <Alert tone="warning" title="Code from outside" className="mb-3">
        {RISK} Scripts never run at the checkout, on sign-in pages, in customer accounts or in this panel.
      </Alert>
      <Loaded of={list} skeleton={<Skeleton className="h-28 rounded-xl" />}>
        {(scripts) => (
          <ul className="grid gap-2">
            {scripts.map((script) => (
              <li key={script.id} className="flex items-center gap-3 rounded-xl border border-line py-2 pr-2 pl-3">
                <FileCode size={19} aria-hidden className={script.active ? 'text-mint' : 'text-ink-500'} />
                <span className="min-w-0 flex-1 leading-tight">
                  <span className="block truncate text-sm font-semibold text-ink-900">{script.name}</span>
                  <span className="mt-0.5 block text-xs text-ink-500">
                    {CONSENT[script.consent]}, changed {timeAgo(script.updated_at)}
                    {script.updated_by && ` by ${script.updated_by}`}
                  </span>
                </span>
                <Switch hideLabel label={`${script.name}: runs in the shop`} checked={script.active} onChange={(on) => void onSwitch(script, on)} className="gap-0!" />
                <IconButton size="sm" label={`Earlier versions of ${script.name}`} icon={<History size={16} />} onClick={() => setLooking(script)} />
                <IconButton size="sm" label={`Edit ${script.name}`} icon={<Pencil size={16} />} onClick={() => setEditing(script)} />
                <IconButton size="sm" variant="danger" label={`Delete ${script.name}`} icon={<Trash2 size={16} />} onClick={() => void onDelete(script)} />
              </li>
            ))}
            {!scripts.length && <li className="rounded-xl border-2 border-dashed border-brand-200 px-4 py-6 text-center text-[13px] text-ink-500">No own scripts. For most shops that is just right.</li>}
          </ul>
        )}
      </Loaded>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button size="sm" variant="outline" icon={<Plus size={16} />} onClick={() => setEditing(BLANK)}>
          New script
        </Button>
        <Button size="sm" variant="ghost" icon={<ExternalLink size={15} />} href="/admin/settings/seo">
          Google and Clarity have fields in Settings
        </Button>
        <Button size="sm" variant="ghost" icon={<ExternalLink size={15} />} href="/admin/settings/ecommerce#meta">
          Meta Pixel too
        </Button>
      </div>
      <Modal open={editing !== null} onClose={() => setEditing(null)} size="lg" title={editing && 'id' in editing ? 'Change the script' : 'New script'} description="It is saved right away and is not part of the design draft.">
        {editing && (
          <ScriptForm
            script={editing}
            onSaved={(message) => {
              setEditing(null);
              list.reload();
              void refreshShop();
              toast.success(message);
            }}
          />
        )}
      </Modal>
      <Modal open={looking !== null} onClose={() => setLooking(null)} size="lg" title={`Earlier versions of “${looking?.name ?? ''}”`} description="A version comes back switched off, so that you can look at it before it runs.">
        {looking && (
          <Versions
            script={looking}
            onRestored={() => {
              setLooking(null);
              list.reload();
              void refreshShop();
              toast.success(`“${looking.name}” is back as it was. It is switched off.`);
            }}
          />
        )}
      </Modal>
    </>
  );
}

interface Version {
  id: number;
  saved_at: string;
  saved_by: string | null;
  script: Draft;
}

/** Every saved state of a script, the present one first. */
function Versions({ script, onRestored }: { script: CustomScript; onRestored: () => void }) {
  const toast = useToast();
  const path = `${PATH}/${script.id}/versions`;
  const list = useAdminData<Version[]>(path);
  const [busy, setBusy] = useState<number | null>(null);
  async function bringBack(id: number) {
    setBusy(id);
    try {
      await adminApi.post(`${path}/${id}/restore`);
      onRestored();
    } catch (error) {
      toast.error(errorMessage(error));
      setBusy(null);
    }
  }
  return (
    <Loaded of={list} skeleton={<Skeleton className="h-28 rounded-xl" />}>
      {(versions) => (
        <ol className="grid gap-2">
          {versions.map(({ id, saved_at, saved_by, script: { code, active } }, i) => (
            <li key={id} className="rounded-xl border border-line px-3 py-2.5">
              <div className="flex items-center gap-3">
                <p className="min-w-0 flex-1 leading-tight">
                  <span className="block text-sm font-semibold text-ink-900">{dateTime(saved_at)}</span>
                  <span className="mt-0.5 block text-xs text-ink-500">{[saved_by, active ? 'was running' : 'was off'].filter(Boolean).join(', ')}</span>
                </p>
                {i === 0 ? (
                  <span className="shrink-0 text-xs font-semibold text-mint">In use</span>
                ) : (
                  <Button size="sm" variant="outline" loading={busy === id} disabled={busy !== null} onClick={() => void bringBack(id)}>
                    Bring back
                  </Button>
                )}
              </div>
              <details className="mt-1.5 text-xs">
                <summary className="w-fit cursor-pointer font-semibold text-brand-700">Show the code</summary>
                <pre tabIndex={0} className="mt-1.5 max-h-56 overflow-auto rounded-lg bg-soft p-3 font-mono leading-relaxed whitespace-pre-wrap text-ink-900">{code}</pre>
              </details>
            </li>
          ))}
        </ol>
      )}
    </Loaded>
  );
}

const confirmStart = (confirm: ReturnType<typeof useConfirm>, name: string) =>
  confirm({ title: `Run “${name}” in the shop?`, text: `${RISK} It starts for every visitor who opens a page from now on.`, confirmLabel: 'I trust this code, run it', danger: true });

const lines = (text: string) => text.split(/[\n,]/).map((line) => line.trim()).filter(Boolean);

function ScriptForm({ script, onSaved }: { script: CustomScript | Draft; onSaved: (message: string) => void }) {
  const confirm = useConfirm();
  const [draft, setDraft] = useState<Draft>(script);
  const [showOn, setShowOn] = useState(script.show_on.join('\n'));
  const [hideOn, setHideOn] = useState(script.hide_on.join('\n'));
  const [hosts, setHosts] = useState(script.hosts.join('\n'));
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (change: Partial<Draft>) => setDraft({ ...draft, ...change });
  const problem = (name: string) => error?.fields[name] ?? Object.entries(error?.fields ?? {}).find(([path]) => path.startsWith(`${name}.`))?.[1];

  async function onSubmit(event: SyntheticEvent) {
    event.preventDefault();
    if (draft.active && !script.active && !(await confirmStart(confirm, draft.name || 'this script'))) return;
    const body = { ...draft, show_on: lines(showOn), hide_on: lines(hideOn), hosts: lines(hosts) };
    setBusy(true);
    try {
      if ('id' in script) await adminApi.put(`${PATH}/${script.id}`, body);
      else await adminApi.post(PATH, body);
      onSaved(draft.active ? `“${draft.name}” is saved and runs in the shop.` : `“${draft.name}” is saved. It is still off.`);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause : new ApiError(0, 'unknown', errorMessage(cause)));
      setBusy(false);
    }
  }
  return (
    <form onSubmit={onSubmit} className="grid gap-4.5">
      {error && !Object.keys(error.fields).length && <Alert tone="error">{error.message}</Alert>}
      <Field label="Name" hint="For your list only." error={problem('name')} required>
        <Input data-autofocus value={draft.name} maxLength={80} placeholder="For example: Tawk chat" onChange={(e) => set({ name: e.target.value })} />
      </Field>
      <Field label="What you have">
        <Segmented label="What you have" value={draft.kind} onChange={(kind) => set({ kind, code: '' })} options={[{ value: 'inline', label: 'A piece of code' }, { value: 'file', label: 'The address of a script' }]} />
      </Field>
      {draft.kind === 'inline' ? (
        <div>
          <p className="mb-1.5 text-[13px] font-semibold text-ink-900">Code</p>
          <CodeEditor language="js" rows={9} label="Code" value={draft.code} error={problem('code')} placeholder="Paste the code here, without <script> and </script>" onChange={(code) => set({ code })} />
        </div>
      ) : (
        <Field label="Address" error={problem('code')} required>
          <Input type="url" value={draft.code} placeholder="https://widget.example.com/chat.js" onChange={(e) => set({ code: e.target.value.trim() })} />
        </Field>
      )}
      <div className="grid gap-4.5 sm:grid-cols-2">
        <Field label="It runs" hint="Follows the choice in the cookie window.">
          <Select value={draft.consent} onChange={(e) => set({ consent: e.target.value as Draft['consent'] })} options={Object.entries(CONSENT).map(([value, label]) => ({ value, label }))} />
        </Field>
        <Field label="Place in the page">
          <Select value={draft.place} onChange={(e) => set({ place: e.target.value as Draft['place'] })} options={[{ value: 'body', label: 'At the end (best for speed)' }, { value: 'head', label: 'As early as possible' }]} />
        </Field>
        <Field label="Only on these pages" hint="Beginnings of addresses, one in each line. Empty: everywhere." error={problem('show_on')}>
          <Textarea rows={3} value={showOn} placeholder="/product/" onChange={(e) => setShowOn(e.target.value)} />
        </Field>
        <Field label="Never on these pages" error={problem('hide_on')}>
          <Textarea rows={3} value={hideOn} placeholder="/cart" onChange={(e) => setHideOn(e.target.value)} />
        </Field>
      </div>
      <Field label="Addresses it may talk to" hint="One in each line. The browser blocks everything else, so the service has to be complete. Its instructions often call this “Content Security Policy”." error={problem('hosts')}>
        <Textarea rows={3} value={hosts} placeholder="https://embed.tawk.to" onChange={(e) => setHosts(e.target.value)} />
      </Field>
      <Switch checked={draft.active} onChange={(active) => set({ active })} label="Run it in the shop" hint="Leave it off to save the code first and look at it again." />
      <Button type="submit" loading={busy} className="justify-self-end">
        Save script
      </Button>
    </form>
  );
}
