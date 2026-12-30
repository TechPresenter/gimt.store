'use client';

import { CircleAlert, ExternalLink, History, Link2, ListTree, RotateCcw, Search, ShieldAlert, Sparkles, X } from 'lucide-react';
import { useDeferredValue, useMemo, useState, type ReactNode } from 'react';
import { useToast } from '@/components/providers/toast';
import { Button, IconButton } from '@/components/ui/button';
import { Switch } from '@/components/ui/choice';
import { EmptyState } from '@/components/ui/empty-state';
import { Icon } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';
import { Drawer } from '@/components/ui/overlay';
import { Alert } from '@/components/ui/alert';
import { Skeleton } from '@/components/ui/skeleton';
import { SmartLink } from '@/components/ui/smart-link';
import { adminApi } from '@/lib/admin/api';
import { timeAgo } from '@/lib/admin/dates';
import { lookAtShop } from '@/lib/admin/look-at-shop';
import { refreshShop } from '@/lib/admin/refresh-shop';
import { useAdmin } from '@/lib/admin/session';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { errorMessage } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import type { Feature, FeatureCenter, FeatureChange, FeatureGroup } from '@/types/appearance';
import type { DeviceSet } from '@/types/design';
import { DeviceChoice } from '../../design/controls';
import { DEVICE_WORDS } from '../../design/controls/rules';
import { Segmented } from '../../design/controls/parts';
import { useConfirm } from '../../kit/confirm';
import { Loaded } from '../../kit/states';
import { useAppearance } from '../context';
import { EntryLists } from '../entry-lists';
import { Maintenance } from '../maintenance';

type Changes = Record<string, { on?: boolean; devices?: DeviceSet }>;
type Filter = 'all' | 'on' | 'off' | 'critical';

/** Colours of the groups, in their order; white is easy to read on all of them. */
const TONES = [['#6d28d9', '#9333ea'], ['#be185d', '#db2777'], ['#075985', '#0369a1'], ['#065f46', '#047857'], ['#92400e', '#b45309'], ['#86198f', '#c026d3'], ['#3730a3', '#4f46e5'], ['#991b1b', '#dc2626'], ['#115e59', '#0f766e']] as const;
const toneOf = (i: number) => {
  const [from, to] = TONES[i % TONES.length] ?? TONES[0];
  return `linear-gradient(135deg,${from},${to})`;
};

export function FeaturesTab() {
  const state = useAdminData<FeatureCenter>('/features');
  const { refresh } = useAdmin();
  function onAnswer(center: FeatureCenter) {
    state.setData(center);
    // The panel says on every page while the shop is closed.
    refresh();
  }
  return (
    <Loaded of={state} skeleton={<FeaturesSkeleton />}>
      {(center) => <Center center={center} onAnswer={onAnswer} />}
    </Loaded>
  );
}

const FeaturesSkeleton = () => (
  <div role="status" aria-label="Loading" className="grid gap-4">
    <Skeleton className="h-28 rounded-2xl" />
    <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
      {Array.from({ length: 6 }, (_, i) => (
        <Skeleton key={i} className="h-72 rounded-2xl" />
      ))}
    </div>
  </div>
);

function Center({ center, onAnswer }: { center: FeatureCenter; onAnswer: (center: FeatureCenter) => void }) {
  const toast = useToast();
  const confirm = useConfirm();
  const { openTab } = useAppearance();
  const { user } = useAdmin();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set());
  const [isHistoryOpen, setHistoryOpen] = useState(false);
  const text = useDeferredValue(query.trim().toLowerCase());
  const all = useMemo(() => center.groups.flatMap(({ features }) => features), [center]);
  const byKey = useMemo(() => new Map(all.map((feature) => [feature.key, feature])), [all]);
  const count = all.filter(({ on }) => on).length;

  const isShown = (feature: Feature) =>
    (filter === 'all' || (filter === 'critical' ? feature.critical : feature.on === (filter === 'on'))) &&
    text.split(/\s+/).every((word) => `${feature.label} ${feature.when_off}`.toLowerCase().includes(word));
  const groups = center.groups.map((group, i) => ({ group, tone: toneOf(i), features: group.features.filter(isShown) })).filter(({ features }) => features.length);

  async function send(changes: Changes, confirmed: string[], done: string) {
    setPending(new Set(Object.keys(changes)));
    try {
      onAnswer(await adminApi.put<FeatureCenter>('/features', { changes, confirm: confirmed }));
      const isFresh = await refreshShop();
      toast.success(isFresh ? done : `${done} The shop follows within a few minutes.`);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setPending(new Set());
    }
  }

  /** What stops working together with a feature. */
  const dependents = (keys: string[]) => all.filter(({ key, on, requires }) => on && !keys.includes(key) && requires.some((needed) => keys.includes(needed)));

  /** Asks before something critical goes off, or something that others need. */
  async function mayGoOff(features: Feature[], title: string, confirmLabel: string): Promise<boolean> {
    const others = dependents(features.map(({ key }) => key));
    if (!others.length && !features.some(({ critical }) => critical)) return true;
    return confirm({ title, text: <Consequences features={features} others={others} />, confirmLabel, danger: true });
  }

  async function onSwitch(feature: Feature, on: boolean) {
    if (!on && !(await mayGoOff([feature], `Switch off “${feature.label}”?`, 'Switch it off'))) return;
    await send({ [feature.key]: { on } }, on ? [] : [feature.key], `“${feature.label}” is ${on ? 'on' : 'off'}.`);
  }

  async function onPreset({ label, description, changes }: FeatureCenter['presets'][number]) {
    const real = Object.entries(changes).filter(([key, on]) => byKey.get(key) && byKey.get(key)?.on !== on && !byKey.get(key)?.locked);
    if (!real.length) return toast.info(`Nothing to change for “${label}”.`);
    const pick = (wanted: boolean) => real.filter(([, on]) => on === wanted).flatMap(([key]) => byKey.get(key) ?? []);
    const [on, off] = [pick(true), pick(false)];
    const yes = await confirm({
      title: `Use “${label}”?`,
      text: (
        <>
          <p>{description} It works at once.</p>
          {on.length > 0 && <Names title="Switched on" features={on} />}
          {off.length > 0 && <Consequences features={off} others={dependents(off.map(({ key }) => key))} />}
        </>
      ),
      confirmLabel: `Change ${real.length} ${real.length === 1 ? 'switch' : 'switches'}`,
      danger: off.some(({ critical }) => critical),
    });
    if (yes) await send(Object.fromEntries(real.map(([key, value]) => [key, { on: value }])), off.map(({ key }) => key), `The shop is set up as “${label}”.`);
  }

  const shop = byKey.get('shop_open');
  return (
    <>
      {shop && !shop.on && (
        <Alert tone="error" title="The shop is closed" className="mb-3">
          <span className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <span className="min-w-0 flex-1 basis-60">Visitors only see your notice. You and your team can still look at everything.</span>
            {!shop.locked && center.can_edit && (
              <Button size="sm" disabled={pending.size > 0} onClick={() => void onSwitch(shop, true)}>
                Open the shop again
              </Button>
            )}
            <Button size="sm" variant="outline" icon={<ExternalLink size={15} />} onClick={() => lookAtShop().catch((error: unknown) => toast.error(errorMessage(error)))}>
              Look at the shop
            </Button>
          </span>
        </Alert>
      )}
      <section aria-label="Overview" className="relative overflow-hidden rounded-2xl bg-linear-120 from-[#7f1d1d] via-[#be123c] to-[#7c3aed] p-4 text-white shadow-card sm:p-5">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <div className="min-w-0 flex-1 basis-64">
            <h2 className="text-lg leading-tight text-white">
              {count} of {all.length} functions are on
            </h2>
            <p className="mt-1 max-w-xl text-sm text-white/90">A switch works at once for every visitor, without publishing. What is off disappears from pages, menus and e-mails. Open orders stay safe, and switching on again brings everything back.</p>
          </div>
          <Button variant="white" size="sm" icon={<History size={16} />} onClick={() => setHistoryOpen(true)}>
            What was changed
          </Button>
        </div>
        {center.presets.length > 0 && center.can_edit && (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="flex items-center gap-1.5 text-[13px] font-semibold text-white">
              <Sparkles size={15} aria-hidden /> Set up for
            </span>
            {center.presets.map((preset) => (
              <button key={preset.key} type="button" title={preset.description} disabled={pending.size > 0} onClick={() => void onPreset(preset)} className="min-h-8 rounded-full bg-white/15 px-3.5 text-[13px] font-semibold text-white inset-ring inset-ring-white/30 transition-colors hover:bg-surface hover:text-[#7f1d1d] disabled:opacity-60">
                {preset.label}
              </button>
            ))}
          </div>
        )}
      </section>

      <div className="my-3 flex flex-wrap items-center gap-2.5">
        <div className="min-w-0 flex-1 basis-60">
          <Input
            type="text"
            aria-label="Find a function"
            placeholder="Find a function: reviews, coupons, blog…"
            value={query}
            leading={<Search size={18} />}
            trailing={query && <IconButton size="sm" label="Clear the search" icon={<X size={16} />} onClick={() => setQuery('')} />}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <Segmented
          label="Show"
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: `All ${all.length}` },
            { value: 'on', label: `On ${count}` },
            { value: 'off', label: `Off ${all.length - count}` },
            { value: 'critical', label: 'Important' },
          ]}
          className="w-full sm:w-auto"
        />
      </div>

      {groups.length ? (
        <div className="gap-4 md:columns-2 2xl:columns-3">
          {groups.map(({ group, tone, features }) => (
            <Group key={group.key} group={group} tone={tone}>
              {features.map((feature) => (
                <Row
                  key={feature.key}
                  feature={feature}
                  missing={feature.requires.flatMap((key) => (byKey.get(key)?.on === false ? [byKey.get(key)?.label ?? key] : []))}
                  busy={pending.has(feature.key)}
                  disabled={!center.can_edit || pending.size > 0}
                  onSwitch={(on) => void onSwitch(feature, on)}
                  onDevices={(devices) => void send({ [feature.key]: { devices } }, [], `“${feature.label}” has its new devices.`)}
                />
              ))}
            </Group>
          ))}
        </div>
      ) : (
        <EmptyState icon={<Search />} title="No function fits" text="Try another word, or show all of them." action={<Button variant="outline" onClick={() => { setQuery(''); setFilter('all'); }}>Show all</Button>} />
      )}

      {user.role === 'super_admin' && <Maintenance key={JSON.stringify(center.maintenance)} notice={center.maintenance} onAnswer={onAnswer} />}

      <section className="mt-6">
        <div className="flex items-center gap-3">
          <span aria-hidden className="flex size-10 items-center justify-center rounded-xl text-white" style={{ backgroundImage: toneOf(2) }}>
            <ListTree size={20} />
          </span>
          <div>
            <h2 className="text-base leading-tight">Single entries</h2>
            <p className="text-[13px] text-ink-500">Categories, collections, menu entries, sections and popups with the same switch as in their own editors</p>
          </div>
        </div>
        <EntryLists onOpen={openTab} />
      </section>

      <Drawer open={isHistoryOpen} onClose={() => setHistoryOpen(false)} title="What was changed" description="Every change of a switch, the newest first">
        <Changelog
          canEdit={center.can_edit}
          mayGoOff={(keys) => {
            const off = keys.flatMap((key) => byKey.get(key) ?? []);
            return mayGoOff(off, off.length === 1 ? `Switch off “${off[0]?.label}” again?` : 'Undo this change?', 'Undo it');
          }}
          onUndone={onAnswer}
        />
      </Drawer>
    </>
  );
}

const Names = ({ title, features }: { title: string; features: Feature[] }) => (
  <p className="mt-2">
    <strong className="text-ink-900">{title}:</strong> {features.map(({ label }) => label).join(', ')}
  </p>
);

/** In one sentence each: what happens, and to whom. */
function Consequences({ features, others }: { features: Feature[]; others: Feature[] }) {
  return (
    <div className="mt-2 grid gap-2">
      <ul className="grid gap-2">
        {features.map(({ key, label, when_off, affects }) => (
          <li key={key}>
            {features.length > 1 && <strong className="text-ink-900">{label}: </strong>}
            {when_off}
            {affects && <span className="mt-1 flex items-center gap-1.5 font-semibold text-amber-ink"><CircleAlert size={15} aria-hidden /> {affects}</span>}
          </li>
        ))}
      </ul>
      {others.length > 0 && <Names title="Stops working with it" features={others} />}
    </div>
  );
}

function Group({ group, tone, children }: { group: FeatureGroup; tone: string; children: ReactNode }) {
  const on = group.features.filter((feature) => feature.on).length;
  return (
    <section aria-label={group.label} className="mb-4 break-inside-avoid overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
      <div className="flex items-center gap-3 px-4 py-3 text-white" style={{ backgroundImage: tone }}>
        <Icon name={group.icon} size={21} />
        <h3 className="min-w-0 flex-1 truncate text-[15px] text-white">{group.label}</h3>
        <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-semibold tabular-nums">
          {on} of {group.features.length} on
        </span>
      </div>
      <ul className="divide-y divide-line">{children}</ul>
    </section>
  );
}

interface RowProps {
  feature: Feature;
  /** Functions it needs that are off. */
  missing: string[];
  busy: boolean;
  disabled: boolean;
  onSwitch: (on: boolean) => void;
  onDevices: (devices: DeviceSet) => void;
}

function Row({ feature: { key, label, when_off, icon, on, devices, critical, managed_in, locked, changed_at, changed_by }, missing, busy, disabled, onSwitch, onDevices }: RowProps) {
  const changed = changed_at && `Changed ${timeAgo(changed_at)}${changed_by ? ` by ${changed_by}` : ''}`;
  return (
    <li id={`feature-${key}`} tabIndex={-1} data-feature={key} className={cn('flex gap-3 px-4 py-3 outline-none transition-colors', !on && 'bg-soft', busy && 'animate-pulse')}>
      <span aria-hidden className={cn('mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg', on ? 'bg-brand-50 text-brand-700' : 'bg-line text-ink-500')}>
        <Icon name={icon} size={17} />
      </span>
      <div className="min-w-0 flex-1">
        <h4 className="flex flex-wrap items-center gap-x-1.5 text-[13.5px] leading-snug" title={changed ?? undefined}>
          {label}
          {critical && (
            <span title="Important: asks before it is switched off">
              <ShieldAlert size={14} aria-label="Asks before it is switched off" className="text-amber-ink" />
            </span>
          )}
        </h4>
        <p className="mt-0.5 text-xs leading-snug text-ink-500">
          <span className="font-semibold">{on ? 'If off: ' : 'Off now: '}</span>
          {when_off}
        </p>
        {on && missing.length > 0 && <p className="mt-1 text-xs font-semibold text-amber-ink">Waits for {missing.join(' and ')}</p>}
        {locked && <p className="mt-1 text-xs text-ink-500">{locked}</p>}
        {managed_in && (
          <SmartLink href={managed_in.href} className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline">
            <Link2 size={13} aria-hidden /> {managed_in.label}
          </SmartLink>
        )}
        {devices && on && (
          <div className="mt-1.5 -ml-1.5">
            <DeviceChoice compact label={`${label}: devices`} value={devices} disabled={disabled || !!locked} onChange={(next) => onDevices(next as DeviceSet)} />
          </div>
        )}
      </div>
      <Switch hideLabel label={label} checked={on} disabled={disabled || !!locked} onChange={onSwitch} className="shrink-0 gap-0!" />
    </li>
  );
}

interface ChangelogProps {
  canEdit: boolean;
  /** Asks, when it matters that these go off. */
  mayGoOff: (keys: string[]) => Promise<boolean>;
  onUndone: (center: FeatureCenter) => void;
}

function Changelog({ canEdit, mayGoOff, onUndone }: ChangelogProps) {
  const toast = useToast();
  const list = useAdminData<FeatureChange[]>('/features/history');
  const [busy, setBusy] = useState<number | null>(null);

  async function undo({ id, changes }: FeatureChange) {
    const off = changes.flatMap(({ key, from, to }) => (to && !from ? [key] : []));
    if (!(await mayGoOff(off))) return;
    setBusy(id);
    try {
      onUndone(await adminApi.post<FeatureCenter>(`/features/history/${id}/undo`, { confirm: off }));
      void refreshShop();
      toast.success('The switches are as before.');
      list.reload();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(null);
    }
  }
  return (
    <Loaded of={list} skeleton={<Skeleton className="h-60 rounded-xl" />}>
      {(entries) =>
        entries.length ? (
          <ol className="grid gap-3">
            {entries.map((entry) => (
              <li key={entry.id} className="rounded-xl border border-line p-3.5">
                <ul className="grid gap-1 text-sm">
                  {entry.changes.map(({ key, label, to, devices }) => (
                    <li key={key} className="flex items-center gap-2">
                      <span className={cn('w-9 shrink-0 rounded-full py-0.5 text-center text-xs font-bold', to ? 'bg-mint-soft text-mint-ink' : 'bg-rose-soft text-rose-ink')}>{to ? 'On' : 'Off'}</span>
                      <span className="min-w-0 font-medium text-ink-900">
                        {label}
                        {devices && <span className="font-normal text-ink-500"> {DEVICE_WORDS[devices.to]}</span>}
                      </span>
                    </li>
                  ))}
                </ul>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <p className="text-xs text-ink-500">{[timeAgo(entry.changed_at), entry.changed_by].filter(Boolean).join(', ')}</p>
                  {entry.can_undo && canEdit && (
                    <Button size="sm" variant="ghost" icon={<RotateCcw size={15} />} loading={busy === entry.id} onClick={() => void undo(entry)}>
                      Undo
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-sm text-ink-600">Nobody has changed a switch yet.</p>
        )
      }
    </Loaded>
  );
}
