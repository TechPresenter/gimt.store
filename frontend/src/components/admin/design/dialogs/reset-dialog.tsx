'use client';

import { useState } from 'react';
import { useToast } from '@/components/providers/toast';
import { Button } from '@/components/ui/button';
import { RadioCards, type RadioOption } from '@/components/ui/choice';
import { Modal } from '@/components/ui/overlay';
import { useEditor } from '@/lib/admin/design/use-editor';
import { errorMessage } from '@/lib/api-client';
import { useStudio, type ResetPart } from '../studio-ui';
import { useDesignActions } from '../use-design-actions';

export const RESET_PARTS: RadioOption<ResetPart>[] = [
  { value: 'theme', title: 'Theme', description: 'Colours, fonts, buttons, cards and animation' },
  { value: 'header', title: 'Header', description: 'Logo, thin bar, icons and menu' },
  { value: 'footer', title: 'Footer', description: 'Promises, columns, payments and small print' },
  { value: 'floating', title: 'Floating elements', description: 'Buttons, bars, and what stays visible while scrolling' },
  { value: 'home', title: 'Homepage', description: 'All sections with their texts and pictures' },
  { value: 'offers', title: 'Offers page', description: 'Title and banners' },
  { value: 'css', title: 'Custom CSS', description: 'Removes all own style rules' },
  { value: 'all', title: 'Everything', description: 'All of the above. Your own pages, popups and Hindi texts stay' },
];

export function ResetDialog(props: { open: boolean; onClose: () => void }) {
  return (
    <Modal {...props} size="sm" title="Back to the original design" description="Only the draft changes. The shop stays as it is until you publish.">
      <ResetForm onClose={props.onClose} />
    </Modal>
  );
}

function ResetForm({ onClose }: { onClose: () => void }) {
  const editor = useEditor();
  const toast = useToast();
  const { dialog } = useStudio();
  const { reset } = useDesignActions();
  const [part, setPart] = useState<ResetPart>(dialog?.kind === 'reset' ? dialog.part : 'all');
  const [busy, setBusy] = useState(false);

  async function onReset() {
    setBusy(true);
    try {
      await reset(part);
      toast.success('The original design is back in the draft.', { label: 'Undo', onClick: () => editor.undo() });
      onClose();
    } catch (error) {
      toast.error(errorMessage(error));
      setBusy(false);
    }
  }

  return (
    <>
      <RadioCards legend="What should go back to the original?" options={RESET_PARTS} value={part} onChange={setPart} className="gap-2!" />
      <div className="mt-5 flex justify-end gap-3">
        <Button variant="outline" onClick={onClose} disabled={busy}>
          Cancel
        </Button>
        <Button variant="danger" onClick={onReset} loading={busy}>
          Put back
        </Button>
      </div>
    </>
  );
}
