<?php
declare(strict_types=1);

namespace Gimt\Courier;

use Gimt\Core\FileCache;

/** Couriers and prices for one parcel, as the partner named them to this server. What a browser says about a price counts for nothing. */
final class Rates
{
    private const SECONDS = 900;

    /**
     * @param array{weight_grams: int, length_cm: int, breadth_cm: int, height_cm: int} $size
     * @return list<array{courier_id: ?string, courier_name: string, price: ?int, days: ?int, note: ?string}> price in paise
     * @throws CourierException
     */
    public static function of(string $partner, array $order, array $size): array
    {
        $rates = self::known($partner, $order, $size);
        if ($rates === []) {
            $rates = Partners::get($partner)->rates(OrderParcel::build($order, $order['order_number'], $size));
            FileCache::set(self::key($partner, $order, $size), $rates, self::SECONDS);
        }
        return $rates;
    }

    /** What was named in the last minutes for the same parcel; [] = nothing. */
    public static function known(string $partner, array $order, array $size): array
    {
        return FileCache::get(self::key($partner, $order, $size)) ?? [];
    }

    private static function key(string $partner, array $order, array $size): string
    {
        $parcel = OrderParcel::build($order, $order['order_number'], $size);
        return 'couriers:rates-' . hash('sha256', json_encode([$partner, Partners::config($partner), $parcel], JSON_THROW_ON_ERROR));
    }
}
