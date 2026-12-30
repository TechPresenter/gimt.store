'use client';

import { Eye, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { TonePill } from '@/components/admin/kit/status-pill';
import { Loaded } from '@/components/admin/kit/states';
import { useConfirm } from '@/components/admin/kit/confirm';
import { useToast } from '@/components/providers/toast';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/overlay';
import { Skeleton } from '@/components/ui/skeleton';
import { adminApi } from '@/lib/admin/api';
import { useEditor, useEditorState } from '@/lib/admin/design/use-editor';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { errorMessage } from '@/lib/api-client';
import { dateTime } from '@/lib/format';
import type { DesignVersion, DesignVersionDetail } from '@/types/design';
import { useStudio } from '../studio-ui';
import { useDesignActions } from '../use-design-actions';

export function HistoryDialog(props: { open: boolean; onClose: () => void }) {
  return (
    <Drawer {...props} title="Earlier versions" description="Every published design is kept here.">
      <VersionList onDone={props.onClose} />
    </Drawer>
  );
}

/** Published designs with the buttons to look at one or bring it back. `onDone` runs after either. */
export function VersionList({ onDone }: { onDone?: () => void }) {
  const editor = useEditor();
  const toast = useToast();
  const confirm = useConfirm();
  const { view, viewing } = useStudio();
  const { restore } = useDesignActions();
  // Publishing adds a version.
  const publishedAt = useEditorState((state) => state.save.publishedAt);
  const versions = useAdminData<DesignVersion[]>('/design/versions', { at: publishedAt ?? '' });
  const [loading, setLoading] = useState<number | null>(null);

  async function onLook(version: DesignVersion) {
    setLoading(version.id);
    try {
      view(await adminApi.get<DesignVersionDetail>(`/design/versions/${version.id}`));
      onDone?.();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setLoading(null);
    }
  }

  async function onRestore({ id, published_at }: DesignVersion) {
    const yes = await confirm({
      title: 'Bring this version back?',
      text: `Your draft becomes the design of ${dateTime(published_at)}. The shop changes when you publish it. The undo arrow brings your present draft back.`,
      confirmLabel: 'Bring it back',
      run: () => restore(id),
    });
    if (!yes) return;
    view(null);
    onDone?.();
    toast.success('The earlier version is in your draft. Publish it to show it in the shop.', { label: 'Undo', onClick: () => editor.undo() });
  }

  return (
    <Loaded of={versions} skeleton={<Skeleton className="h-60 rounded-xl" />}>
      {(list) =>
        list.length ? (
          <ol className="grid gap-3">
            {list.map((version) => (
              <li key={version.id} className="rounded-xl border border-line p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-sm">{dateTime(version.published_at)}</h3>
                    <p className="mt-0.5 text-[13px] text-ink-500">{version.published_by ?? 'Original design'}</p>
                  </div>
                  {version.is_live && <TonePill tone="mint">In the shop</TonePill>}
                </div>
                {version.note && <p className="mt-2 text-sm break-words text-ink-600">{version.note}</p>}
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" icon={<Eye size={16} />} loading={loading === version.id} disabled={viewing?.id === version.id} onClick={() => onLook(version)}>
                    {viewing?.id === version.id ? 'You are looking at it' : 'Look at it'}
                  </Button>
                  {editor.canEdit && (
                    <Button size="sm" variant="ghost" icon={<RotateCcw size={16} />} onClick={() => onRestore(version)}>
                      Bring back
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-sm text-ink-600">Nothing has been published yet.</p>
        )
      }
    </Loaded>
  );
}
