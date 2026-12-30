'use client';

import { MessageCircleQuestion } from 'lucide-react';
import type { ProductCard } from '@/types/api';
import { useFeature } from '@/components/providers/features';
import { Button } from '@/components/ui/button';
import { absoluteUrl } from '@/lib/env';
import { useT } from '@/lib/i18n';
import { routes } from '@/lib/urls';

type Product = Pick<ProductCard, 'name' | 'slug'>;

/**
 * The shop as a catalogue: while buying is switched off, visitors ask for a product instead. Leads to a WhatsApp chat, or to
 * the contact page without a number. null while visitors can buy.
 */
export function useEnquire(): ((product: Product) => string) | null {
  const t = useT();
  const { isOn } = useFeature('buying');
  if (isOn) return null;
  const target = t.text('{whatsapp_url}');
  return ({ name, slug }) =>
    target.startsWith('https://')
      ? `${target}?text=${encodeURIComponent(`${t('product.enquireText', { name })} ${absoluteUrl(routes.product(slug))}`)}`
      : `${routes.contact}?about=${encodeURIComponent(name)}`;
}

/** Takes the place of the button that puts a product into the cart. */
export function EnquireButton({ product, size = 'sm', full, className }: { product: Product; size?: 'sm' | 'md' | 'lg'; full?: boolean; className?: string }) {
  const t = useT();
  const enquire = useEnquire();
  if (!enquire) return null;
  return (
    <Button data-cart-btn="main" href={enquire(product)} size={size} full={full} icon={<span data-cart-icon className="flex shrink-0"><MessageCircleQuestion size={size === 'sm' ? 15 : 19} aria-hidden /></span>} aria-label={`${t('product.enquire')}: ${product.name}`} className={className}>
      {t('product.enquire')}
    </Button>
  );
}
