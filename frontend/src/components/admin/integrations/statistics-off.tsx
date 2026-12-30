import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useAdmin } from '@/lib/admin/session';

/** An id is saved, but the switch for all visitor statistics is off. */
export function StatisticsOff() {
  const canSwitch = useAdmin().can('features');
  return (
    <Alert
      tone="warning"
      action={
        canSwitch && (
          <Button size="sm" variant="outline" href="/admin/appearance/features">
            Open switches
          </Button>
        )
      }
    >
      Google, Meta and Clarity statistics are switched off for the whole shop, so this counts nobody.
    </Alert>
  );
}
