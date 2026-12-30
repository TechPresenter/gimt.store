'use client';

import type { LucideIcon } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import { Form } from '@/components/admin/kit/form';
import { Hint } from '@/components/admin/kit/hint';
import { TonePill } from '@/components/admin/kit/status-pill';
import { Card } from '@/components/ui/card';
import { adminApi } from '@/lib/admin/api';
import { useAdmin } from '@/lib/admin/session';
import { changes, useAdminForm, type AdminForm } from '@/lib/admin/use-admin-form';
import { cn } from '@/lib/cn';
import type { AdminSettings } from '@/types/admin';
import { CardFooter } from './parts';

/** A part other pages lead to, "/admin/settings/orders#invoice". The browser looks for it before the data is there. */
export function Anchor({ id, className, children }: { id: string; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (location.hash === `#${id}`) ref.current?.scrollIntoView();
  }, [id]);
  return (
    <div id={id} ref={ref} className={cn('scroll-mt-20', className)}>
      {children}
    </div>
  );
}

export interface ServiceState {
  tone: 'mint' | 'amber' | 'blue' | 'gray' | 'rose';
  label: string;
}
export const NOT_CONNECTED: ServiceState = { tone: 'gray', label: 'Not connected' };
export const SWITCHED_OFF: ServiceState = { tone: 'gray', label: 'Switched off' };
export const REFUSED: ServiceState = { tone: 'rose', label: 'Needs attention' };
export const WAITING: ServiceState = { tone: 'blue', label: 'Waits for the domain' };

interface ServiceCardProps {
  id: string;
  icon: LucideIcon;
  /** Start and end of the colour of its sign. */
  colors: readonly [from: string, to: string];
  name: string;
  /** What the shop gets from it, in one short line. */
  text: string;
  /** Behind the small “i”. */
  help?: string;
  /** null = not known. */
  state: ServiceState | null;
  children?: ReactNode;
}

/** One outside service with its state and what can be done here. */
export const ServiceCard = ({ id, icon: Icon, colors: [from, to], name, text, help, state, children }: ServiceCardProps) => (
  <Anchor id={id} className="min-w-0">
    <Card className="flex h-full flex-col gap-4">
      <div className="flex items-start gap-3">
        <span aria-hidden className="flex size-11 shrink-0 items-center justify-center rounded-xl text-white shadow-card" style={{ backgroundImage: `linear-gradient(135deg,${from},${to})` }}>
          <Icon size={22} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <div className="flex items-center gap-1.5">
              <h3 className="text-base leading-snug">{name}</h3>
              {help && <Hint label={name} text={help} />}
            </div>
            {state && <TonePill tone={state.tone}>{state.label}</TonePill>}
          </div>
          <p className="mt-0.5 text-[13px] wrap-anywhere text-ink-500">{text}</p>
        </div>
      </div>
      {children}
    </Card>
  </Anchor>
);

export const ServiceTitle = ({ title, help }: { title: string; help?: string }) => (
  <div className="mb-3 flex items-center gap-1.5">
    <h2 className="text-lg leading-snug">{title}</h2>
    {help && <Hint label={title} text={help} />}
  </div>
);

export const ServiceGrid = ({ children, ...title }: { title: string; help?: string; children: ReactNode }) => (
  <section>
    <ServiceTitle {...title} />
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">{children}</div>
  </section>
);

interface SettingsFormOptions<T> {
  /** The settings this form shows; only what was changed is sent. */
  initial: T;
  onSaved?: (settings: AdminSettings) => void;
  /** Last touch before sending. */
  prepare?: (values: T) => T;
  savedMessage?: string;
}

/** A form for some of the store settings. */
export const useSettingsForm = <T extends object>({ initial, onSaved, prepare = (values) => values, savedMessage = 'Settings saved' }: SettingsFormOptions<T>) =>
  useAdminForm<T, AdminSettings>({ initial, onSaved, savedMessage, save: (values, saved) => adminApi.put<AdminSettings>('/settings', changes(saved, prepare(values))) });

/** Fields of a service that saves by itself, for the inside of a ServiceCard. */
export function ServiceForm<T extends object>({ children, extra, ...options }: SettingsFormOptions<T> & { children: (form: AdminForm<T>) => ReactNode; extra?: (form: AdminForm<T>) => ReactNode }) {
  const canEdit = useAdmin().can('settings', 'edit');
  const form = useSettingsForm(options);
  return (
    <Form form={form} className="mt-auto">
      <fieldset disabled={!canEdit} className="grid min-w-0 gap-4">
        {children(form)}
      </fieldset>
      {canEdit && (
        <div className="mt-4">
          <CardFooter form={form}>{extra?.(form)}</CardFooter>
        </div>
      )}
    </Form>
  );
}
