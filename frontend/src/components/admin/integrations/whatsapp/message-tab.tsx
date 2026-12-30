'use client';

import { Pencil, Settings2 } from 'lucide-react';
import { useState } from 'react';
import { usePanel } from '@/components/admin/kit/slide-over';
import { Loaded } from '@/components/admin/kit/states';
import { TonePill } from '@/components/admin/kit/status-pill';
import { useToast } from '@/components/providers/toast';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Switch } from '@/components/ui/choice';
import { adminApi } from '@/lib/admin/api';
import { useAdmin } from '@/lib/admin/session';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { errorMessage } from '@/lib/api-client';
import type { WhatsAppOverview, WhatsAppRule, WhatsAppTemplate } from '@/types/admin';
import { PURPOSES } from './names';
import { RulePanel } from './rule-panel';

const GROUPS = Object.keys(PURPOSES) as WhatsAppRule['purpose'][];

/** One message per event of the shop: which template, which values, on or off. */
export function MessageTab({ overview, onConnect, onChange }: { overview: WhatsAppOverview; onConnect: () => void; onChange: () => void }) {
  const isConnected = overview.connection.source === 'panel';
  const rules = useAdminData<WhatsAppRule[]>('/whatsapp/rules');
  const templates = useAdminData<WhatsAppTemplate[]>(isConnected ? '/whatsapp/templates' : null);
  const panel = usePanel<WhatsAppRule>();

  function saved(rule: WhatsAppRule) {
    if (rules.data) rules.setData(rules.data.map((other) => (other.event === rule.event ? rule : other)));
    onChange();
  }

  return (
    <Loaded of={rules}>
      {(rows) => (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
          {!isConnected ? (
            <Alert
              title="WhatsApp is not connected"
              action={
                <Button size="sm" onClick={onConnect}>
                  Connect
                </Button>
              }
            >
              You can prepare the messages now. They are sent as soon as the connection is switched on.
            </Alert>
          ) : (
            templates.error && <Alert tone="error">{templates.error.message}</Alert>
          )}
          <Alert title="WhatsApp allows only approved templates">Open an event, copy the suggested text and submit it as a template in Snapkio. When it is approved, usually within a day, choose it here and switch the message on.</Alert>
          {GROUPS.map((purpose) => (
            <Card key={purpose} flush>
              <div className="border-b border-line p-4 sm:px-5">
                <h2 className="text-base leading-snug">{PURPOSES[purpose].title}</h2>
                <p className="mt-0.5 text-[13px] text-ink-500">{PURPOSES[purpose].description}</p>
              </div>
              <ul className="divide-y divide-line">
                {rows
                  .filter((rule) => rule.purpose === purpose)
                  .map((rule) => (
                    <RuleRow key={rule.event} rule={rule} onOpen={() => panel.show(rule)} onSaved={saved} />
                  ))}
              </ul>
            </Card>
          ))}
          {panel.item && <RulePanel key={panel.key} open={panel.open} onClose={panel.close} rule={panel.item} isConnected={isConnected} templates={templates.data} onRefresh={templates.reload} onSaved={saved} />}
        </div>
      )}
    </Loaded>
  );
}

function RuleRow({ rule, onOpen, onSaved }: { rule: WhatsAppRule; onOpen: () => void; onSaved: (rule: WhatsAppRule) => void }) {
  const canEdit = useAdmin().can('marketing', 'edit');
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const isReady = rule.template !== '';

  async function toggle(is_active: boolean) {
    setBusy(true);
    try {
      const { template, language, params, delay_hours } = rule;
      onSaved(await adminApi.put<WhatsAppRule>(`/whatsapp/rules/${rule.event}`, { is_active, template, language, params, delay_hours }));
      toast.success(`“${rule.label}” is ${is_active ? 'on' : 'off'}`);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="flex flex-wrap items-center gap-x-5 gap-y-3 p-4 sm:px-5">
      <div className="min-w-0 flex-1 basis-72">
        <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-ink-900">
          {rule.label}
          {rule.is_active ? <TonePill tone="mint">On</TonePill> : <TonePill tone="gray">{isReady ? 'Off' : 'Not set up'}</TonePill>}
        </p>
        <p className="mt-0.5 text-[13px] text-ink-600">{rule.help}</p>
        {isReady && (
          <p className="mt-1 text-[13px] text-ink-500">
            Template <code className="text-ink-900">{rule.template}</code> ({rule.language})
          </p>
        )}
      </div>
      <div className="flex items-center gap-4 max-sm:w-full max-sm:justify-between">
        {canEdit && isReady && <Switch hideLabel label={`Send “${rule.label}”`} checked={rule.is_active} disabled={busy} onChange={(on) => void toggle(on)} />}
        <Button size="sm" variant="outline" icon={isReady ? <Pencil size={15} /> : <Settings2 size={15} />} aria-label={`${canEdit ? (isReady ? 'Edit' : 'Set up') : 'Show'}: ${rule.label}`} onClick={onOpen}>
          {canEdit ? (isReady ? 'Edit' : 'Set up') : 'Show'}
        </Button>
      </div>
    </li>
  );
}
