import type { Cart, CartItem } from '@/types/api';
import { Alert } from '@/components/ui/alert';
import { SmartLink } from '@/components/ui/smart-link';
import { routes } from '@/lib/urls';

/** The customer's own unpaid order took the last pieces: paying or cancelling it helps, removing the line does not. */
export const isHeld = ({ issue, unpaid_order }: CartItem) => !!unpaid_order && !!issue?.includes(unpaid_order);

/** The cart keeps its products until an order is paid. Names the unpaid orders that contain them already, so that nobody orders twice by mistake. */
export function UnpaidNotice({ cart }: { cart: Cart }) {
  const orders = [...new Set(cart.items.flatMap((item) => item.unpaid_order ?? []))];
  if (!orders.length) return null;
  const one = orders.length === 1;
  return (
    <Alert tone="warning" title={one ? 'You have not paid for your last order yet' : `You have ${orders.length} orders that are not paid yet`}>
      {one ? 'It already contains' : 'They already contain'} products from this cart. To avoid ordering them twice, pay or cancel first:{' '}
      {orders.map((number, i) => (
        <span key={number}>
          {i > 0 && ', '}
          <SmartLink href={routes.order(number)} className="font-semibold whitespace-nowrap text-brand-700 underline underline-offset-2">
            order {number}
          </SmartLink>
        </span>
      ))}
    </Alert>
  );
}
