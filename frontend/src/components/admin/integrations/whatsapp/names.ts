import type { Tone } from '@/lib/order-status';
import type { WhatsAppMessage, WhatsAppParam, WhatsAppRule } from '@/types/admin';

export const MESSAGE_STATUS: Record<WhatsAppMessage['status'], { label: string; tone: Tone }> = {
  queued: { label: 'Waiting', tone: 'amber' },
  sent: { label: 'Sent', tone: 'mint' },
  failed: { label: 'Failed', tone: 'rose' },
  skipped: { label: 'Not sent', tone: 'gray' },
};

export const PURPOSES: Record<WhatsAppRule['purpose'], { title: string; description: string }> = {
  order: { title: 'Order updates for customers', description: 'Sent only when the customer ticked “Order updates on WhatsApp” for this order' },
  marketing: { title: 'Reminders for customers', description: 'Sent only to customers who agreed to offers and reminders on WhatsApp in their profile' },
  staff: { title: 'Alerts for your team', description: 'Sent to the staff numbers on the tab “Connection”' },
};

/** How many values a template needs: the highest number in {{1}}, {{2}} … */
export const countValues = (body: string) => Math.max(0, ...Array.from(body.matchAll(/\{\{\s*(\d+)\s*\}\}/g), (match) => Number(match[1])));

/** What the customer would read, with example values. */
export const sampleOf = (param: WhatsAppParam | undefined, values: WhatsAppRule['values']) =>
  param ? (param.type === 'text' ? param.value : (values.find((value) => value.key === param.value)?.sample ?? '')) : '';
