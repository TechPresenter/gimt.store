import { useEffect, useState } from 'react';
import { adminApi } from '@/lib/admin/api';
import { ApiError, errorMessage } from '@/lib/api-client';
import type { BrandLook, MailDesign, MailPreview, MailUse } from '@/types/email';

const DELAY = 300;

interface Input {
  design: MailDesign;
  use: MailUse;
  look?: BrandLook;
  /** Customer whose data is shown. */
  email?: string;
  /** Ids of blocks and columns in the HTML, for the editor. */
  marks?: boolean;
}

interface State {
  key: string;
  preview: MailPreview | null;
  error: string | null;
}

/** The mail as the server would send it, a moment after the last change. The old picture stays until the new one is there. */
export function usePreview(input: Input | null) {
  const key = input ? JSON.stringify(input) : '';
  const [state, setState] = useState<State>({ key: '', preview: null, error: null });
  const [attempt, setAttempt] = useState(0);
  const isFirst = state.preview === null;

  useEffect(() => {
    if (!key) return;
    let isCurrent = true;
    const timer = setTimeout(() => {
      adminApi
        .post<MailPreview>('/email/preview', JSON.parse(key))
        .then((preview) => isCurrent && setState({ key, preview, error: null }))
        .catch((error: unknown) => {
          const fields = error instanceof ApiError ? Object.values(error.fields) : [];
          if (isCurrent) setState((before) => ({ ...before, key, error: fields.length ? [...new Set(fields)].join(' ') : errorMessage(error) }));
        });
    }, isFirst ? 0 : DELAY);
    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [key, attempt, isFirst]);

  return { preview: state.preview, error: state.error, isLoading: state.key !== key, retry: () => setAttempt((n) => n + 1) };
}
