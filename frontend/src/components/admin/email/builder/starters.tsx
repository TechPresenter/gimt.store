'use client';

import { FilePlus2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { Loaded } from '@/components/admin/kit/states';
import { Modal } from '@/components/ui/overlay';
import { Skeleton } from '@/components/ui/skeleton';
import { copyDesign } from '@/lib/admin/email/design';
import { useAdminData } from '@/lib/admin/use-admin-data';
import type { CampaignStarter, MailDesign, MailUse } from '@/types/email';
import { MailFrame } from './frame';
import { usePreview } from './use-preview';

/** A design to begin with; `starter` is null for one of the own mails. */
export interface Beginning {
  name: string;
  design: MailDesign;
  starter: string | null;
}

interface StarterDialogProps {
  open: boolean;
  onClose: () => void;
  use: MailUse;
  onPick: (beginning: Beginning) => void;
  /** Mails of the same flow that can be copied. */
  own?: { name: string; design: MailDesign }[];
}

export const StarterDialog = ({ open, onClose, ...props }: StarterDialogProps) => (
  <Modal open={open} onClose={onClose} title="Start with a design" description="Pick what comes closest. You can change every word and picture afterwards." size="xl">
    <Starters {...props} />
  </Modal>
);

function Starters({ use, onPick, own = [] }: Omit<StarterDialogProps, 'open' | 'onClose'>) {
  const starters = useAdminData<CampaignStarter[]>('/email/campaign-starters');
  return (
    <Loaded of={starters} skeleton={<Skeleton className="h-96 rounded-xl" />}>
      {(list) => (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {own.map((mail) => <StarterCard key={mail.name} name={mail.name} description="A copy of this mail of the flow" preview={<Thumbnail design={mail.design} use={use} />} onPick={() => onPick({ name: mail.name, design: copyDesign(mail.design), starter: null })} />)}
          {list.map((starter) => <StarterCard key={starter.key} name={starter.name} description={starter.description} preview={<Thumbnail design={starter.design} use={use} />} onPick={() => onPick({ name: starter.name, design: copyDesign(starter.design), starter: starter.key })} />)}
          <StarterCard
            name="Empty mail"
            description="Only the logo and the bottom lines; you add the rest"
            preview={<span className="flex h-full items-center justify-center text-brand-400"><FilePlus2 size={44} strokeWidth={1.5} /></span>}
            onPick={() => onPick({ name: '', design: { subject: '', preheader: '', blocks: [] }, starter: null })}
          />
        </ul>
      )}
    </Loaded>
  );
}

const StarterCard = ({ name, description, preview, onPick }: { name: string; description: string; preview: ReactNode; onPick: () => void }) => (
  <li>
    <button type="button" onClick={onPick} className="group flex w-full flex-col overflow-hidden rounded-2xl border border-line bg-surface text-left transition-colors hover:border-brand-500 focus-visible:border-brand-600">
      <span className="block h-56 w-full overflow-hidden border-b border-line bg-panel">{preview}</span>
      <span className="block px-4 py-3">
        <span className="block font-semibold text-ink-900 group-hover:text-brand-700">{name}</span>
        <span className="block text-[13px] text-ink-500">{description}</span>
      </span>
    </button>
  </li>
);

/** The upper part of a mail, drawn by the server. */
export function Thumbnail({ design, use }: { design: MailDesign; use: MailUse }) {
  const { preview, error } = usePreview({ design, use });
  if (preview) return <MailFrame html={preview.html} title="" isThumbnail className="h-full" />;
  return error ? <span className="flex h-full items-center justify-center p-4 text-center text-[13px] text-ink-500">No picture: {error}</span> : <Skeleton className="h-full rounded-none" />;
}
