'use client';

import { useRouter } from 'next/navigation';
import type { Cart, OrderDetail, OrderItem } from '@/types/api';
import { useCart } from '@/components/providers/cart';
import { useToast } from '@/components/providers/toast';
import { api, errorMessage } from '@/lib/api-client';
import { routes } from '@/lib/urls';
import { useSubmit } from '@/lib/use-api';

/** Puts the products of an order back into the cart and opens it. */
export function useReorder() {
  const router = useRouter();
  const toast = useToast();
  const { replace } = useCart();
  return useSubmit(async (order: Pick<OrderDetail, 'order_number' | 'items'>) => {
    try {
      const cart = await api.post<Cart>(`/account/orders/${order.order_number}/reorder`);
      replace(cart);
      const has = (item: OrderItem) => cart.items.find((i) => i.product.id === item.product_id)?.qty ?? 0;
      const missing = order.items.filter((item) => !has(item)).length;
      const short = order.items.filter((item) => has(item) && has(item) < item.qty);
      const notes = [
        missing === 1 && 'One product is not available any more and was left out.',
        missing > 1 && `${missing} products are not available any more and were left out.`,
        ...short.map((item) => `Only ${has(item)} of ${item.qty} could be added: ${item.name}.`),
      ].filter(Boolean);
      if (notes.length) toast.info(notes.join(' '));
      else toast.success('Added to your cart');
      router.push(routes.cart);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  });
}
