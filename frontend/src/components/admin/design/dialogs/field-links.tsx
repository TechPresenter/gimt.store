'use client';

import { locate } from '@/lib/admin/design/document';
import { fieldName } from '@/lib/admin/design/fields';
import { useEditor, useEditorState } from '@/lib/admin/design/use-editor';

interface FieldLinksProps {
  /** Sentences by path of the document. */
  messages: Record<string, string>;
  onOpen: (target: string, field: string | null) => void;
}

/** Fields that need a look, each with the reason and the way there. */
export function FieldLinks({ messages, onOpen }: FieldLinksProps) {
  const editor = useEditor();
  const doc = useEditorState((state) => state.doc);
  return (
    <ul className="grid gap-1.5">
      {Object.entries(messages).map(([path, message]) => {
        const { target, field } = locate(doc, path);
        return (
          <li key={path}>
            <button type="button" onClick={() => onOpen(target, field)} className="text-left font-semibold text-brand-700 hover:underline">
              {fieldName(editor, target, field)}
            </button>
            <span className="block text-[13px]">{message}</span>
          </li>
        );
      })}
    </ul>
  );
}
