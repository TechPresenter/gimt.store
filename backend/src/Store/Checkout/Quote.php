<?php
declare(strict_types=1);

namespace Gimt\Store\Checkout;

use Gimt\Store\Shipping\ShippingService;
use Gimt\Support\Integrations;
use Gimt\Support\Money;
use Gimt\Support\Settings;

/**
 * A priced cart: coupon, delivery options, payment options and totals. The cart page, the checkout quote and
 * order placement all use it, so the customer is charged exactly what was shown. Amounts are paise.
 */
final class Quote
{
    /** Cashfree refuses smaller amounts; an order of ₹0 needs no payment at all. */
    private const MIN_ONLINE = 100;

    /** Keys of CashfreeGateway::METHODS, as customers read them. */
    private const METHODS = ['upi' => 'UPI', 'cards' => 'cards', 'netbanking' => 'net banking', 'wallets' => 'wallets', 'paylater' => 'pay later', 'emi' => 'EMI'];

    /**
     * @param array<int, array> $lines after OrderRules::priceLines()
     * @param ?array $coupon the applied coupon row
     * @param ?string $couponMessage why the stored coupon does not apply
     * @param list<array> $shippingOptions
     * @param ?array $shipping the chosen option
     * @param array<string, int> $totals
     */
    private function __construct(
        public readonly array $lines,
        public readonly ?array $coupon,
        public readonly ?string $couponMessage,
        public readonly bool $hasPhysical,
        public readonly bool $hasDigital,
        public readonly bool $serviceable,
        public readonly array $shippingOptions,
        public readonly ?array $shipping,
        public readonly array $totals,
        public readonly ?string $codProblem,
        public readonly ?string $onlineProblem,
    ) {
    }

    /**
     * @param array<int, array> $lines CartService::lines()
     * @param ?array $rule ShippingService::rule(); null while the PIN code is unknown
     * @param ?string $method shipping method code; unknown or null = the default one
     * @param bool $lockCoupon true while placing an order
     */
    public static function build(array $lines, ?string $couponCode, ?int $userId, ?array $rule = null, ?string $method = null, ?string $payment = null, bool $lockCoupon = false): self
    {
        $rule ??= ShippingService::ANYWHERE;
        $applied = Coupons::apply($couponCode, $lines, $userId, $lockCoupon);
        $lines = OrderRules::priceLines($lines, $applied['discount'], $applied['covered']);
        $physical = array_filter($lines, static fn (array $line): bool => $line['type'] === 'physical');
        $physicalTotal = array_sum(array_column($physical, 'total'));
        $grams = array_sum(array_map(static fn (array $line): int => $line['weight_grams'] * $line['qty'], $physical));

        $methods = $physical === [] ? [] : ShippingService::methods();
        $options = $rule['serviceable'] ? ShippingService::options($methods, $rule, $grams, $physicalTotal, $applied['free_shipping']) : [];
        $chosen = array_column($options, null, 'code')[$method ?? ''] ?? $options[0] ?? null;
        $gap = OrderRules::freeShippingGap($methods[0] ?? null, $physicalTotal, $applied['free_shipping']);

        $hasDigital = count($physical) < count($lines);
        $beforeFee = array_sum(array_column($lines, 'total')) + ($chosen['charge'] ?? 0);
        $codProblem = OrderRules::codProblem(
            Settings::get('cod_enabled'),
            $hasDigital,
            $rule['cod'],
            $beforeFee,
            Money::paise(Settings::get('cod_min_order')),
            Money::paise(Settings::get('cod_max_order')),
        );
        $codFee = $payment === 'cod' && $codProblem === null ? Money::paise(Settings::get('cod_fee')) : 0;

        return new self(
            $lines,
            $applied['coupon'],
            $applied['message'],
            $physical !== [],
            $hasDigital,
            $physical === [] || $options !== [],
            $options,
            $chosen,
            OrderRules::totals($lines, $chosen['charge'] ?? 0, $codFee, $gap),
            $codProblem,
            match (true) {
                !Settings::onlinePayment() => 'Online payment is not available right now.' . ($codProblem === null ? ' Please choose cash on delivery.' : ''),
                $beforeFee > 0 && $beforeFee < self::MIN_ONLINE => 'Online payment needs a total of at least ₹1.',
                default => null,
            },
        );
    }

    /** ShippingOption[] in api.ts */
    public function shippingOptions(): array
    {
        return array_map(static fn (array $option): array => ['charge' => Money::rupees($option['charge'])] + $option, $this->shippingOptions);
    }

    /** PaymentOption[] in api.ts */
    public function paymentOptions(): array
    {
        $methods = array_intersect_key(self::METHODS, array_flip(Integrations::onlineMethods()));
        $last = array_slice($methods, -1);
        $names = ucfirst(implode(' and ', array_filter([implode(', ', array_diff_key($methods, $last)), ...array_values($last)])));
        return [
            [
                'code' => 'cashfree',
                'name' => 'Pay online',
                'description' => match (true) {
                    Settings::paymentSimulator() => 'Test payment on this computer. No money moves.',
                    Integrations::cashfree()['mode'] === 'sandbox' => "$names, secured by Cashfree. This shop is in test mode: no real money is taken.",
                    default => "$names, secured by Cashfree.",
                },
                'available' => $this->onlineProblem === null,
                'reason' => $this->onlineProblem,
                'fee' => 0,
                'methods' => array_keys($methods),
            ],
            [
                'code' => 'cod',
                'name' => 'Cash on delivery',
                'description' => 'Pay in cash when your order arrives.',
                'available' => $this->codProblem === null,
                'reason' => $this->codProblem,
                'fee' => Settings::get('cod_fee'),
                'methods' => [],
            ],
        ];
    }

    /** CartTotals in api.ts */
    public function totalsForApi(): array
    {
        return ['item_count' => $this->totals['item_count']] + array_map(Money::rupees(...), $this->totals);
    }
}
