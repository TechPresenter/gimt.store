import { useEffect, useState } from 'react';
import { adminApi } from '@/lib/admin/api';
import { ApiError, errorMessage } from '@/lib/api-client';
import type { AudienceCount, RuleSet } from '@/types/email';

const DELAY = 400;
const UNFINISHED = 'Fill in every condition to see how many people it reaches.';

const isUnfinished = ({ rules }: RuleSet) => rules.some(({ value }) => Array.isArray(value) && !value.length);

/** How many people these conditions reach at this moment, a little after the last change. null: not asked yet. */
export function useAudience(rules: RuleSet | null) {
  const isOpen = rules !== null && isUnfinished(rules);
  const key = rules && !isOpen ? JSON.stringify(rules) : '';
  const [state, setState] = useState<{ key: string; audience: AudienceCount | null; error: string | null }>({ key: '', audience: null, error: null });

  useEffect(() => {
    if (!key) return;
    let isCurrent = true;
    const timer = setTimeout(() => {
      adminApi
        .post<AudienceCount>('/email/audience', { rules: JSON.parse(key) })
        .then((audience) => isCurrent && setState({ key, audience, error: null }))
        .catch((error: unknown) => {
          if (!isCurrent) return;
          setState({ key, audience: null, error: error instanceof ApiError && error.status === 422 ? UNFINISHED : errorMessage(error) });
        });
    }, DELAY);
    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [key]);

  if (isOpen) return { audience: null, error: UNFINISHED, isLoading: false };
  return { audience: state.audience, error: state.error, isLoading: state.key !== key };
}
