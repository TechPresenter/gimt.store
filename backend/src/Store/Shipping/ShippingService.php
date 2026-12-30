<?php
declare(strict_types=1);

namespace Gimt\Store\Shipping;

use DateTimeImmutable;
use Gimt\Core\Db;
use Gimt\Store\Checkout\OrderRules;
use Gimt\Support\Money;
use Gimt\Support\Settings;

/** Delivery methods and PIN code rules. */
final class ShippingService
{
    public const ANYWHERE = ['serviceable' => true, 'cod' => true, 'extra' => 0, 'days' => 0];

    /** @return list<array> active shipping_methods rows; the first standard one is the default choice */
    public static function methods(): array
    {
        return Db::all('SELECT * FROM shipping_methods WHERE is_active = 1 ORDER BY code = ? DESC, sort_order, id', [OrderRules::STANDARD]);
    }

    /**
     * The rule with the longest matching prefix; without one the PIN code is served on normal terms.
     *
     * @return array{serviceable: bool, cod: bool, extra: int, days: int} extra in paise
     */
    public static function rule(string $pincode): array
    {
        $prefixes = array_map(static fn (int $length): string => substr($pincode, 0, $length), range(1, strlen($pincode)));
        $rule = Db::one('SELECT * FROM pincode_rules WHERE prefix IN (' . Db::in($prefixes) . ') ORDER BY LENGTH(prefix) DESC LIMIT 1', $prefixes);
        return $rule === null ? self::ANYWHERE : [
            'serviceable' => (bool) $rule['is_serviceable'],
            'cod' => $rule['is_serviceable'] && $rule['cod_available'],
            'extra' => Money::paise($rule['extra_charge']),
            'days' => $rule['extra_days'],
        ];
    }

    /**
     * What each method costs for a cart.
     *
     * @param list<array> $methods methods()
     * @return list<array{code: string, name: string, description: ?string, charge: int, eta_from: string, eta_to: string}> charge in paise
     */
    public static function options(array $methods, array $rule, int $grams, int $physicalTotal, bool $freeCoupon): array
    {
        return array_map(static fn (array $method): array => [
            'code' => $method['code'],
            'name' => $method['name'],
            'description' => $method['description'],
            'charge' => OrderRules::shippingCharge($method, $grams, $physicalTotal, $rule['extra'], $freeCoupon),
            'eta_from' => self::day($method['eta_min_days'] + $rule['days']),
            'eta_to' => self::day($method['eta_max_days'] + $rule['days']),
        ], $methods);
    }

    /** PincodeCheck in api.ts */
    public static function check(string $pincode): array
    {
        $rule = self::rule($pincode);
        $method = self::methods()[0] ?? null;
        $serviceable = $rule['serviceable'] && $method !== null;
        $cod = $serviceable && $rule['cod'] && Settings::get('cod_enabled');
        $from = $serviceable ? self::day($method['eta_min_days'] + $rule['days']) : null;
        $to = $serviceable ? self::day($method['eta_max_days'] + $rule['days']) : null;
        return [
            'pincode' => $pincode,
            'serviceable' => $serviceable,
            'cod_available' => $cod,
            'eta_from' => $from,
            'eta_to' => $to,
            'message' => $serviceable
                ? 'Delivery between ' . date('j M', strtotime($from)) . ' and ' . date('j M', strtotime($to)) . ($cod ? '. Cash on delivery is available.' : '. Cash on delivery is not available here.')
                : 'Sorry, we do not deliver to this PIN code yet.',
        ];
    }

    private static function day(int $days): string
    {
        return (new DateTimeImmutable("today +$days days"))->format(DATE_ATOM);
    }
}
