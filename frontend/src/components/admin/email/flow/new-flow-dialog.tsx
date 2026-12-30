'use client';

import { ArrowLeft } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { Loaded } from '@/components/admin/kit/states';
import { useToast } from '@/components/providers/toast';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/overlay';
import { Skeleton } from '@/components/ui/skeleton';
import { TabList, TabPanel, Tabs } from '@/components/ui/tabs';
import { adminApi } from '@/lib/admin/api';
import { mailIcon } from '@/lib/admin/email/icons';
import { useEmailSchema } from '@/lib/admin/email/schema';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { errorMessage } from '@/lib/api-client';
import type { Flow, FlowPreset, TriggerSchema } from '@/types/email';

export const NewFlowDialog = ({ open, onClose }: { open: boolean; onClose: () => void }) => (
  <Modal open={open} onClose={onClose} title="New flow" description="It starts switched off, so you can build it in peace." size="lg">
    <NewFlow />
  </Modal>
);

function NewFlow() {
  const router = useRouter();
  const toast = useToast();
  const { triggers } = useEmailSchema();
  const presets = useAdminData<FlowPreset[]>('/email/flow-presets');
  const [trigger, setTrigger] = useState<TriggerSchema | null>(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);

  async function create(body: { name: string; trigger: string } | { preset: string }) {
    setBusy(true);
    try {
      router.push(`/admin/email/flows/${(await adminApi.post<Flow>('/email/flows', body)).id}`);
    } catch (error) {
      toast.error(errorMessage(error));
      setBusy(false);
    }
  }

  if (trigger) {
    return (
      <form
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void create({ name: name.trim(), trigger: trigger.key });
        }}
      >
        <Choice icon={trigger.icon} title={trigger.label} text={trigger.description} />
        <Field label="Name of the flow" hint="Only you and your team see it." required>
          <Input data-autofocus autoFocus maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <div className="flex justify-between gap-3">
          <Button variant="ghost" icon={<ArrowLeft size={17} />} onClick={() => setTrigger(null)}>Another start</Button>
          <Button type="submit" loading={busy} disabled={!name.trim()}>Create the flow</Button>
        </div>
      </form>
    );
  }
  return (
    <Tabs defaultValue="own">
      <TabList look="underline" label="Kind of flow" className="mb-4" tabs={[{ value: 'own', label: 'Build my own' }, { value: 'preset', label: 'Ready-made' }]} />
      <TabPanel value="own">
        <p className="mb-3 text-sm">What should start the flow?</p>
        <Choices>
          {triggers.map((item) => (
            <li key={item.key}>
              <Choice
                icon={item.icon}
                title={item.label}
                text={item.description}
                onPick={() => {
                  setTrigger(item);
                  setName(item.label);
                }}
              />
            </li>
          ))}
        </Choices>
      </TabPanel>
      <TabPanel value="preset">
        <p className="mb-3 text-sm">Your list has all of these already. Pick one to get a fresh copy as it came with the shop.</p>
        <Loaded of={presets} skeleton={<Skeleton className="h-72 rounded-xl" />}>
          {(list) => <Choices>{list.map((preset) => <li key={preset.key}><Choice icon={preset.icon} title={preset.name} text={preset.description} disabled={busy} onPick={() => void create({ preset: preset.key })} /></li>)}</Choices>}
        </Loaded>
      </TabPanel>
    </Tabs>
  );
}

const Choices = ({ children }: { children: ReactNode }) => <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">{children}</ul>;

function Choice({ icon, title, text, disabled, onPick }: { icon: string; title: string; text: string; disabled?: boolean; onPick?: () => void }) {
  const Glyph = mailIcon(icon);
  const content = (
    <>
      <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700"><Glyph size={19} /></span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-ink-900">{title}</span>
        <span className="block text-[13px] text-ink-500">{text}</span>
      </span>
    </>
  );
  const look = 'flex h-full w-full items-start gap-3 rounded-xl border border-line p-3 text-left';
  return onPick ? <button type="button" disabled={disabled} onClick={onPick} className={`${look} transition-colors enabled:hover:border-brand-500 enabled:hover:bg-brand-50/50 disabled:opacity-60`}>{content}</button> : <div className={look}>{content}</div>;
}
