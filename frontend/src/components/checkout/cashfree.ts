import type { PaymentStart } from '@/types/api';

interface CheckoutOutcome {
  /** The customer closed the window, or the payment failed. The server decides what really happened. */
  error?: { message?: string };
  redirect?: boolean;
  paymentDetails?: unknown;
}
interface CashfreeSdk {
  checkout: (options: { paymentSessionId: string; redirectTarget: '_modal' | '_self' }) => Promise<CheckoutOutcome | undefined>;
}
declare global {
  interface Window {
    Cashfree?: (options: { mode: 'sandbox' | 'production' }) => CashfreeSdk;
  }
}

const SDK_URL = 'https://sdk.cashfree.com/js/v3/cashfree.js';
let loading: Promise<void> | null = null;

function loadSdk(): Promise<void> {
  if (window.Cashfree) return Promise.resolve();
  loading ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SDK_URL;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      script.remove();
      loading = null;
      reject(new Error('The payment page could not be loaded.'));
    };
    document.head.append(script);
  });
  return loading;
}

/** Opens Cashfree over this page, or goes to its page when the window cannot open. True = the browser is leaving this page. */
export async function openCashfree({ payment_session_id, mode }: PaymentStart): Promise<boolean> {
  if (!payment_session_id || mode === 'simulator') throw new Error('This payment has no session.');
  await loadSdk();
  if (!window.Cashfree) throw new Error('The payment page could not be loaded.');
  const cashfree = window.Cashfree({ mode });
  try {
    const outcome = await cashfree.checkout({ paymentSessionId: payment_session_id, redirectTarget: '_modal' });
    return !!outcome?.redirect;
  } catch {
    await cashfree.checkout({ paymentSessionId: payment_session_id, redirectTarget: '_self' });
    return true;
  }
}
