import { useConfirm } from '@/components/admin/kit/confirm';
import { useToast } from '@/components/providers/toast';
import { adminApi } from '@/lib/admin/api';
import { errorMessage } from '@/lib/api-client';
import type { Campaign } from '@/types/email';

/** What the list and the page of a campaign both can do. */
export function useCampaignActions() {
  const confirm = useConfirm();
  const toast = useToast();
  return {
    async duplicate(id: number, onDone: (copy: Campaign) => void) {
      try {
        const copy = await adminApi.post<Campaign>(`/email/campaigns/${id}/duplicate`);
        toast.success('Duplicated. The copy is a draft.');
        onDone(copy);
      } catch (error) {
        toast.error(errorMessage(error));
      }
    },
    remove: ({ id, name }: { id: number; name: string }, onDone: () => void) =>
      confirm({
        title: `Delete “${name}”?`,
        text: 'Its mail and statistics are gone for good. Mails that were sent stay with their readers.',
        confirmLabel: 'Delete the campaign',
        danger: true,
        run: async () => {
          await adminApi.del(`/email/campaigns/${id}`);
          toast.success('The campaign was deleted.');
          onDone();
        },
      }),
  };
}
