import { useConfirm } from '@/components/admin/kit/confirm';
import { useToast } from '@/components/providers/toast';
import { adminApi } from '@/lib/admin/api';
import { errorMessage } from '@/lib/api-client';
import { plural } from '@/lib/format';
import type { Flow } from '@/types/email';

/** What the list and the page of a flow both can do. */
export function useFlowActions() {
  const confirm = useConfirm();
  const toast = useToast();
  return {
    async duplicate(id: number, onDone: (copy: Flow) => void) {
      try {
        const copy = await adminApi.post<Flow>(`/email/flows/${id}/duplicate`);
        toast.success('Duplicated. The copy is switched off.');
        onDone(copy);
      } catch (error) {
        toast.error(errorMessage(error));
      }
    },
    remove: ({ id, name, people_now }: { id: number; name: string; people_now: number }, onDone: () => void) =>
      confirm({
        title: `Delete “${name}”?`,
        text: `Its plan, mails and statistics are gone for good.${people_now ? ` ${plural(people_now, 'person', 'people')} inside get nothing further.` : ''}`,
        confirmLabel: 'Delete the flow',
        danger: true,
        run: async () => {
          await adminApi.del(`/email/flows/${id}`);
          toast.success('The flow was deleted.');
          onDone();
        },
      }),
  };
}
