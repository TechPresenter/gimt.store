'use client';

import { useMemo } from 'react';
import { adminApi } from '@/lib/admin/api';
import { ApiError } from '@/lib/api-client';
import { useEditor } from '@/lib/admin/design/use-editor';
import { refreshShop } from '@/lib/admin/refresh-shop';
import type { DesignDoc, DesignReplaced, DesignSaved } from '@/types/design';
import { useStudio, type ResetPart } from './studio-ui';

const NOT_SAVED = 'Your last changes could not be saved yet. Please solve this first.';

/** Calls that change the whole draft or the shop. What is on screen is saved first; every new draft can be undone. */
export function useDesignActions() {
  const editor = useEditor();
  const { autosave, setGone } = useStudio();
  return useMemo(() => {
    /** Refused when somebody else has saved in the meantime: the conflict window then asks which draft to keep. */
    const post = async <T>(path: string, body: object): Promise<{ answer: T; sent: DesignDoc }> => {
      if (!(await autosave.save())) throw new ApiError(0, 'not_saved', NOT_SAVED);
      const { doc: sent, save } = editor.state;
      try {
        return { answer: await adminApi.post<T>(path, { ...body, revision: save.revision }), sent };
      } catch (error) {
        if (error instanceof ApiError && error.status === 409) editor.setSave({ phase: 'conflict', message: error.message });
        throw error;
      }
    };
    const load = async (path: string, body: object, label: string) => {
      const { gone, ...draft } = (await post<DesignReplaced>(path, body)).answer;
      editor.replace(draft, label);
      setGone(gone);
    };
    return {
      discard: () => load('/design/discard', {}, 'Discarded all changes'),
      reset: (part: ResetPart) => load('/design/reset', { part }, 'Went back to the original design'),
      importDesign: (design: object) => load('/design/import', { design }, 'Imported a design'),
      restore: (id: number) => load(`/design/versions/${id}/restore`, {}, 'Restored an earlier version'),
      /** False: published, but the shop shows it only after a few minutes. */
      publish: async (note: string): Promise<boolean> => {
        const { answer, sent } = await post<DesignSaved>('/design/publish', { note: note.trim() || null });
        editor.stored(answer, sent);
        return refreshShop();
      },
    };
  }, [editor, autosave, setGone]);
}
