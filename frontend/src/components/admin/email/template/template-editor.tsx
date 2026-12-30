'use client';

import { History, RotateCcw } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useConfirm } from '@/components/admin/kit/confirm';
import { Loaded } from '@/components/admin/kit/states';
import { useToast } from '@/components/providers/toast';
import { adminApi } from '@/lib/admin/api';
import { useAdmin } from '@/lib/admin/session';
import { useAdminData } from '@/lib/admin/use-admin-data';
import type { MailTemplate } from '@/types/email';
import { MailStudio } from '../builder/studio';
import { VersionsDialog } from './versions-dialog';

const LIST = '/admin/email/templates';

export function TemplateEditor({ templateKey }: { templateKey: string }) {
  const path = `/email/templates/${templateKey}`;
  const loaded = useAdminData<MailTemplate>(path);
  return <Loaded of={loaded} backHref={LIST}>{(template) => <Editor template={template} path={path} />}</Loaded>;
}

function Editor({ template: start, path }: { template: MailTemplate; path: string }) {
  const router = useRouter();
  const { can } = useAdmin();
  const confirm = useConfirm();
  const toast = useToast();
  const [template, setTemplate] = useState(start);
  // The builder keeps its own copy of the design; a new number starts it again with another one.
  const [round, setRound] = useState(0);
  const [isChoosing, setChoosing] = useState(false);
  const mayEdit = can('marketing', 'edit');

  function replace(next: MailTemplate) {
    setTemplate(next);
    setRound((n) => n + 1);
  }
  const reset = () =>
    confirm({
      title: 'Go back to the original mail?',
      text: 'The next mail uses the design that came with the shop. Your version stays in the list of earlier versions.',
      confirmLabel: 'Use the original',
      danger: true,
      run: async () => {
        replace(await adminApi.del<MailTemplate>(path));
        toast.success('The original mail is in use again.');
      },
    });

  return (
    <>
      <MailStudio
        key={round}
        title={template.label}
        note={`${template.description} · ${template.is_changed ? 'Your version is in use' : 'The original is in use'}`}
        use={{ type: 'template', key: template.key }}
        design={template.design}
        readOnly={!mayEdit}
        backLabel="Back to all shop mails"
        onClose={() => router.push(LIST)}
        save={{ label: 'Save', done: 'Saved. The next mail uses this version.', run: async (design) => setTemplate(await adminApi.put<MailTemplate>(path, { design, revision: template.revision })) }}
        menu={[
          { label: 'Earlier versions', icon: <History size={16} />, onSelect: () => setChoosing(true) },
          ...(mayEdit ? [{ label: 'Back to the original', icon: <RotateCcw size={16} />, disabled: !template.is_changed, onSelect: () => void reset() }] : []),
        ]}
      />
      <VersionsDialog open={isChoosing} onClose={() => setChoosing(false)} template={template} mayEdit={mayEdit} onRestored={replace} />
    </>
  );
}
