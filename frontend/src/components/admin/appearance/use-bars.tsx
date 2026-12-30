'use client';

import { useState } from 'react';
import { Switch } from '@/components/ui/choice';
import { hasOwnBars, withThemedBars } from '@/lib/admin/appearance/bars';
import { useEditor, useEditorState } from '@/lib/admin/design/use-editor';
import type { DesignDoc } from '@/types/design';

/** Whether a new look also colours the top bar and the footer. The switch is only there while they have colours of their own. */
export function useBars() {
  const { canEdit } = useEditor();
  const hasOwn = useEditorState(({ doc }) => hasOwnBars(doc));
  const [isOn, setOn] = useState(true);
  return {
    control: hasOwn && <Switch checked={isOn} onChange={setOn} disabled={!canEdit} label="A new look also colours the thin bar at the top and the footer" hint="They have colours of their own now. Switched off, they keep them." />,
    dress: (doc: DesignDoc) => (isOn ? withThemedBars(doc) : doc),
  };
}
