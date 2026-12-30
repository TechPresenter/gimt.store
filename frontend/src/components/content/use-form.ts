'use client';

import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { track } from '@/lib/analytics';
import { ApiError, errorMessage } from '@/lib/api-client';
import { earlyValues } from '@/lib/use-fields';
import { validate } from '@/lib/validation';

interface FormOptions<T, R> {
  initial: T;
  checks: Partial<Record<keyof T, (value: string) => string | null>>;
  /** `website` is a hidden field that only bots fill in; the API then discards the message. */
  send: (values: T, website: string) => Promise<R>;
  /** Errors of parts that are not in `values`, keyed like the API's: "items.0.qty". */
  extraChecks?: () => Record<string, string>;
  /** Kind of enquiry in the generate_lead event. */
  lead: (values: T) => string;
}

/** State, checks, focus on the first error and sending for the enquiry forms. */
export function useForm<T extends object, R>({ initial, checks, send, extraChecks, lead }: FormOptions<T, R>) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [rejections, setRejections] = useState(0);
  const [ready, setReady] = useState(false);
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<R | null>(null);
  const ref = useRef<HTMLFormElement>(null);

  // Once, on mount.
  useLayoutEffect(() => {
    setValues((v) => ({ ...v, ...earlyValues(ref.current, initial) }));
    setReady(true);
  }, []);

  useEffect(() => {
    if (rejections) ref.current?.querySelector<HTMLElement>('[aria-invalid=true]')?.focus();
  }, [rejections]);

  function reject(found: Record<string, string>, message: string | null) {
    setErrors(found);
    setFailure(message);
    setRejections((n) => n + 1);
  }

  const clearError = (key: string) => setErrors(({ [key]: _, ...rest }) => rest);

  function set<K extends keyof T & string>(key: K, value: T[K]) {
    setValues((v) => ({ ...v, [key]: value }));
    if (errors[key]) clearError(key);
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const website = String(new FormData(event.currentTarget).get('website') ?? '');
    const found = { ...validate(values, checks), ...extraChecks?.() };
    if (Object.keys(found).length) return reject(found, null);
    setPending(true);
    setErrors({});
    setFailure(null);
    try {
      setResult(await send(values, website));
      track('generate_lead', { kind: lead(values) });
    } catch (error) {
      reject(error instanceof ApiError ? error.fields : {}, errorMessage(error));
    } finally {
      setPending(false);
    }
  }

  /** Props of a text control: <Input {...form.field('email')} /> */
  const field = (key: keyof T & string) => ({
    name: key,
    value: String(values[key] ?? ''),
    onChange: (e: { target: { value: string } }) => set(key, e.target.value as T[typeof key]),
  });

  return { ref, ready, values, errors, failure, pending, result, set, field, clearError, onSubmit };
}
