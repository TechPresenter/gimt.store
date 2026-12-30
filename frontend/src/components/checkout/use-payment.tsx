'use client';

import { FlaskConical } from 'lucide-react';
import { useCallback, useRef, useState, type ReactNode } from 'react';
import type { OrderStatus, PaymentStart, PaymentStatus } from '@/types/api';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/overlay';
import { api } from '@/lib/api-client';
import { inr } from '@/lib/format';
import { openCashfree } from './cashfree';

export interface PaymentState {
  status: PaymentStatus;
  order_status: OrderStatus;
}

type Choice = 'success' | 'failed' | null;

export const verifyPayment = (orderNumber: string) => api.post<PaymentState>(`/orders/${orderNumber}/verify-payment`);

/**
 * Takes the customer through one payment. Render `dialog` somewhere on the page.
 * `pay` resolves with what the server says afterwards, or null when the browser is on its way to Cashfree.
 */
export function usePayment(): { pay: (orderNumber: string, start?: PaymentStart) => Promise<PaymentState | null>; dialog: ReactNode } {
  const [test, setTest] = useState({ open: false, orderNumber: '', amount: 0 });
  const answer = useRef<(choice: Choice) => void>(undefined);

  const pay = useCallback(async (orderNumber: string, start?: PaymentStart) => {
    const payment = start ?? (await api.post<PaymentStart>(`/orders/${orderNumber}/pay`));
    if (payment.gateway === 'simulator') {
      const outcome = await new Promise<Choice>((resolve) => {
        answer.current = resolve;
        setTest({ open: true, orderNumber, amount: payment.amount });
      });
      setTest((t) => ({ ...t, open: false }));
      if (outcome) return api.post<PaymentState>(`/orders/${orderNumber}/simulate-payment`, { outcome });
    } else if (await openCashfree(payment)) {
      return null;
    }
    return verifyPayment(orderNumber);
  }, []);

  const choose = (choice: Choice) => answer.current?.(choice);
  const dialog = (
    <Modal
      open={test.open}
      onClose={() => choose(null)}
      title="Test payment"
      size="sm"
      footer={
        <div className="grid gap-3 sm:grid-cols-2">
          <Button variant="outline" onClick={() => choose('failed')}>
            Let it fail
          </Button>
          <Button onClick={() => choose('success')} data-autofocus>
            Pay successfully
          </Button>
        </div>
      }
    >
      <Alert tone="warning" title="No money moves">
        Cashfree is not set up on this computer, so you decide how this payment ends.
      </Alert>
      <p className="mt-5 flex items-center justify-between gap-4 text-ink-900">
        <span className="flex items-center gap-2">
          <FlaskConical size={18} aria-hidden className="text-brand-600" />
          Order {test.orderNumber}
        </span>
        <strong className="text-xl">{inr(test.amount)}</strong>
      </p>
    </Modal>
  );
  return { pay, dialog };
}
