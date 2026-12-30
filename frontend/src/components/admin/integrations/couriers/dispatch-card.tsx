import { MapPin } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { useAdmin } from '@/lib/admin/session';
import { readablePhone } from '@/lib/phone';
import type { CourierPartners } from '@/types/admin';

export type Dispatch = Pick<CourierPartners, 'dispatch' | 'dispatch_missing'>;

/** Where parcels leave and come back to. It belongs to the general settings and can only be read here. */
export function DispatchCard({ dispatch: { dispatch, dispatch_missing } }: { dispatch: Dispatch }) {
  const { name, line1, line2, city, state, pincode, phone } = dispatch;
  const place = [city, state].filter(Boolean).join(', ');
  return (
    <Card>
      <CardHeader
        title="Dispatch address"
        icon={<MapPin size={20} />}
        action={
          <Button size="sm" variant="outline" href="/admin/settings#dispatch">
            {useAdmin().can('settings', 'edit') ? 'Change' : 'Open'}
          </Button>
        }
      />
      <address className="grid text-sm text-ink-900 not-italic">
        {[name, line1, line2, `${place} ${pincode}`.trim(), readablePhone(phone)].filter(Boolean).map((line, i) => (
          <span key={i}>{line}</span>
        ))}
      </address>
      {dispatch_missing && (
        <Alert tone="warning" className="mt-3">
          {dispatch_missing}
        </Alert>
      )}
    </Card>
  );
}
