'use client';

import { CircleCheck, UploadCloud } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useToast } from '@/components/providers/toast';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/overlay';
import { Spinner } from '@/components/ui/spinner';
import { adminApi } from '@/lib/admin/api';
import { describeChanges, type ChangeGroup } from '@/lib/admin/design/changes';
import { pagePath } from '@/lib/admin/design/document';
import { useEditor, useEditorState } from '@/lib/admin/design/use-editor';
import { errorMessage } from '@/lib/api-client';
import type { DesignVersion, DesignVersionDetail } from '@/types/design';
import { useStudio } from '../studio-ui';
import { useDesignActions } from '../use-design-actions';
import { FieldLinks } from './field-links';

const LINES_SHOWN = 5;

export function PublishDialog(props: { open: boolean; onClose: () => void }) {
  return (
    <Modal {...props} size="md" title="Publish your design" description="These changes become visible to every visitor of the shop.">
      <PublishForm onClose={props.onClose} />
    </Modal>
  );
}

type Check = { state: 'busy' } | { state: 'failed'; message: string } | { state: 'ready'; changes: ChangeGroup[] };

function PublishForm({ onClose }: { onClose: () => void }) {
  const editor = useEditor();
  const toast = useToast();
  const { autosave, show } = useStudio();
  const { publish } = useDesignActions();
  const problems = useEditorState((state) => state.save.problems);
  const [check, setCheck] = useState<Check>({ state: 'busy' });
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const paths = Object.keys(problems);

  useEffect(() => {
    let stopped = false;
    async function run(): Promise<Check> {
      if (!(await autosave.save()) || !(await autosave.check())) return { state: 'failed', message: editor.state.save.message ?? 'Your last changes could not be saved.' };
      const live = (await adminApi.get<DesignVersion[]>('/design/versions')).find(({ is_live }) => is_live);
      const published = live && (await adminApi.get<DesignVersionDetail>(`/design/versions/${live.id}`));
      return { state: 'ready', changes: published ? describeChanges(editor.schema, published.doc, editor.state.doc) : [] };
    }
    run()
      .catch((error: unknown): Check => ({ state: 'failed', message: errorMessage(error) }))
      .then((next) => !stopped && setCheck(next));
    return () => {
      stopped = true;
    };
  }, [editor, autosave]);

  async function onPublish() {
    setBusy(true);
    try {
      const isFresh = await publish(note);
      toast.success(isFresh ? 'Published. The shop shows your new design.' : 'Published. The shop shows your new design within a few minutes.', {
        label: 'Open the shop',
        onClick: () => window.open(pagePath(editor.state.doc, editor.state.page), '_blank', 'noopener'),
      });
      onClose();
    } catch (error) {
      setCheck({ state: 'failed', message: errorMessage(error) });
      setBusy(false);
    }
  }

  function jump(target: string, field: string | null) {
    onClose();
    show(target, field);
  }

  if (check.state === 'busy') {
    return (
      <p className="flex items-center justify-center gap-3 py-12 text-sm text-ink-600">
        <Spinner size={20} /> Looking through your changes
      </p>
    );
  }
  return (
    <>
      {check.state === 'failed' && <Alert tone="error">{check.message}</Alert>}
      {paths.length > 0 && (
        <Alert tone="warning" title={`${paths.length === 1 ? 'One thing is' : `${paths.length} things are`} missing before you can publish`} className="mb-4">
          <FieldLinks messages={problems} onOpen={jump} />
        </Alert>
      )}
      {check.state === 'ready' && (
        <>
          {check.changes.length ? (
            <ul aria-label="Changes" className="grid gap-2.5">
              {check.changes.map((group) => (
                <li key={`${group.target ?? 'gone'} ${group.title}`} className="rounded-xl border border-line px-4 py-3">
                  <ChangeCard group={group} onOpen={jump} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="flex items-center gap-2.5 rounded-xl bg-soft px-4 py-3 text-sm text-ink-600">
              <CircleCheck size={18} aria-hidden className="shrink-0 text-mint" /> The draft looks the same as the shop.
            </p>
          )}
          <Field label="Note for the list of versions" hint="Only your team sees it." className="mt-5">
            <Input value={note} maxLength={150} placeholder="For example: Diwali sale" onChange={(e) => setNote(e.target.value)} />
          </Field>
        </>
      )}
      <div className="mt-6 flex justify-end gap-3">
        <Button variant="outline" onClick={onClose} disabled={busy}>
          Not yet
        </Button>
        <Button icon={<UploadCloud size={18} />} loading={busy} disabled={check.state !== 'ready' || paths.length > 0} onClick={onPublish}>
          Publish now
        </Button>
      </div>
    </>
  );
}

function ChangeCard({ group: { title, target, lines }, onOpen }: { group: ChangeGroup; onOpen: (target: string, field: null) => void }) {
  const [isLong, setLong] = useState(false);
  const shown = isLong ? lines : lines.slice(0, LINES_SHOWN);
  return (
    <>
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="min-w-0 truncate text-sm">{title}</h3>
        {target && (
          <button type="button" onClick={() => onOpen(target, null)} className="shrink-0 text-[13px] font-semibold text-brand-700 hover:underline">
            Show
          </button>
        )}
      </div>
      <ul className="mt-1 grid gap-1 text-[13px] text-ink-600">
        {shown.map(({ text, colors }, i) => (
          <li key={`${text} ${i}`} className="flex flex-wrap items-center gap-x-2 break-words">
            <span className="min-w-0">{text}</span>
            {colors && (
              <span className="flex items-center gap-1">
                <Dot color={colors[0]} /> <span aria-label="becomes">→</span> <Dot color={colors[1]} />
              </span>
            )}
          </li>
        ))}
      </ul>
      {lines.length > shown.length && (
        <button type="button" onClick={() => setLong(true)} className="mt-1.5 text-[13px] font-semibold text-brand-700 hover:underline">
          {lines.length - shown.length} more
        </button>
      )}
    </>
  );
}

const Dot = ({ color }: { color: string | null }) => (color ? <span title={color} className="size-4 rounded-full border border-ink-900/15" style={{ background: color }} /> : <span className="text-xs">as designed</span>);
