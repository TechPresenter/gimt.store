'use client';

import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';

type Value = string | boolean;
type KeysOf<T, V> = { [K in keyof T]: T[K] extends V ? K : never }[keyof T] & string;

/** What the visitor typed, chose or ticked in the server's HTML before the form got its scripts; React keeps it on screen but does not report it. */
export function earlyValues<T extends object>(form: HTMLFormElement | null, initial: T): Partial<T> {
  const found: Record<string, Value> = {};
  for (const field of form?.querySelectorAll<HTMLInputElement>('input, select, textarea') ?? []) {
    const kind = typeof initial[field.name as keyof T];
    if (kind === 'boolean') found[field.name] = field.checked;
    // A mobile number shows its country beside the text box, not in it.
    else if (kind === 'string' && (field.type !== 'radio' || field.checked)) found[field.name] = field.dataset.code && field.value ? `${field.dataset.code} ${field.value}` : field.value;
  }
  return found as Partial<T>;
}

/**
 * Values of a form that is on screen before its scripts run. What was typed or ticked until then is taken over.
 * Such a form needs method="post" and a submit button that waits for `ready`: a browser that sends the form itself
 * would otherwise put every field, passwords too, into the address.
 */
export function useFields<T extends Record<string, Value>>(initial: T) {
  const form = useRef<HTMLFormElement>(null);
  const [values, setValues] = useState(initial);
  const [ready, setReady] = useState(false);

  useLayoutEffect(() => {
    setValues((v) => ({ ...v, ...earlyValues(form.current, initial) }));
    setReady(true);
    // Once: afterwards the fields follow the state.
  }, []);

  const set = (name: string, value: Value) => setValues((v) => ({ ...v, [name]: value }));
  /** Props of a text field: <Input {...text('email')} /> */
  const text = (name: KeysOf<T, string>) => ({ name, value: String(values[name]), onChange: (e: { target: { value: string } }) => set(name, e.target.value) });
  /** Props of a tick box: <Checkbox {...tick('remember')} /> */
  const tick = (name: KeysOf<T, boolean>) => ({ name, checked: !!values[name], onChange: (e: { target: { checked: boolean } }) => set(name, e.target.checked) });
  return { form, ready, values, text, tick };
}

/**
 * Moves to the first marked field after a refusal, so that its message is on screen on a phone too.
 * Pass what every refusal creates anew: the found problems and the error of useSubmit.
 */
export function useFocusInvalid(area: RefObject<HTMLElement | null>, ...refusals: unknown[]) {
  useEffect(() => {
    const field = area.current?.querySelector<HTMLElement>('[aria-invalid=true]');
    field?.focus({ preventScroll: true });
    field?.scrollIntoView({ block: 'center' });
  }, refusals);
}
