'use client';

import { Bot, LockKeyhole, MapPin, Plus, ShieldBan, Trash2 } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { useConfirm } from '@/components/admin/kit/confirm';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { PageHeader } from '@/components/admin/kit/page-header';
import { Loaded } from '@/components/admin/kit/states';
import { TonePill } from '@/components/admin/kit/status-pill';
import { Stacked } from '@/components/admin/ops/shared';
import { useToast } from '@/components/providers/toast';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Switch } from '@/components/ui/choice';
import { EmptyState } from '@/components/ui/empty-state';
import { pagePill } from '@/components/ui/tabs';
import { adminApi } from '@/lib/admin/api';
import { useAdmin } from '@/lib/admin/session';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { dateTime, number } from '@/lib/format';
import type { AddressRule, AddressRules } from '@/types/security';
import { fits } from './range';
import { RulePanel } from './rule-panel';

const PATH = '/security/addresses';
/** The sign-in history leads here with the address to block. */
const ASKED = 'block';

type Start = Pick<AddressRule, 'type' | 'range'>;
interface PanelState {
  open: boolean;
  start: Start;
  key: number;
}

export function AddressPage() {
  const canEdit = useAdmin().can('staff', 'edit');
  const rules = useAdminData<AddressRules>(PATH);
  const asked = useSearchParams().get(ASKED) ?? '';
  const [panel, setPanel] = useState<PanelState>(() => {
    return { open: canEdit && !!asked, start: { type: 'block', range: asked }, key: 0 };
  });
  useEffect(() => {
    const url = new URL(location.href);
    if (!url.searchParams.has(ASKED)) return;
    url.searchParams.delete(ASKED);
    history.replaceState(null, '', url);
  }, []);
  const add = (start: Start) => setPanel(({ key }) => ({ open: true, start, key: key + 1 }));

  return (
    <>
      <PageHeader
        title="IP addresses"
        actions={
          canEdit && (
            <Button icon={<Plus size={17} />} onClick={() => add({ type: 'block', range: '' })}>
              Add a rule
            </Button>
          )
        }
      />
      <Loaded of={rules}>
        {(data) => (
          <div className="grid gap-4">
            <OwnAddress data={data} canEdit={canEdit} onAllow={() => add({ type: 'allow', range: data.own })} onChange={rules.setData} />
            <Rules data={data} canEdit={canEdit} onChange={rules.setData} />
          </div>
        )}
      </Loaded>
      <RulePanel key={panel.key} open={panel.open} start={panel.start} onClose={() => setPanel((current) => ({ ...current, open: false }))} onSaved={rules.setData} />
    </>
  );
}

interface PartProps {
  data: AddressRules;
  canEdit: boolean;
  onChange: (data: AddressRules) => void;
}

/** Rules that let the person in who looks at this page. */
const lettingIn = ({ own, rules }: AddressRules) => rules.filter(({ type, range }) => type === 'allow' && fits(own, range));

function OwnAddress({ data, canEdit, onAllow, onChange }: PartProps & { onAllow: () => void }) {
  const { own, allow_only } = data;
  const confirm = useConfirm();
  const toast = useToast();
  const mine = lettingIn(data);
  const allowed = data.rules.filter(({ type }) => type === 'allow');
  /** All rules that let this person in end by themselves; the last one ends at this time. */
  const ends = mine.length > 0 && mine.every(({ expires_at }) => expires_at) ? mine.map(({ expires_at }) => expires_at ?? '').sort((a, b) => Date.parse(b) - Date.parse(a))[0] : undefined;

  const put = async (on: boolean) => {
    onChange(await adminApi.put<AddressRules>(`${PATH}/allow-only`, { on }));
    toast.success(on ? 'Only allowed addresses can open the panel now' : 'Every address can open the panel again');
  };
  const onSwitch = (on: boolean) =>
    void confirm(
      on
        ? {
            title: 'Let only allowed addresses in?',
            text: (
              <div className="grid gap-3">
                <p>
                  You are at <b className="break-all text-ink-950">{own}</b> and stay in{ends ? ` until ${dateTime(ends)}, when your rule ends` : ''}. Everybody else is shut out of the panel at once, also colleagues who are working now, unless their address is allowed:
                </p>
                <ul className="grid gap-1 text-sm">
                  {allowed.slice(0, 6).map(({ id, range, note }) => (
                    <li key={id} className="break-words">
                      <b className="font-semibold break-all text-ink-950">{range}</b>
                      {note && ` (${note})`}
                    </li>
                  ))}
                  {allowed.length > 6 && <li>and {number(allowed.length - 6)} more</li>}
                </ul>
                <p>Many internet connections get another address from time to time. If yours changes, you are shut out as well, and only the command “php bin/console.php security:open” on the server lets you in again.</p>
              </div>
            ),
            confirmLabel: 'Let only these in',
            danger: true,
            run: () => put(true),
          }
        : { title: 'Let every address in again?', text: 'Everybody with an account can then sign in from anywhere, except from blocked addresses.', confirmLabel: 'Let every address in', run: () => put(false) },
    );

  const isReady = mine.length > 0 || allow_only;
  return (
    <Card className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
        <div className="flex min-w-0 items-center gap-3">
          <MapPin size={20} aria-hidden className="shrink-0 text-accent" />
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <span className="text-[19px] leading-tight font-bold break-all text-ink-950 tabular-nums">{own}</span>
              {mine.length > 0 && <TonePill tone="mint">Allowed</TonePill>}
            </p>
            <p className="text-[13.5px] text-ink-600">Your address now</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <Switch label="Only allowed addresses can open the panel" hint={!isReady && canEdit ? 'Allow your own address first.' : undefined} checked={allow_only} onChange={onSwitch} disabled={!canEdit || !isReady} />
          {!isReady && canEdit && (
            <Button size="sm" variant="outline" onClick={onAllow}>
              Allow my address
            </Button>
          )}
        </div>
      </div>
      {allow_only && ends && <Alert tone="warning">The rule that lets you in ends on {dateTime(ends)}. Add one without an end, or you are shut out then.</Alert>}
    </Card>
  );
}

const SHOWN = [
  { value: 'all', label: 'All', empty: 'No rules yet' },
  { value: 'block', label: 'Blocked', empty: 'No blocked addresses' },
  { value: 'allow', label: 'Allowed', empty: 'No allowed addresses' },
] as const;

function Rules({ data, canEdit, onChange }: PartProps) {
  const confirm = useConfirm();
  const toast = useToast();
  const [shown, setShown] = useState<(typeof SHOWN)[number]['value']>('all');
  const { own, allow_only } = data;
  const mine = lettingIn(data);
  const of = (type: typeof shown) => data.rules.filter((rule) => type === 'all' || rule.type === type);
  const isNeeded = (rule: AddressRule) => allow_only && mine.length === 1 && mine[0]?.id === rule.id;

  const remove = (rule: AddressRule) =>
    void confirm({
      title: `Remove ${rule.range}?`,
      text:
        rule.type === 'block'
          ? `This address can ${rule.is_automatic ? '' : 'order in the shop and '}try to sign in to the panel again.`
          : allow_only
            ? 'Everybody at this address is shut out of the panel at once, unless another rule allows them.'
            : 'It matters again when only allowed addresses can open the panel.',
      confirmLabel: 'Remove rule',
      danger: true,
      run: async () => {
        onChange(await adminApi.del<AddressRules>(`${PATH}/${rule.id}`));
        toast.success('Rule removed');
      },
    });

  const columns: AdminColumn<AddressRule>[] = [
    {
      key: 'range',
      header: 'Address',
      phone: 'title',
      cell: (rule) => (
        <Stacked note={fits(own, rule.range) && 'You are here'}>
          <span className="font-semibold break-all tabular-nums">{rule.range}</span>
        </Stacked>
      ),
    },
    { key: 'type', header: 'Rule', phone: 'aside', cell: ({ type }) => <TonePill tone={type === 'block' ? 'rose' : 'mint'}>{type === 'block' ? 'Blocked' : 'Allowed'}</TonePill> },
    { key: 'note', header: 'Note', cell: ({ note }) => <span className="block max-w-80 break-words">{note ?? <span className="text-ink-500">None</span>}</span> },
    { key: 'until', header: 'Until', className: 'md:whitespace-nowrap', cell: ({ expires_at }) => (expires_at ? dateTime(expires_at) : 'No end') },
    {
      key: 'added',
      header: 'Added',
      className: 'md:whitespace-nowrap',
      cell: ({ is_automatic, added_by, created_at }) => (
        <Stacked note={dateTime(created_at)}>
          {is_automatic ? (
            <span className="inline-flex items-center gap-1.5">
              <Bot size={16} aria-hidden className="text-ink-500" /> Automatic
            </span>
          ) : (
            (added_by ?? 'A former colleague')
          )}
        </Stacked>
      ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (rule) =>
        canEdit &&
        (isNeeded(rule) ? (
          <span className="inline-flex items-center gap-1.5 text-[13px] text-ink-600">
            <LockKeyhole size={15} aria-hidden /> Lets you in
          </span>
        ) : (
          <Button size="sm" variant="outline" icon={<Trash2 size={14} />} aria-label={`Remove the rule for ${rule.range}`} onClick={() => remove(rule)}>
            Remove
          </Button>
        )),
    },
  ];

  return (
    <ChartCard
      title="Rules"
      icon={<ShieldBan />}
      flush
      action={
        <div role="group" aria-label="Which rules" className="flex flex-wrap gap-2">
          {SHOWN.map(({ value, label }) => (
            <button key={value} type="button" aria-pressed={value === shown} onClick={() => setShown(value)} className={pagePill(value === shown)}>
              {label} <span className="ml-1.5 text-xs tabular-nums opacity-75">{number(of(value).length)}</span>
            </button>
          ))}
        </div>
      }
    >
      <div className="border-t border-line">
        <DataTable
          caption="Rules for addresses"
          columns={columns}
          rows={of(shown)}
          rowKey={(rule) => rule.id}
          empty={<EmptyState compact icon={<ShieldBan />} title={SHOWN.find(({ value }) => value === shown)?.empty} text="Addresses you block or allow appear here, and those that are blocked automatically after many failed sign-ins." />}
        />
      </div>
    </ChartCard>
  );
}
