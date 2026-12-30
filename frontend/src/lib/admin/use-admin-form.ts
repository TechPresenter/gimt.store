'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type SyntheticEvent } from 'react';
import { useToast } from '@/components/providers/toast';
import { ApiError, errorMessage } from '@/lib/api-client';
import { useUnsavedWarning } from './use-unsaved-warning';

type Plain = Record<string, unknown>;
/** "name" or, for nested objects, "book.isbn13". Lists are edited as a whole. */
export type Path<T> = {
  [K in keyof T & string]: NonNullable<T[K]> extends readonly unknown[] ? K : NonNullable<T[K]> extends object ? K | `${K}.${Path<NonNullable<T[K]>>}` : K;
}[keyof T & string];
export type ValueAt<T, P extends string> = P extends `${infer Head}.${infer Rest}`
  ? Head extends keyof T
    ? ValueAt<NonNullable<T[Head]>, Rest>
    : never
  : P extends keyof T
    ? T[P]
    : never;

const read = (values: unknown, path: string) => path.split('.').reduce<unknown>((value, key) => (value as Plain | null | undefined)?.[key], values);

function write(values: Plain, [key = '', ...rest]: string[], value: unknown): Plain {
  return { ...values, [key]: rest.length ? write((values[key] ?? {}) as Plain, rest, value) : value };
}

/** The API stores an emptied text as null, so both count as the same value. */
const fingerprint = (values: unknown) => JSON.stringify(values, (_, value: unknown) => (value === '' || value === undefined ? null : value));

/** The fields of an edited record that differ from the saved ones. A PUT with only these leaves the work of colleagues alone. */
export function changes<T extends object>(saved: T, values: T): Partial<T> {
  return Object.fromEntries(Object.entries(values).filter(([key, value]) => fingerprint(value) !== fingerprint(saved[key as keyof T]))) as Partial<T>;
}

interface FormOptions<T, R> {
  /** Read once. Render the form after its data has arrived and give it key={id}. */
  initial: T;
  /** Send `changes(saved, values)` for a record that exists. */
  save: (values: T, saved: T) => Promise<R>;
  onSaved?: (result: R) => void;
  /** Toast after saving. */
  savedMessage?: string;
  /** Checks before sending; return only the failing fields. The API's own messages come on top. */
  check?: (values: T) => Record<string, string>;
  /** false = no question when leaving with changes, e.g. for a filter form. */
  warnUnsaved?: boolean;
}

export interface AdminForm<T extends object> {
  values: T;
  /** Field path → message. */
  errors: Record<string, string>;
  /** Message that belongs to no field on screen. */
  error: string | null;
  dirty: boolean;
  saving: boolean;
  get: <P extends Path<T>>(path: P) => ValueAt<T, P>;
  /** With a function, work that took a while builds on what was entered meanwhile. */
  set: <P extends Path<T>>(path: P, value: ValueAt<T, P> | ((current: ValueAt<T, P>) => ValueAt<T, P>)) => void;
  /** Several top-level values at once. */
  patch: (values: Partial<T>) => void;
  submit: (event?: SyntheticEvent) => Promise<void>;
  /** Back to the last saved values, or to new ones. */
  reset: (values?: T) => void;
}

/** State of an admin form: values, what changed, saving, and the field errors of a 422 answer. */
export function useAdminForm<T extends object, R = unknown>(options: FormOptions<T, R>): AdminForm<T> {
  const toast = useToast();
  const [values, setValues] = useState(options.initial);
  const [saved, setSaved] = useState(options.initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const latest = useRef({ options, values, saved });
  useEffect(() => {
    latest.current = { options, values, saved };
  });

  const savedPrint = useMemo(() => fingerprint(saved), [saved]);
  const dirty = useMemo(() => fingerprint(values) !== savedPrint, [values, savedPrint]);
  useUnsavedWarning(dirty && !saving && options.warnUnsaved !== false);

  const clearErrors = useCallback((paths: string[]) => {
    setErrors((current) => {
      const left = Object.entries(current).filter(([name]) => !paths.some((path) => name === path || name.startsWith(`${path}.`)));
      return left.length === Object.keys(current).length ? current : Object.fromEntries(left);
    });
  }, []);

  const set = useCallback(
    (path: string, value: unknown) => {
      setValues((current) => write(current as Plain, path.split('.'), typeof value === 'function' ? value(read(current, path)) : value) as T);
      clearErrors([path]);
    },
    [clearErrors],
  );

  const patch = useCallback(
    (next: Partial<T>) => {
      setValues((current) => ({ ...current, ...next }));
      clearErrors(Object.keys(next));
    },
    [clearErrors],
  );

  const reset = useCallback(
    (next?: T) => {
      const target = next ?? saved;
      setSaved(target);
      setValues(target);
      setErrors({});
      setError(null);
    },
    [saved],
  );

  const showErrors = useCallback((next: Record<string, string>, within: ParentNode) => {
    setErrors(next);
    setTimeout(() => {
      const first = within.querySelector<HTMLElement>('[aria-invalid="true"]');
      if (first) first.focus();
      else setError(Object.values(next).join(' '));
    }, 50);
  }, []);

  const submit = useCallback(
    async (event?: SyntheticEvent) => {
      event?.preventDefault();
      // Another form on the page may still show an error of its own.
      const element = event?.currentTarget instanceof HTMLFormElement ? event.currentTarget : document;
      const { options: now, values: sent, saved: before } = latest.current;
      const problems = now.check?.(sent) ?? {};
      if (Object.keys(problems).length) return showErrors(problems, element);
      setSaving(true);
      setErrors({});
      setError(null);
      try {
        const result = await now.save(sent, before);
        setSaved(sent);
        if (now.savedMessage) toast.success(now.savedMessage);
        now.onSaved?.(result);
      } catch (cause) {
        const message = errorMessage(cause);
        const fields = cause instanceof ApiError ? cause.fields : {};
        if (Object.keys(fields).length) showErrors(fields, element);
        else setError(message);
        if (!Object.values(fields).includes(message)) toast.error(message);
      } finally {
        setSaving(false);
      }
    },
    [showErrors, toast],
  );

  return { values, errors, error, dirty, saving, get: (path) => read(values, path) as never, set: set as AdminForm<T>['set'], patch, submit, reset };
}
