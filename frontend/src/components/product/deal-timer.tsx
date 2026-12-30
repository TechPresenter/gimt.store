'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Countdown } from '@/components/ui/countdown';

const FIRST_WAIT = 2_000;
const LONGEST_WAIT = 60_000;

/**
 * Loads the page again when the deal is over, so the normal price shows. As long as the answer still has the deal (a
 * cached page, or a clock here that is ahead of the shop's) it asks again, less and less often.
 */
export function DealTimer({ to }: { to: string }) {
  const router = useRouter();
  const [ended, setEnded] = useState<string | null>(null);

  useEffect(() => {
    if (ended !== to) return;
    let wait = FIRST_WAIT;
    let timer: ReturnType<typeof setTimeout>;
    const refresh = () => {
      router.refresh();
      timer = setTimeout(refresh, wait);
      wait = Math.min(2 * wait, LONGEST_WAIT);
    };
    refresh();
    return () => clearTimeout(timer);
  }, [ended, to, router]);

  return <Countdown to={to} onEnd={() => setEnded(to)} />;
}
