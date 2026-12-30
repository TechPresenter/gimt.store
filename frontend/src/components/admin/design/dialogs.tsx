'use client';

import { useToast } from '@/components/providers/toast';
import { sectionsOf } from '@/lib/admin/design/document';
import { useEditor, useEditorState } from '@/lib/admin/design/use-editor';
import type { NewSection, SavedBlock, SectionType } from '@/types/design';
import { PopupTemplates, SectionLibrary } from './controls';
import { ConflictDialog } from './dialogs/conflict-dialog';
import { GoneDialog } from './dialogs/gone-dialog';
import { HistoryDialog } from './dialogs/history-dialog';
import { KeysDialog } from './dialogs/keys-dialog';
import { NewPageDialog } from './dialogs/new-page-dialog';
import { PublishDialog } from './dialogs/publish-dialog';
import { ResetDialog } from './dialogs/reset-dialog';
import { SaveBlockDialog } from './dialogs/save-block-dialog';
import { useStudio, type Dialog } from './studio-ui';

/** Every window of the studio. Each stays mounted while it fades out. */
export function Dialogs() {
  const { dialog, close } = useStudio();
  const editor = useEditor();
  const toast = useToast();
  const sections = useEditorState((state) => sectionsOf(state.doc, state.page));
  const props = (kind: Dialog['kind']) => ({ open: dialog?.kind === kind, onClose: () => dialog?.kind === kind && close() });

  function onSection(choice: SectionType | SavedBlock) {
    const section = typeof choice === 'string' ? editor.schema.sections.find(({ type }) => type === choice)?.blank : (choice.data as NewSection);
    const added = section && editor.addSection(section, dialog?.kind === 'library' ? dialog.index : undefined);
    if (!added) toast.error('This section can be on a page only once.');
    close();
  }

  return (
    <>
      <PublishDialog {...props('publish')} />
      <HistoryDialog {...props('history')} />
      <KeysDialog {...props('keys')} />
      <NewPageDialog {...props('new-page')} />
      <ResetDialog {...props('reset')} />
      <SaveBlockDialog {...props('save-block')} />
      <ConflictDialog />
      <GoneDialog />
      <SectionLibrary {...props('library')} usedTypes={sections.map(({ type }) => type)} onPick={onSection} />
      <PopupTemplates
        {...props('new-popup')}
        onPick={(popup) => {
          editor.addPopup(popup);
          close();
        }}
      />
    </>
  );
}
