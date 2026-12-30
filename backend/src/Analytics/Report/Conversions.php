<?php
declare(strict_types=1);

namespace Gimt\Analytics\Report;

use Gimt\Core\Db;
use Gimt\Support\Money;

/** AnalyticsConversions in analytics.ts: the way from a visit to an order. */
final class Conversions
{
    private const STEPS = ['visit' => 'Visits', 'product' => 'Looked at a product', 'cart' => 'Put something in the cart', 'checkout' => 'Went to the checkout', 'purchase' => 'Placed an order'];
    private const GOALS = [
        'view_item' => 'Looked at a product', 'add_to_cart' => 'Put something in the cart', 'remove_from_cart' => 'Took something out of the cart', 'begin_checkout' => 'Went to the checkout',
        'add_payment_info' => 'Chose how to pay', 'purchase' => 'Placed an order', 'search' => 'Searched', 'sign_up' => 'Opened an account', 'login' => 'Logged in', 'generate_lead' => 'Sent an enquiry',
        'newsletter' => 'Joined the newsletter', 'whatsapp_click' => 'Clicked on WhatsApp', 'phone_click' => 'Clicked on the phone number', 'email_click' => 'Clicked on the e-mail address',
        'download' => 'Downloaded a file', 'outbound' => 'Went to another website',
    ];
    private const ROWS = 10;
    /** With fewer visits a rate says nothing about a product. */
    private const FEWEST_VISITS = 20;

    public static function all(Traffic $traffic): array
    {
        [$visits, $params] = $traffic->visits();
        $steps = array_column(Db::all("SELECT s.is_now, COUNT(*) AS s0, SUM(s.step >= 1) AS s1, SUM(s.step >= 2) AS s2, SUM(s.step >= 3) AS s3, SUM(s.step >= 4) AS s4 FROM ($visits) s GROUP BY s.is_now", $params), null, 'is_now');
        $steps = array_map(static fn (int $isNow): array => array_map(static fn (int $n): int => (int) ($steps[$isNow]["s$n"] ?? 0), range(0, 4)), [1, 0]);
        return [
            'totals' => self::totals($traffic, $traffic->totals()[0], $steps[0]),
            'before' => self::totals($traffic, $traffic->totals()[1], $steps[1]),
            'funnel' => self::funnel($steps[0]),
            'goals' => self::goals($traffic, $steps[0][0]),
            'series' => $traffic->series(),
            'channels' => $traffic->top('channel', self::ROWS, 'orders'),
            'devices' => $traffic->top('device', self::ROWS, 'orders'),
            'landings' => $traffic->top('landing', self::ROWS, 'orders'),
            'missed' => self::missed($traffic),
        ];
    }

    /** @param list<int> $steps visits that came at least that far */
    private static function totals(Traffic $traffic, array $sum, array $steps): array
    {
        $numbers = $traffic->numbers($sum);
        return [
            'orders' => $numbers['orders'],
            'revenue' => $numbers['revenue'],
            'conversion_rate' => $numbers['conversion_rate'],
            'average_order' => $numbers['orders'] === 0 ? null : Money::rupees((int) round($sum['revenue'] / $numbers['orders'])),
            'cart_rate' => Numbers::percent($steps[2], $steps[0]),
            'abandoned_rate' => Numbers::percent($steps[2] - $steps[4], $steps[2]),
        ];
    }

    /** Who came far also passed the steps before, even when that was in an earlier visit. */
    private static function funnel(array $steps): array
    {
        $keys = array_keys(self::STEPS);
        return array_map(static fn (int $i): array => [
            'key' => $keys[$i],
            'label' => self::STEPS[$keys[$i]],
            'sessions' => $steps[$i],
            'share' => Numbers::percent($steps[$i], $steps[0]) ?? 0.0,
            'from_previous' => $i === 0 ? null : Numbers::percent($steps[$i], $steps[$i - 1]),
        ], array_keys($keys));
    }

    private static function goals(Traffic $traffic, int $all): array
    {
        [$visits, $params] = $traffic->visits();
        $rows = Db::all(
            "SELECT e.name, COUNT(DISTINCT IF(s.is_now, s.id, NULL)) AS sessions, SUM(s.is_now) AS count, COUNT(DISTINCT IF(s.is_now, NULL, s.id)) AS sessions_before
             FROM ($visits) s JOIN visit_events e ON e.session_id = s.id GROUP BY e.name HAVING sessions > 0 ORDER BY sessions DESC, e.name",
            $params,
        );
        return array_map(static fn (array $row): array => [
            'name' => $row['name'],
            'label' => self::GOALS[$row['name']],
            'sessions' => $row['sessions'],
            'count' => (int) $row['count'],
            'rate' => Numbers::percent($row['sessions'], $all, 2),
            'change' => $traffic->change($row['sessions'], $row['sessions_before']),
        ], $rows);
    }

    /** Products that would have brought most additional orders if they were bought as often as the average one. */
    private static function missed(Traffic $traffic): array
    {
        [$visits, $params] = $traffic->visits(withBefore: false);
        $views = Db::pairs("SELECT t.product_id, COUNT(DISTINCT s.id) FROM ($visits) s JOIN visit_views t ON t.session_id = s.id WHERE t.product_id IS NOT NULL GROUP BY t.product_id", $params);
        $orders = Db::pairs("SELECT i.product_id, COUNT(DISTINCT e.order_id) FROM ($visits) s JOIN visit_events e ON e.session_id = s.id AND e.name = 'purchase' JOIN order_items i ON i.order_id = e.order_id GROUP BY i.product_id", $params);
        $bought = array_intersect_key($orders, $views);
        $average = $views === [] ? 0 : array_sum($bought) / array_sum($views);
        $missing = [];
        foreach ($views as $id => $count) {
            $rest = $count * $average - ($orders[$id] ?? 0);
            if ($count >= self::FEWEST_VISITS && ($rest >= 1 || $average == 0)) {
                $missing[$id] = $average == 0 ? $count : $rest;
            }
        }
        arsort($missing);
        $ids = array_keys(array_slice($missing, 0, self::ROWS, true));
        $products = array_column(Db::all('SELECT id, name, image FROM products WHERE id IN (' . Db::in($ids) . ')', $ids), null, 'id');
        $carts = Db::pairs("SELECT e.product_id, COUNT(DISTINCT s.id) FROM ($visits) s JOIN visit_events e ON e.session_id = s.id AND e.name = 'add_to_cart' WHERE e.product_id IN (" . Db::in($ids) . ') GROUP BY e.product_id', [...$params, ...$ids]);
        return array_values(array_filter(array_map(static fn (int $id): ?array => !isset($products[$id]) ? null : [
            'product_id' => $id,
            'name' => $products[$id]['name'],
            'image' => $products[$id]['image'],
            'views' => $views[$id],
            'carts' => $carts[$id] ?? 0,
            'orders' => $orders[$id] ?? 0,
            'rate' => Numbers::percent($orders[$id] ?? 0, $views[$id], 2),
        ], $ids)));
    }
}
