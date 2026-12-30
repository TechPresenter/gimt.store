<?php
declare(strict_types=1);

namespace Gimt\Store\Content;

use Gimt\Core\Db;
use Gimt\Support\Features;
use Gimt\Support\Format;
use Gimt\Support\Pricing;
use Gimt\Support\ProductCards;

/** Deals and coupons that are running right now. */
final class Promotions
{
    private const RUNNING = 'is_active = 1 AND (starts_at IS NULL OR starts_at <= NOW()) AND (ends_at IS NULL OR ends_at > NOW())';
    private const USABLE = '(usage_limit IS NULL OR used_count < usage_limit) AND ' . self::RUNNING;

    /** Coupons anyone may use. @return list<array> PublicCoupon[] */
    public static function coupons(int $limit = 24): array
    {
        return !Features::on('coupons') ? [] : array_map(static fn (array $row): array => [
            'code' => $row['code'],
            'title' => $row['title'],
            'description' => $row['description'],
            'type' => $row['type'],
            'value' => Format::money($row['value']),
            'max_discount' => Format::money($row['max_discount']),
            'min_subtotal' => Format::money($row['min_subtotal']),
            'ends_at' => Format::iso($row['ends_at']),
        ], Db::all(
            'SELECT code, title, description, type, value, max_discount, min_subtotal, ends_at FROM coupons
             WHERE is_public = 1 AND ' . self::USABLE . ' ORDER BY min_subtotal, id LIMIT ?',
            [$limit],
        ));
    }

    /** @param list<string> $codes @return list<string> those a customer can use at the moment */
    public static function usable(array $codes): array
    {
        return $codes === [] || !Features::on('coupons') ? [] : Db::column('SELECT code FROM coupons WHERE code IN (' . Db::in($codes) . ') AND ' . self::USABLE, $codes);
    }

    /** One deal per product, the one that sets its price; soonest to end first. @return list<array> Deal[] */
    public static function deals(int $limit = 48): array
    {
        return self::findDeals('1', 'dl.deal_ends_at, d.id', $limit);
    }

    public static function dealOfDay(): ?array
    {
        $isDealOfDay = 'EXISTS (SELECT 1 FROM deals x WHERE x.product_id = p.id AND x.is_deal_of_day = 1 AND ' . self::RUNNING . ')';
        return self::findDeals($isDealOfDay, "(p.type = 'digital' OR p.stock_qty > 0) DESC, d.starts_at DESC, d.id DESC", 1)[0] ?? null;
    }

    private static function findDeals(string $where, string $order, int $limit): array
    {
        $rows = Db::all(
            'SELECT d.id, d.title, d.product_id, dl.deal_ends_at FROM products p JOIN categories c ON c.id = p.category_id ' . Pricing::DEALS . ' JOIN deals d ON d.id = dl.deal_id
             WHERE ' . ProductCards::VISIBLE . " AND $where ORDER BY $order LIMIT ?",
            [$limit],
        );
        $cards = array_column(ProductCards::byIds(array_column($rows, 'product_id')), null, 'id');
        return array_map(static fn (array $row): array => [
            'id' => $row['id'],
            'title' => $row['title'],
            'product' => $cards[$row['product_id']],
            'ends_at' => Format::iso($row['deal_ends_at']),
        ], array_values(array_filter($rows, static fn (array $row): bool => isset($cards[$row['product_id']]))));
    }
}
