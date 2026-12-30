'use client';

import { useState, type SyntheticEvent } from 'react';
import { useToast } from '@/components/providers/toast';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/overlay';
import { adminApi } from '@/lib/admin/api';
import { errorMessage } from '@/lib/api-client';
import { useStudio, type Dialog } from '../studio-ui';

export function SaveBlockDialog(props: { open: boolean; onClose: () => void }) {
  const { dialog } = useStudio();
  // The content stays while the window fades out.
  const [shown, setShown] = useState<Extract<Dialog, { kind: 'save-block' }> | null>(null);
  if (dialog?.kind === 'save-block' && dialog !== shown) setShown(dialog);
  return (
    <Modal {...props} size="sm" title="Save for reuse" description={shown?.block.kind === 'popup' ? 'You find it again when you make a new popup.' : 'You find it again under “Add section”, on every page.'}>
      {shown && <SaveBlockForm block={shown.block} onClose={props.onClose} />}
    </Modal>
  );
}

function SaveBlockForm({ block, onClose }: { block: Extract<Dialog, { kind: 'save-block' }>['block']; onClose: () => void }) {
  const toast = useToast();
  const [name, setName] = useState(block.name);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: SyntheticEvent) {
    event.preventDefault();
    if (!name.trim()) return setError('Give it a name you will recognise.');
    setBusy(true);
    try {
      await adminApi.post('/design/blocks', { ...block, name: name.trim(), schema: 2 });
      toast.success(`“${name.trim()}” is saved for reuse.`);
      onClose();
    } catch (cause) {
      setError(errorMessage(cause));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate>
      <Field label="Name" error={error} required>
        <Input data-autofocus value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
      </Field>
      <div className="mt-5 flex justify-end gap-3">
        <Button variant="outline" onClick={onClose} disabled={busy}>
          Cancel
        </Button>
        <Button type="submit" loading={busy}>
          Save
        </Button>
      </div>
    </form>
  );
}
