'use client';

import { useCallback } from 'react';
import { useToast } from '@/components/providers/toast';
import type { Target } from '@/lib/admin/design/document';
import { useEditor } from '@/lib/admin/design/use-editor';

/** Deletes a section, popup or page at once and offers to undo it. */
export function useRemove() {
  const editor = useEditor();
  const toast = useToast();
  return useCallback(
    (target: Target) => {
      const name = editor.remove(target);
      const step = editor.state.past.at(-1);
      if (!name) return;
      toast.info(`${name} deleted`, {
        label: 'Undo',
        onClick: () => (editor.state.past.at(-1) === step ? editor.undo() : toast.info('You have changed more since then. Go back with the undo arrow at the top.')),
      });
    },
    [editor, toast],
  );
}
