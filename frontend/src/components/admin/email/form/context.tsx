'use client';

import { createContext, use, useMemo, type ReactNode } from 'react';
import { ControlsProvider, type ControlsValue } from '@/components/admin/design/controls/context';
import type { Hex } from '@/types/design';
import type { MailVariable } from '@/types/email';

interface MailFormValue {
  /** What texts and links may contain here; empty: plain texts. */
  variables: MailVariable[];
  disabled: boolean;
  /** The mail belongs to a flow, which can make personal coupons. */
  canMakeCoupons: boolean;
}

const MailFormContext = createContext<MailFormValue>({ variables: [], disabled: false, canMakeCoupons: false });
export const useMailForm = () => use(MailFormContext);

/**
 * The controls of the visual editor also serve mails. Its schema does not exist here, and only controls for shop pages ask
 * for it. The getter is not enumerable, because the developer tools of React read every property they find.
 */
function controlsFor(palette: Hex[], disabled: boolean): ControlsValue {
  const fonts: ControlsValue['fonts'] = { heading: 'poppins', body: 'noto-sans', heading_weight: 700, heading_scale: 100, body_scale: 100, heading_spacing: 0 };
  const value: Omit<ControlsValue, 'schema'> = { palette, disabled, fonts, hi: {}, setHi: () => undefined };
  Object.defineProperty(value, 'schema', {
    get: () => {
      throw new Error('This control belongs to the visual editor.');
    },
  });
  return value as ControlsValue;
}

const NO_VARIABLES: MailVariable[] = [];
const NO_COLORS: Hex[] = [];

export function MailFormProvider({ variables = NO_VARIABLES, disabled = false, canMakeCoupons = false, palette = NO_COLORS, children }: Partial<MailFormValue> & { palette?: Hex[]; children: ReactNode }) {
  const value = useMemo(() => ({ variables, disabled, canMakeCoupons }), [variables, disabled, canMakeCoupons]);
  const controls = useMemo(() => controlsFor(palette, disabled), [palette, disabled]);
  return (
    <MailFormContext value={value}>
      <ControlsProvider value={controls}>{children}</ControlsProvider>
    </MailFormContext>
  );
}
