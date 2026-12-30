import { Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { CourierBooking } from '@/types/admin';

/** The label as PDF in a new tab. When the shop has no copy, the page of the partner opens, if it has one. */
export function LabelButton({ booking: { id, awb, partner_label, has_label, label_url } }: { booking: CourierBooking }) {
  const href = has_label ? `/api/v1/admin/courier-bookings/${id}/label` : label_url;
  if (!href) return null;
  return (
    <Button size="sm" variant="outline" icon={<Printer size={15} />} href={href} target="_blank" rel="noopener noreferrer" aria-label={`Label of parcel ${awb}`}>
      {has_label ? 'Label' : `Label at ${partner_label}`}
    </Button>
  );
}
