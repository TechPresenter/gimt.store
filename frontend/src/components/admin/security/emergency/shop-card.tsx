'use client';

import { Banknote, CircleAlert, DoorClosed, ExternalLink, KeyRound, Pencil, ShoppingCart, Store, UserCheck, WalletCards, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { useConfirm } from '@/components/admin/kit/confirm';
import { useToast } from '@/components/providers/toast';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/choice';
import { adminApi } from '@/lib/admin/api';
import { lookAtShop } from '@/lib/admin/look-at-shop';
import { refreshShop } from '@/lib/admin/refresh-shop';
import { useAdmin } from '@/lib/admin/session';
import { errorMessage } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { dateTime } from '@/lib/format';
import type { FeatureCenter } from '@/types/appearance';
import type { EmergencyState, SiteSwitch } from '@/types/security';
import { NoticeForm } from '../../appearance/maintenance';

/** Maintenance mode is this switch the other way round: it is on while the shop is not open. */
const SHOP = 'shop_open';

/** Says what a switch is about, so that it is true whether it is on or off. */
const ROWS: Record<SiteSwitch['key'], { Icon: LucideIcon; text: string }> = {
  shop_open: { Icon: DoorClosed, text: 'While it is on, visitors only see your notice.' },
  buying: { Icon: ShoppingCart, text: 'Cart and checkout' },
  sign_in: { Icon: KeyRound, text: 'For customers with an account' },
  registration: { Icon: UserCheck, text: 'For new customers' },
  online_payment: { Icon: WalletCards, text: 'UPI, cards and net banking' },
  cod: { Icon: Banknote, text: 'Paid when the parcel arrives' },
};

interface ShopCardProps {
  state: EmergencyState;
  isSuper: boolean;
  /** Something was saved: fetches the state again. */
  onChanged: () => Promise<void>;
  onFailed: () => void;
}

/** What visitors can do in the shop right now. The switches are those of Appearance › Website features and work at once. */
export function ShopCard({ state: { switches, notice }, isSuper, onChanged, onFailed }: ShopCardProps) {
  const { refresh } = useAdmin();
  const confirm = useConfirm();
  const toast = useToast();
  const [busy, setBusy] = useState<SiteSwitch['key'] | null>(null);
  const shop = switches.find(({ key }) => key === SHOP);

  async function change({ key, label }: SiteSwitch, on: boolean) {
    setBusy(key);
    try {
      await adminApi.put<FeatureCenter>('/features', { changes: { [key]: { on } }, confirm: on ? [] : [key] });
      const refreshed = refreshShop();
      // The line at the top of every page.
      if (key === SHOP) refresh();
      await onChanged();
      const done = key === SHOP ? (on ? 'The shop is open again.' : 'Maintenance mode is on.') : `“${label}” is ${on ? 'on' : 'off'}.`;
      toast.success((await refreshed) ? done : `${done} The shop follows within a few minutes.`);
    } catch (error) {
      toast.error(errorMessage(error));
      onFailed();
    } finally {
      setBusy(null);
    }
  }

  async function onSwitch(one: SiteSwitch, on: boolean) {
    const isShop = one.key === SHOP;
    const yes =
      on ||
      (await confirm({
        title: isShop ? 'Turn on maintenance mode?' : `Switch off “${one.label}”?`,
        text: (
          <>
            <p>{one.when_off}</p>
            {one.affects && (
              <p className="mt-2 flex items-center gap-1.5 font-semibold text-amber-ink">
                <CircleAlert size={15} aria-hidden className="shrink-0" /> {one.affects}
              </p>
            )}
          </>
        ),
        confirmLabel: isShop ? 'Turn it on' : 'Switch it off',
        danger: true,
      }));
    if (yes) await change(one, on);
  }

  return (
    <ChartCard title="Shop" icon={<Store />} flush>
      {shop && <Maintenance shop={shop} notice={notice} isSuper={isSuper} isBusy={busy === SHOP} disabled={busy !== null} onSwitch={(on) => void onSwitch(shop, on)} onSaved={onChanged} />}
      <ul className="divide-y divide-line border-t border-line">
        {switches
          .filter(({ key }) => key !== SHOP)
          .map((one) => (
            <Row key={one.key} one={one} isBusy={busy === one.key} disabled={busy !== null} onSwitch={(on) => void onSwitch(one, on)} />
          ))}
      </ul>
    </ChartCard>
  );
}

interface RowProps {
  one: SiteSwitch;
  isBusy: boolean;
  disabled: boolean;
  onSwitch: (on: boolean) => void;
}

function Row({ one: { key, label, on, locked, blocked_by }, isBusy, disabled, onSwitch }: RowProps) {
  const { Icon, text } = ROWS[key];
  return (
    <li className={cn('flex items-center gap-3.5 px-5 py-3', isBusy && 'animate-pulse')}>
      <span aria-hidden className={cn('flex size-9 shrink-0 items-center justify-center rounded-[10px]', on && !blocked_by ? 'bg-brand-50 text-brand-700' : 'bg-track text-ink-500')}>
        <Icon size={18} />
      </span>
      <div className="min-w-0 flex-1 leading-snug">
        <h3 className="font-body text-sm font-semibold text-ink-900">{label}</h3>
        <p className="text-[13px] text-ink-500">{text}</p>
        {on && blocked_by && <p className="text-[13px] font-semibold text-amber-ink">Does not work while “{blocked_by}” is off</p>}
      </div>
      <Switch hideLabel label={label} hint={locked} checked={on} disabled={disabled || !!locked} onChange={onSwitch} className="shrink-0 gap-0!" />
    </li>
  );
}

interface MaintenanceProps {
  shop: SiteSwitch;
  notice: EmergencyState['notice'];
  isSuper: boolean;
  isBusy: boolean;
  disabled: boolean;
  /** Of the switch "Shop is open". */
  onSwitch: (on: boolean) => void;
  onSaved: () => Promise<void>;
}

function Maintenance({ shop, notice, isSuper, isBusy, disabled, onSwitch, onSaved }: MaintenanceProps) {
  const toast = useToast();
  const [isEditing, setEditing] = useState(false);
  const { Icon, text } = ROWS[SHOP];
  const isOn = !shop.on;
  return (
    <section aria-label="Maintenance mode" className={cn('grid gap-4 border-t border-line px-5 py-4.5', isOn && 'bg-amber-soft')}>
      <div className={cn('flex items-center gap-3.5', isBusy && 'animate-pulse')}>
        <span aria-hidden className={cn('flex size-11 shrink-0 items-center justify-center rounded-xl', isOn ? 'bg-amber-ink text-white' : 'bg-brand-50 text-brand-700')}>
          <Icon size={22} />
        </span>
        <div className="min-w-0 flex-1 leading-snug">
          <h3 className="font-body text-base font-bold text-ink-950">Maintenance mode</h3>
          <p className="text-[13px] text-ink-600">{text}</p>
        </div>
        <Switch hideLabel label="Maintenance mode" hint={shop.locked} checked={isOn} disabled={disabled || !!shop.locked} onChange={(on) => onSwitch(!on)} className="shrink-0 gap-0!" />
      </div>
      <div className="rounded-xl border border-line bg-surface p-3.5">
        {isEditing ? (
          <NoticeForm
            notice={notice}
            onAnswer={async () => {
              await onSaved();
              setEditing(false);
            }}
            onCancel={() => setEditing(false)}
          />
        ) : (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
            <div className="min-w-0 flex-1 basis-56 text-[13px] leading-snug">
              <p className="text-ink-500">Your notice</p>
              <p className="mt-0.5 text-sm font-semibold break-words text-ink-900">{notice.title}</p>
              {notice.text && <p className="line-clamp-3 break-words text-ink-600">{notice.text}</p>}
              {/* Visitors do not see a time that is over. */}
              {notice.until && Date.parse(notice.until) > Date.now() && <p className="font-semibold text-brand-700">Back by {dateTime(notice.until)}</p>}
            </div>
            <div className="flex flex-wrap gap-2">
              {isSuper && (
                <Button size="sm" variant="outline" icon={<Pencil size={15} />} onClick={() => setEditing(true)}>
                  Edit notice
                </Button>
              )}
              {isOn && (
                <Button size="sm" variant="outline" icon={<ExternalLink size={15} />} onClick={() => lookAtShop().catch((error: unknown) => toast.error(errorMessage(error)))}>
                  Look at the shop
                </Button>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
