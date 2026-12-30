'use client';

import { useMemo } from 'react';
import { useToast } from '@/components/providers/toast';
import { locate } from '@/lib/admin/design/document';
import { fieldName } from '@/lib/admin/design/fields';
import { getPath, isSame, joinPath, setPath } from '@/lib/admin/design/paths';
import { useEditor, useEditorState } from '@/lib/admin/design/use-editor';
import { DEFAULT_DOC } from '@/lib/design/defaults';
import { buttonColors } from '@/lib/design/theme';
import type { DesignDoc, FieldSchema } from '@/types/design';
import type { Values } from '../design/controls/schema';
import { fieldsOf, GROUPS, type GroupKey, type SettingsGroup } from './cards';

function shownButton({ theme: { button, colors } }: DesignDoc): DesignDoc['theme']['button'] {
  const { from, to } = buttonColors(button, colors.brand);
  return { ...button, from, to };
}

/** One group of settings in the open draft: its fields, values, problems, and the way to change them or go back to the original. */
export function useGroup(key: GroupKey) {
  const editor = useEditor();
  const toast = useToast();
  const group: SettingsGroup = GROUPS[key];
  const { part, base } = group;
  const doc = useEditorState((state) => state.doc);
  const problems = useEditorState((state) => state.save.problems);
  const refused = useEditorState((state) => state.save.errors);
  const fields = useMemo<FieldSchema[]>(() => fieldsOf(editor.schema, group), [editor.schema, group]);
  const errors = useMemo(
    () =>
      Object.fromEntries(
        Object.entries({ ...problems, ...refused }).flatMap(([path, message]) => {
          const { target, field } = locate(doc, path);
          return target === part ? [[field, message] as const] : [];
        }),
      ),
    [doc, part, problems, refused],
  );

  /** Buttons are shown in the colours they have in the shop, also while they only follow the main colour. */
  const shown = key === 'button' ? shownButton(doc) : null;
  const paths = fields.map((field) => joinPath(part, base, field.key)).filter((path) => getPath(DEFAULT_DOC, path) !== undefined);
  return {
    group,
    fields,
    value: (shown ?? getPath(doc, joinPath(part, base)) ?? {}) as Values,
    errors,
    /** `field` is the path below the part: "topbar.text". */
    change(field: string, next: unknown) {
      const name = field.slice(base.length + 1);
      // With the first colour of its own a button keeps the other one as it was seen.
      const isColor = shown && (name === 'from' || name === 'to');
      editor.change(part, isColor ? base : field, isColor ? { ...shown, [name]: next } : next, fieldName(editor, part, field));
    },
    /** Differs from the original design. */
    isChanged: paths.some((path) => !isSame(getPath(doc, path), getPath(DEFAULT_DOC, path))),
    reset() {
      editor.apply(paths.reduce((next, path) => setPath(next, path, getPath(DEFAULT_DOC, path)), editor.state.doc), { label: `${group.title} as designed` });
      toast.success(`${group.title}: back to the original design.`, { label: 'Undo', onClick: () => editor.undo() });
    },
  };
}
