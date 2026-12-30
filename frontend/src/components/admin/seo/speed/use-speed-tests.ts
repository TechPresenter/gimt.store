'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useToast } from '@/components/providers/toast';
import { adminApi } from '@/lib/admin/api';
import { errorMessage } from '@/lib/api-client';
import type { SeoSpeedTest, SeoStrategy } from '@/types/seo';

export const LOOK_AGAIN = 3000;
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export interface Order {
  path: string;
  strategy: SeoStrategy;
}
export const orderKey = ({ path, strategy }: Order) => `${strategy}:${path}`;

/** Runs tests one after the other and waits for each. A test takes up to two minutes and goes on when the page is left. */
export function useSpeedTests(onDone: () => void) {
  const toast = useToast();
  const [waiting, setWaiting] = useState<string[]>([]);
  const left = useRef(false);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });
  useEffect(() => {
    left.current = false;
    return () => {
      left.current = true;
    };
  }, []);

  const start = useCallback(
    async (orders: Order[]): Promise<void> => {
      setWaiting(orders.map(orderKey));
      for (const order of orders) {
        try {
          let test = await adminApi.post<SeoSpeedTest>('/seo/speed', order, { quiet: true });
          // The answer comes after the test, often later than the connection lasts: the result is looked up instead.
          let refusal: unknown = null;
          adminApi.post(`/seo/speed/${test.id}/run`, undefined, { quiet: true }).catch((error: unknown) => {
            refusal = error;
          });
          while (!left.current && (test.status === 'queued' || test.status === 'running')) {
            if (refusal && test.status === 'queued') throw refusal;
            await pause(LOOK_AGAIN);
            test = await adminApi.get<SeoSpeedTest>(`/seo/speed/${test.id}`, { quiet: true });
          }
          if (left.current) return;
          if (test.status === 'failed') toast.error(`${order.path}: ${test.message ?? 'The test failed.'}`);
        } catch (error) {
          setWaiting([]);
          toast.error(errorMessage(error));
          return;
        }
        setWaiting((current) => current.filter((key) => key !== orderKey(order)));
        done.current();
      }
    },
    [toast],
  );
  return { waiting, start };
}
