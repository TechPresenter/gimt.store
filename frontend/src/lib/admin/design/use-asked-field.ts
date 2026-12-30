'use client';

import { useEffect, useState } from 'react';
import type { Target } from './document';
import { useEditorState } from './use-editor';

/** Long enough for a form to open what is around the field. */
const ASKED_MS = 500;

/** The field somebody asked for with editor.select(target, field), for a moment. Forms open what is around it and focus it. */
export function useAskedField(target: Target): string | null {
  const focus = useEditorState((state) => (state.target === target ? state.focus : null));
  const [asked, setAsked] = useState<{ from: typeof focus; path: string | null }>({ from: null, path: null });
  if (focus && focus !== asked.from) setAsked({ from: focus, path: focus.path });
  useEffect(() => {
    if (!asked.path) return;
    const timer = setTimeout(() => setAsked(({ from }) => ({ from, path: null })), ASKED_MS);
    return () => clearTimeout(timer);
  }, [asked]);
  return asked.path;
}
