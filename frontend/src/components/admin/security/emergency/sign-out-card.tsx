'use client';

import { LogOut, UserCog, Users, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { PasswordConfirm } from '@/components/admin/kit/password-confirm';
import { useToast } from '@/components/providers/toast';
import { Button } from '@/components/ui/button';
import { adminApi } from '@/lib/admin/api';
import { plural } from '@/lib/format';
import type { EmergencyState } from '@/types/security';

type Who = keyof EmergencyState['signed_in'];

const PEOPLE: { who: Who; label: string; Icon: LucideIcon; devices: (count: number) => string; button: string; question: string; done: string }[] = [
  { who: 'customers', label: 'Customers', Icon: Users, devices: (count) => `${plural(count, 'device')} signed in`, button: 'Sign out customers', question: 'Sign out all customers?', done: 'All customers are signed out' },
  { who: 'staff', label: 'Your team', Icon: UserCog, devices: (count) => `${plural(count, 'other device')} signed in`, button: 'Sign out team', question: 'Sign out your whole team?', done: 'Your team is signed out' },
];

interface SignOutCardProps {
  state: EmergencyState;
  isSuper: boolean;
  onChange: (state: EmergencyState) => void;
}

export function SignOutCard({ state: { signed_in, switches }, isSuper, onChange }: SignOutCardProps) {
  const toast = useToast();
  const [asking, setAsking] = useState(PEOPLE[0]!);
  const [isOpen, setOpen] = useState(false);
  const canReturn = switches.every(({ key, on }) => on || (key !== 'shop_open' && key !== 'sign_in'));
  const text = {
    customers: `They are signed out on every phone and computer at once. ${canReturn ? 'They can sign in again.' : 'They cannot sign in again for now.'}`,
    staff: 'Everybody else is signed out at once, also other Super Admins and your own other devices. Work that is not saved is lost.',
  };
  return (
    <ChartCard title="Sign everybody out" icon={<LogOut />} flush>
      <ul className="divide-y divide-line border-t border-line">
        {PEOPLE.map((one) => (
          <li key={one.who} className="flex items-center gap-3.5 px-5 py-3.5">
            <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-brand-50 text-brand-700">
              <one.Icon size={18} />
            </span>
            <div className="min-w-0 flex-1 leading-snug">
              <h3 className="font-body text-sm font-semibold text-ink-900">{one.label}</h3>
              <p className="text-[13px] text-ink-500">{one.devices(signed_in[one.who])}</p>
            </div>
            <Button
              size="sm"
              variant="outline"
              aria-label={one.button}
              disabled={!isSuper}
              onClick={() => {
                setAsking(one);
                setOpen(true);
              }}
            >
              Sign out
            </Button>
          </li>
        ))}
      </ul>
      <PasswordConfirm
        key={asking.who}
        open={isOpen}
        onClose={() => setOpen(false)}
        title={asking.question}
        text={text[asking.who]}
        confirmLabel={asking.button}
        danger
        run={(password) => adminApi.post<EmergencyState>('/security/emergency/sign-out', { who: asking.who, password })}
        onDone={(state) => {
          onChange(state);
          toast.success(asking.done);
        }}
      />
    </ChartCard>
  );
}
