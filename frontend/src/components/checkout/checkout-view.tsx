'use client';

import { Download, LockKeyhole, ShoppingCart, Truck } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Address, CheckoutInput, CheckoutQuote, CheckoutResult, PaymentOption } from '@/types/api';
import { TrustNotes } from '@/components/cart/trust-notes';
import { isHeld, UnpaidNotice } from '@/components/cart/unpaid-notice';
import { useAuth } from '@/components/providers/auth';
import { useCart } from '@/components/providers/cart';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox, RadioCards } from '@/components/ui/choice';
import { EmptyState } from '@/components/ui/empty-state';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { SmartLink } from '@/components/ui/smart-link';
import { track } from '@/lib/analytics';
import { api, ApiError, errorMessage } from '@/lib/api-client';
import { date, inr } from '@/lib/format';
import { BUY_BAR } from '@/lib/height-var';
import { routes } from '@/lib/urls';
import { useApi } from '@/lib/use-api';
import { useFocusInvalid } from '@/lib/use-fields';
import { isGstin, isRequired, validate } from '@/lib/validation';
import { AccountStep } from './account-step';
import { AddressStep } from './address-step';
import { OrderSummary } from './order-summary';
import { PaymentStep } from './payment-step';
import { quoteChanges } from './quote-changes';
import { Step } from './step';
import { usePayment } from './use-payment';
import { useQuote } from './use-quote';

interface Notice {
  title: string;
  message: string;
  changes: string[];
  action?: { label: string; href: string };
}

const newKey = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join('');

const unavailable = (changes: string[], message = 'Please update your cart.'): Notice => ({ title: 'Some items are not available', message, changes, action: { label: 'Edit cart', href: routes.cart } });

/** Explains a refused order. `changes` comes from comparing the quotes before and after. */
function noticeFor(error: unknown, changes: string[]): Notice {
  const message = errorMessage(error);
  if (!(error instanceof ApiError)) return { title: 'Something went wrong', message, changes };
  if (error.status === 0) return { title: 'No connection', message: 'We do not know yet whether your order arrived. Press the button again: it will never be placed twice.', changes };
  if (error.code === 'payment_error') return { title: 'The payment page did not open', message: `${message} Your order is saved and your items are held for you.`, changes };
  if (error.code === 'out_of_stock') return unavailable(changes, changes.length ? undefined : message);
  if (error.code === 'price_changed') return { title: 'Your total has changed', message, changes };
  if (error.fields.phone) return { title: 'One detail is missing', message, changes, action: { label: 'Open profile', href: routes.profile } };
  return { title: 'Your order was not placed', message, changes };
}

/**
 * @param offersWhatsApp the store can send WhatsApp messages, so customers may ask for order updates there
 * @param hasGst the seller is registered for GST and can write GST invoices
 */
export function CheckoutView({ offersWhatsApp, hasGst }: { offersWhatsApp: boolean; hasGst: boolean }) {
  const router = useRouter();
  const { user, status, error: authError, refresh: checkSession } = useAuth();
  const { cart: storedCart, load, failed, loading: cartLoading, replace } = useCart();
  const addressBook = useApi<Address[]>(user && '/account/addresses');

  const [addressId, setAddressId] = useState<number | null>(null);
  const [shipping, setShipping] = useState<string | null>(null);
  const [payment, setPayment] = useState<PaymentOption['code']>('cashfree');
  const [wantsGst, setWantsGst] = useState(false);
  const [extras, setExtras] = useState({ gstin: '', business_name: '', customer_note: '' });
  /** null = not touched: the answer of the last order counts. */
  const [whatsApp, setWhatsApp] = useState<boolean | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<Notice | null>(null);
  const [placing, setPlacing] = useState(false);
  const [isCurrent, setIsCurrent] = useState(false);

  const busy = useRef(false);
  const attempt = useRef<{ body: string; key: string } | null>(null);
  const noticeRef = useRef<HTMLDivElement>(null);
  const extrasStep = useRef<HTMLDivElement>(null);
  useFocusInvalid(extrasStep, errors);
  const tracked = useRef(new Set<string>());
  const { pay, dialog } = usePayment();

  // A quantity changed just before coming here may still be on its way: no quote for the old cart.
  useEffect(() => {
    void load().then(() => setIsCurrent(true));
  }, [load]);

  const addresses = addressBook.data;
  const address = addresses?.find((a) => a.id === addressId) ?? addresses?.find((a) => a.is_default) ?? addresses?.[0] ?? null;
  const needsDelivery = storedCart?.has_physical ?? false;
  const wantsWhatsApp = whatsApp ?? user?.whatsapp_opt_in ?? false;
  const ready = isCurrent && !!user && !!storedCart?.items.length && (!needsDelivery || !!addresses);
  const { quote, error: quoteError, loading: quoting, reload, refresh } = useQuote(
    ready ? { address_id: needsDelivery ? address?.id : undefined, shipping_method: shipping ?? undefined, payment_method: payment } : null,
  );

  const cart = quote?.cart ?? storedCart;
  const method = quote?.shipping_options.find((o) => o.code === shipping) ?? quote?.shipping_options[0];
  const usable = quote?.payment_options.filter((o) => o.available) ?? [];
  const fallback = usable[0];
  if (fallback && !usable.some((o) => o.code === payment)) setPayment(fallback.code);

  useEffect(() => {
    const once = (key: string, send: () => void) => {
      if (tracked.current.has(key)) return;
      tracked.current.add(key);
      send();
    };
    if (storedCart?.items.length) once('begin', () => track('begin_checkout', { cart: storedCart }));
    if (quote && address && method) once(`shipping-${method.code}`, () => track('add_shipping_info', { cart: quote.cart, method: method.code }));
  }, [storedCart, quote, address, method]);

  useEffect(() => {
    if (notice) noticeRef.current?.focus();
  }, [notice]);

  const onCouponChange = useCallback(() => {
    setNotice(null);
    reload();
  }, [reload]);

  if (!cart || status === 'loading') {
    return authError || (failed && !cartLoading) ? (
      <Alert
        tone="error"
        title="We could not load your cart"
        action={
          <Button size="sm" variant="outline" onClick={() => void Promise.all([authError && checkSession(), load()])}>
            Try again
          </Button>
        }
      />
    ) : (
      <div role="status" aria-label="Loading checkout" className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="space-y-4">
          <Skeleton className="h-20 rounded-card" />
          <Skeleton className="h-56 rounded-card" />
          <Skeleton className="h-40 rounded-card" />
        </div>
        <Skeleton className="h-96 rounded-card" />
      </div>
    );
  }
  if (!cart.items.length) {
    return (
      <EmptyState
        icon={<ShoppingCart />}
        title="There is nothing to check out"
        text="Your cart is empty. If you have just placed an order, you will find it in your account."
        action={
          <>
            <Button href={routes.shop}>Start shopping</Button>
            <Button href={routes.orders} variant="outline">
              My orders
            </Button>
          </>
        }
      />
    );
  }

  const problems = cart.items.flatMap((item) => (item.issue && !isHeld(item) ? [`${item.product.name}: ${item.issue}`] : []));
  const shown = notice ?? (problems.length ? unavailable(problems) : null);

  const total = quote?.cart.totals.grand_total ?? cart.totals.grand_total;
  const blocker = !user
    ? 'Sign in or create an account to continue.'
    : quoteError
      ? quoteError.message
      : needsDelivery && !address
        ? 'Add a delivery address to continue.'
        : !quote
          ? null
          : !quote.serviceable
            ? 'We cannot deliver to this address.'
            : problems.length
              ? 'Update the marked items in your cart first.'
              : cart.items.some(isHeld)
                ? 'Pay for your open order, or cancel it, to continue.'
                : !usable.length
                ? 'No payment method is available for this order.'
                : null;

  async function explain(error: unknown, seen: CheckoutQuote) {
    let changes: string[] = [];
    if (error instanceof ApiError && error.status >= 400 && error.status < 500) {
      attempt.current = null;
      try {
        const current = await refresh();
        if (current) {
          changes = quoteChanges(seen, current);
          replace(current.cart);
        }
      } catch {
        // For example an empty cart: the order was already placed in another tab.
        await load();
      }
    }
    setNotice(noticeFor(error, changes));
  }

  async function place() {
    if (busy.current || !quote || blocker || quoting) return;
    const found = wantsGst ? validate(extras, { gstin: isGstin, business_name: isRequired('the business name') }) : {};
    setErrors(found);
    if (Object.keys(found).length) return;

    busy.current = true;
    setPlacing(true);
    setNotice(null);
    const input: Omit<CheckoutInput, 'idempotency_key'> = {
      ...(needsDelivery && { address_id: address?.id, shipping_method: method?.code }),
      payment_method: payment,
      ...(wantsGst && { gstin: extras.gstin.replace(/\s/g, '').toUpperCase(), business_name: extras.business_name.trim() }),
      customer_note: extras.customer_note.trim() || undefined,
      ...(offersWhatsApp && { whatsapp_opt_in: wantsWhatsApp }),
      expected_total: total,
    };
    // The same order keeps its key, so a retry after a lost answer cannot create a second one.
    const body = JSON.stringify(input);
    if (attempt.current?.body !== body) attempt.current = { body, key: newKey() };
    track('add_payment_info', { cart: quote.cart, method: payment });

    let order: CheckoutResult;
    try {
      order = await api.post<CheckoutResult>('/checkout', { ...input, idempotency_key: attempt.current.key });
    } catch (error) {
      if (error instanceof ApiError) setErrors(error.fields);
      await explain(error, quote);
      setPlacing(false);
      busy.current = false;
      return;
    }
    try {
      // From here the order exists. Whatever happens to the payment, the result page explains it and offers a retry.
      if (order.payment && (await pay(order.order_number, order.payment)) === null) return;
    } catch {
      // Shown on the result page as a pending payment.
    }
    router.replace(routes.checkoutResult(order.order_number));
  }

  const label = payment === 'cod' || total === 0 ? 'Place order' : `Pay ${inr(total)}`;
  const placeButton = (
    <Button size="lg" full loading={placing} disabled={!quote || !!blocker || quoting} onClick={() => void place()} icon={<LockKeyhole size={18} aria-hidden />}>
      {label}
    </Button>
  );
  const steps = needsDelivery ? { address: 2, delivery: 3, payment: 4, extras: 5 } : { address: 0, delivery: 0, payment: 2, extras: 3 };
  const extrasTitle = hasGst ? (offersWhatsApp ? 'Updates, invoice and note' : 'Business invoice and note') : offersWhatsApp ? 'Updates and note' : 'Note for us';
  const contactPhone = needsDelivery ? address?.phone : user?.phone;
  const setExtra = (name: keyof typeof extras) => (e: { target: { value: string } }) => setExtras((v) => ({ ...v, [name]: e.target.value }));

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_420px]">
      <div className="min-w-0 space-y-4">
        {shown && (
          <div ref={noticeRef} tabIndex={-1} className="scroll-mt-36 rounded-xl">
            <Alert
              tone={shown.title === 'Your total has changed' ? 'warning' : 'error'}
              title={shown.title}
              action={
                shown.action && (
                  <Button size="sm" variant="outline" href={shown.action.href}>
                    {shown.action.label}
                  </Button>
                )
              }
            >
              <p>{shown.message}</p>
              {shown.changes.length > 0 && (
                <ul className="mt-2 list-disc space-y-1 pl-5 font-medium text-ink-900">
                  {shown.changes.map((change) => (
                    <li key={change}>{change}</li>
                  ))}
                </ul>
              )}
            </Alert>
          </div>
        )}

        <UnpaidNotice cart={cart} />

        <Step number={1} title="Account" done={!!user} description={user ? `${user.name} · ${user.email}` : 'Your cart stays exactly as it is.'}>
          {!user && <AccountStep />}
        </Step>

        {needsDelivery && (
          <Step number={steps.address} title="Delivery address" locked={!user} done={!!address && quote?.serviceable !== false}>
            {user && (
              <AddressStep
                user={user}
                addresses={addresses}
                onRetry={addressBook.error ? addressBook.reload : undefined}
                selected={address}
                problem={quote && !quote.serviceable ? quote.message : null}
                onSelect={setAddressId}
                onSaved={(saved) => {
                  setAddressId(saved.id);
                  addressBook.setData([...(addresses ?? []).filter((a) => a.id !== saved.id).map((a) => (saved.is_default ? { ...a, is_default: false } : a)), saved].sort((a, b) => b.id - a.id));
                  // The same address with another PIN code has other charges.
                  reload();
                }}
              />
            )}
          </Step>
        )}
        {needsDelivery && (
          <Step number={steps.delivery} title="Delivery option" locked={!user || !address || quote?.serviceable === false} done={!!method && !!address}>
            {quote ? (
              <RadioCards
                legend="Delivery option"
                hideLegend
                value={method?.code ?? null}
                onChange={setShipping}
                options={quote.shipping_options.map((o) => ({
                  value: o.code,
                  title: o.name,
                  icon: <Truck size={20} aria-hidden />,
                  aside: o.charge ? inr(o.charge) : <span className="text-mint-ink">Free</span>,
                  description: (
                    <>
                      <span className="block font-medium text-ink-900">
                        Arrives {date(o.eta_from)} – {date(o.eta_to)}
                      </span>
                      {o.description}
                    </>
                  ),
                }))}
              />
            ) : (
              <Skeleton className="h-20 rounded-xl" />
            )}
          </Step>
        )}

        <Step number={steps.payment} title="Payment" locked={!user || (needsDelivery && !address)} done={false}>
          {quote ? <PaymentStep options={quote.payment_options} value={payment} onChange={setPayment} /> : <Skeleton className="h-40 rounded-xl" />}
        </Step>

        <div ref={extrasStep}>
          <Step number={steps.extras} title={extrasTitle} description="Optional" locked={!user}>
            {offersWhatsApp && (
              <div className="mb-2 border-b border-line pb-3">
                <Checkbox label="Order updates on WhatsApp" checked={wantsWhatsApp} onChange={(e) => setWhatsApp(e.target.checked)} />
                <p className="pl-7 text-[13px] text-ink-500">Confirmation, tracking and delivery{contactPhone ? ` to ${contactPhone}` : ''}. No advertising, and you can stop it in your profile at any time.</p>
              </div>
            )}
            {hasGst && <Checkbox label="I need a GST invoice for my business or institution" checked={wantsGst} onChange={(e) => setWantsGst(e.target.checked)} />}
            {wantsGst && (
              <div className="mt-3 grid gap-4 sm:grid-cols-2">
                <Field label="GSTIN" error={errors.gstin} required>
                  <Input name="gstin" value={extras.gstin} onChange={setExtra('gstin')} maxLength={20} autoComplete="off" autoCapitalize="characters" spellCheck={false} className="uppercase" />
                </Field>
                <Field label="Business or institution name" error={errors.business_name} required>
                  <Input name="business_name" value={extras.business_name} onChange={setExtra('business_name')} maxLength={160} autoComplete="organization" />
                </Field>
              </div>
            )}
            <Field label="Note for this order" error={errors.customer_note} className={hasGst ? 'mt-3' : undefined}>
              <Textarea name="customer_note" value={extras.customer_note} onChange={setExtra('customer_note')} maxLength={500} rows={3} placeholder="For example: please call before delivery" />
            </Field>
          </Step>
        </div>

        {cart.has_digital && user && (
          <p className="flex items-start gap-2 text-[13px] text-ink-500">
            <Download size={16} aria-hidden className="mt-0.5 shrink-0 text-brand-600" />
            <span>
              Your e-books open in <strong className="text-ink-900">My e-books</strong> right after payment. We also write to {user.email}.
            </span>
          </p>
        )}
      </div>

      <aside aria-label="Order summary" className="space-y-4 lg:sticky lg:top-32">
        <OrderSummary cart={cart} estimated={needsDelivery && !address} stale={quoting} hasGst={hasGst} onCouponChange={onCouponChange}>
          <div className="mt-4 max-lg:hidden">
            {placeButton}
            {blocker && <p className="mt-2 text-center text-[13px] font-medium text-ink-600">{blocker}</p>}
          </div>
          {quoteError && (
            <Button size="sm" variant="outline" full className="mt-3" onClick={reload}>
              Try again
            </Button>
          )}
          <p className="mt-3 text-center text-xs text-ink-500">
            By ordering you agree to our{' '}
            <SmartLink href={routes.terms} className="font-medium text-brand-700 hover:underline">
              terms
            </SmartLink>{' '}
            and{' '}
            <SmartLink href={routes.returnsPolicy} className="font-medium text-brand-700 hover:underline">
              returns policy
            </SmartLink>
            .
          </p>
        </OrderSummary>
        <TrustNotes />
      </aside>

      {user && (
        <div ref={BUY_BAR} className="above-tabbar sticky z-30 -mx-(--gutter,1rem) border-t border-line bg-surface px-(--gutter,1rem) py-2.5 shadow-[0_-6px_20px_color-mix(in_srgb,var(--color-brand-900)_8%,transparent)] md:-mx-(--gutter,1.5rem) md:px-(--gutter,1.5rem) lg:hidden">
          {blocker && <p className="mb-1.5 text-center text-[13px] font-medium text-ink-600">{blocker}</p>}
          <div className="flex items-center gap-4">
            <p className="shrink-0">
              <span className="block text-xs text-ink-500">To pay</span>
              <span className="block text-xl leading-tight font-bold text-ink-950 tabular-nums">{inr(total)}</span>
            </p>
            <div className="flex-1">{placeButton}</div>
          </div>
        </div>
      )}
      {dialog}
    </div>
  );
}
