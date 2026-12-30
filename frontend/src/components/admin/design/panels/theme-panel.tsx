'use client';

import { useEditor, useEditorState } from '@/lib/admin/design/use-editor';
import { useBars } from '../../appearance/use-bars';
import { ThemePresets } from '../controls';
import { PanelFrame } from '../panel-frame';

export function ThemePanel() {
  const editor = useEditor();
  const theme = useEditorState((state) => state.doc.theme);
  const { control, dress } = useBars();
  return (
    <PanelFrame title="Theme" text="Start with a ready look and adjust colours, fonts, buttons and animation at the right.">
      <div className="grid gap-3 px-2">
        {control}
        <ThemePresets value={theme} onApply={(next) => editor.apply(dress({ ...editor.state.doc, theme: next }), { label: 'Ready look', view: { target: 'theme' } })} />
      </div>
    </PanelFrame>
  );
}
