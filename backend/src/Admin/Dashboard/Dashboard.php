<?php
declare(strict_types=1);

namespace Gimt\Admin\Dashboard;

use Gimt\Admin\Common\DateRange;
use Gimt\Admin\Common\Sales;
use Gimt\Admin\Inventory\StockState;
use Gimt\Admin\Orders\OrderRows;
use Gimt\Core\Db;
use Gimt\Support\Format;
use Gimt\Support\Money;

/** DashboardData in admin.ts. Amounts are paise until they leave this class. */
final class Dashboard
{
    /** Shown as its own slice instead of being counted under Books. */
    private const SEPARATE_CATEGORY = 'competitive-exam-books';
    private const SLICES = 6;
    private const PLACED_IN_RANGE = Sales::COUNTED . ' AND o.placed_at >= ? AND o.placed_at < ?';

    private readonly DateRange $previous;

    public function __construct(private readonly DateRange $range)
    {
        $this->previous = $range->previous();
    }

    public function toArray(bool $showOrders): array
    {
        $days = Db::all(
            'SELECT DATE(o.placed_at) AS day, COUNT(*) AS orders, SUM(' . Sales::REVENUE . ') AS revenue
             FROM orders o WHERE ' . self::PLACED_IN_RANGE . ' GROUP BY day',
            $this->bothPeriods(),
        );
        $orders = array_column($days, 'orders', 'day');
        $revenue = array_map(Money::paise(...), array_column($days, 'revenue', 'day'));
        $customers = $this->createdPerDay("users WHERE role = 'customer'");
        $products = $this->createdPerDay("products WHERE status <> 'archived'");
        $inventory = $this->inventory();

        return [
            'range' => $this->range->toArray(),
            'orders' => $this->tile($orders),
            'revenue' => $this->tile($revenue, asMoney: true),
            'customers' => ['value' => Db::value("SELECT COUNT(*) FROM users WHERE role = 'customer'")] + $this->tile($customers),
            'products' => ['value' => $inventory['total']] + $this->tile($products),
            'sales' => array_map(
                static fn (array $bucket, int $paise, int $count): array => [
                    'date' => $bucket['date'], 'label' => $bucket['label'], 'revenue' => Money::rupees($paise), 'orders' => $count,
                ],
                $this->range->buckets(),
                $this->range->fold($revenue),
                $this->range->fold($orders),
            ),
            'top_categories' => $this->topCategories(),
            'recent_orders' => $showOrders
                ? array_map(OrderRows::shape(...), Db::all('SELECT ' . OrderRows::COLUMNS . ' FROM ' . OrderRows::FROM . ' ORDER BY o.id DESC LIMIT 6'))
                : [],
            'best_sellers' => $this->bestSellers(),
            'inventory' => $inventory,
        ];
    }

    /**
     * StatTile: totals of both periods and a sparkline.
     *
     * @param array<string, int> $byDay
     */
    private function tile(array $byDay, bool $asMoney = false): array
    {
        $sum = static fn (DateRange $range): int => array_sum($range->fold($byDay));
        [$current, $previous] = [$sum($this->range), $sum($this->previous)];
        $output = static fn (int $value): int|float => $asMoney ? Money::rupees($value) : $value;
        return [
            'value' => $output($current),
            'previous' => $output($previous),
            'change_percent' => $previous === 0 ? null : round(($current - $previous) * 100 / $previous, 1),
            'spark' => array_map($output, $this->range->fold($byDay)),
        ];
    }

    /** @return array<string, int> day => rows created, over both periods */
    private function createdPerDay(string $source): array
    {
        return Db::pairs("SELECT DATE(created_at) AS day, COUNT(*) FROM $source AND created_at >= ? AND created_at < ? GROUP BY day", $this->bothPeriods());
    }

    /** @return array{string, string} */
    private function bothPeriods(): array
    {
        return [$this->previous->bounds()[0], $this->range->bounds()[1]];
    }

    /** Sales per top-level category; percentages always add up to 100. */
    private function topCategories(): array
    {
        $rows = Db::all(
            'SELECT IF(c.slug = ?, c.name, COALESCE(parent.name, c.name)) AS name, IF(c.slug = ?, c.slug, COALESCE(parent.slug, c.slug)) AS slug,
                    ROUND(SUM(' . Sales::LINE_REVENUE . '), 2) AS revenue
             FROM orders o JOIN order_items oi ON oi.order_id = o.id
             LEFT JOIN products p ON p.id = oi.product_id LEFT JOIN categories c ON c.id = p.category_id LEFT JOIN categories parent ON parent.id = c.parent_id
             WHERE ' . self::PLACED_IN_RANGE . ' GROUP BY 1, 2 HAVING revenue > 0 ORDER BY revenue DESC, name',
            [self::SEPARATE_CATEGORY, self::SEPARATE_CATEGORY, ...$this->range->bounds()],
        );
        $slices = [];
        $others = 0;
        foreach ($rows as $row) {
            $paise = Money::paise($row['revenue']);
            // Lines of deleted products have no category left.
            if ($row['slug'] === null || count($slices) === self::SLICES) {
                $others += $paise;
            } else {
                $slices[] = ['name' => $row['name'], 'slug' => $row['slug'], 'revenue' => $paise];
            }
        }
        if ($others > 0) {
            $slices[] = ['name' => 'Others', 'slug' => 'others', 'revenue' => $others];
        }
        $tenths = Money::allocate(1000, array_column($slices, 'revenue'));
        return array_map(static fn (array $slice, int $share): array => ['revenue' => Money::rupees($slice['revenue'])] + $slice + ['percent' => $share / 10], $slices, $tenths);
    }

    private function bestSellers(): array
    {
        return array_map(
            static fn (array $row): array => ['sold' => (int) $row['sold'], 'revenue' => Format::money($row['revenue'])] + $row,
            Db::all(
                "SELECT best.id, best.name, best.slug, best.image, COALESCE(parent.short_name, parent.name, c.name) AS category,
                        (SELECT t.name FROM product_terms pt JOIN terms t ON t.id = pt.term_id WHERE pt.product_id = best.id AND t.type IN ('exam', 'class', 'course', 'subject')
                         ORDER BY FIELD(t.type, 'exam', 'class', 'course', 'subject'), t.sort_order, t.id LIMIT 1) AS term,
                        best.sold, best.revenue
                 FROM (
                     SELECT p.id, p.name, p.slug, p.image, p.category_id, SUM(" . Sales::LINE_UNITS . ") AS sold, ROUND(SUM(" . Sales::LINE_REVENUE . "), 2) AS revenue
                     FROM orders o JOIN order_items oi ON oi.order_id = o.id JOIN products p ON p.id = oi.product_id
                     WHERE " . self::PLACED_IN_RANGE . " GROUP BY p.id HAVING sold > 0 ORDER BY sold DESC, revenue DESC, p.id LIMIT 6
                 ) best JOIN categories c ON c.id = best.category_id LEFT JOIN categories parent ON parent.id = c.parent_id
                 ORDER BY best.sold DESC, best.revenue DESC, best.id",
                $this->range->bounds(),
            ),
        );
    }

    /** Every product that is not archived falls in exactly one group; matches the states in /admin/inventory. */
    private function inventory(): array
    {
        $sum = static fn (string $condition): string => "COALESCE(SUM($condition), 0)";
        return array_map('intval', Db::one(
            'SELECT ' . $sum(StockState::SQL['in']) . ' AS in_stock, ' . $sum(StockState::SQL['low']) . ' AS low_stock, ' . $sum(StockState::SQL['out']) . ' AS out_of_stock, '
            . $sum("p.type = 'digital'") . " AS digital, COUNT(*) AS total FROM products p WHERE p.status <> 'archived'",
        ));
    }
}
