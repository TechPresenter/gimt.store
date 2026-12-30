'use client';

import { useState } from 'react';
import { useToast } from '@/components/providers/toast';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/overlay';
import { useEditorState } from '@/lib/admin/design/use-editor';
import { errorMessage } from '@/lib/api-client';
import { useStudio } from '../studio-ui';

/** Two people, or two windows, have changed the design at the same time. */
export function ConflictDialog() {
  const { autosave } = useStudio();
  const toast = useToast();
  const { phase } = useEditorState((state) => state.save);
  const [busy, setBusy] = useState<'theirs' | 'mine' | null>(null);

  async function settle(keep: 'theirs' | 'mine') {
    setBusy(keep);
    try {
      await autosave.settle(keep);
      toast.info(keep === 'theirs' ? 'You see the newest version. The undo arrow brings yours back.' : 'Your version is saved. The undo arrow brings the other one back.');
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(null);
    }
  }

  return (
    <Modal open={phase === 'conflict'} onClose={() => undefined} dismissible={false} size="sm" title="The design was changed somewhere else">
      <p className="text-sm text-ink-600">Another window or a colleague has saved a newer design. Which version do you want to go on with? The other one stays one undo step away.</p>
      <div className="mt-5 grid gap-2.5">
        <Button data-autofocus loading={busy === 'theirs'} disabled={!!busy} onClick={() => settle('theirs')}>
          Take the newest version
        </Button>
        <Button variant="outline" loading={busy === 'mine'} disabled={!!busy} onClick={() => settle('mine')}>
          Keep my version
        </Button>
      </div>
    </Modal>
  );
}
