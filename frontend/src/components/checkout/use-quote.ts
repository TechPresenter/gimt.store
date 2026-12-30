'use client';

import { useCallback, useEffect, useState } from 'react';
import type { CheckoutQuote } from '@/types/api';
import { api, ApiError, errorMessage, isAbort } from '@/lib/api-client';

export interface QuoteInput {
  address_id?: number;
  shipping_method?: string;
  payment_method: 'cashfree' | 'cod';
}

/** The live quote for the choices made so far. The previous one stays on screen while a new one loads. Pass null to wait. */
export function useQuote(input: QuoteInput | null) {
  const key = input && JSON.stringify(input);
  const [state, setState] = useState<{ key: string | null; quote: CheckoutQuote | null; error: ApiError | null }>({ key: null, quote: null, error: null });
  const [version, setVersion] = useState(0);
  const current = key && `${key}#${version}`;

  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    api.post<CheckoutQuote>('/checkout/quote', JSON.parse(key), { signal: controller.signal }).then(
      (quote) => setState({ key: `${key}#${version}`, quote, error: null }),
      (error: unknown) => {
        if (isAbort(error)) return;
        setState((s) => ({ ...s, key: `${key}#${version}`, error: error instanceof ApiError ? error : new ApiError(0, 'unknown', errorMessage(error)) }));
      },
    );
    return () => controller.abort();
  }, [key, version]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  /** Asks right now, puts the answer on screen and returns it: for comparing after a refused order. */
  const refresh = useCallback(async () => {
    if (!key) return null;
    const quote = await api.post<CheckoutQuote>('/checkout/quote', JSON.parse(key));
    setState((s) => ({ ...s, quote, error: null }));
    return quote;
  }, [key]);

  return { quote: state.quote, error: state.key === current ? state.error : null, loading: !!current && state.key !== current, reload, refresh };
}
