<?php
declare(strict_types=1);

namespace Gimt\Email;

use Gimt\Admin\Common\Sales;
use Gimt\Core\Db;
use Gimt\Support\CategoryTree;

/** Turns a rule set (Email\Rules) into SQL: who belongs to an audience, and whether a person in a flow meets a condition. */
final class Audience
{
    /** Everybody who has agreed to offers: customers with the box ticked, and the newsletter list. */
    private const CONSENTING = "(
        SELECT email, id AS user_id FROM users WHERE role = 'customer' AND status = 'active' AND marketing_opt_in = 1
        UNION
        SELECT n.email, u.id FROM newsletter_subscribers n LEFT JOIN users u ON u.email = n.email WHERE n.status = 'subscribed' AND (u.id IS NULL OR u.status = 'active')
    )";
    private const JOINS = 'p LEFT JOIN users u ON u.id = p.user_id LEFT JOIN newsletter_subscribers n ON n.email = p.email LEFT JOIN email_people e ON e.email = p.email';
    private const DELIVERABLE = 'COALESCE(e.failures, 0) < ' . People::MAX_FAILURES;
    private const ORDERS = 'FROM orders o WHERE o.user_id = p.user_id AND ' . Sales::COUNTED;
    private const LINES = 'FROM orders o JOIN order_items oi ON oi.order_id = o.id LEFT JOIN products pr ON pr.id = oi.product_id WHERE o.user_id = p.user_id AND ' . Sales::COUNTED;
    private const STATE = "COALESCE((SELECT o.ship_state FROM orders o WHERE o.user_id = p.user_id AND o.ship_state IS NOT NULL ORDER BY o.id DESC LIMIT 1),
        (SELECT a.state FROM addresses a WHERE a.user_id = p.user_id ORDER BY a.is_default DESC, a.id DESC LIMIT 1), '')";
    /** Operators that ask for the opposite. */
    private const NEGATIVE = ['no', 'before', 'none_of'];

    public static function count(array $rules): int
    {
        [$where, $params] = self::where($rules);
        return Db::value('SELECT COUNT(*) FROM ' . self::CONSENTING . ' ' . self::JOINS . ' WHERE ' . self::DELIVERABLE . " AND $where", $params);
    }

    /** @return list<array{email: string, name: ?string, state: string, orders: int}> the newest first */
    public static function sample(array $rules, int $limit): array
    {
        [$where, $params] = self::where($rules);
        return Db::all(
            'SELECT p.email, u.name, ' . self::STATE . ' AS state, (SELECT COUNT(*) ' . self::ORDERS . ') AS orders
             FROM ' . self::CONSENTING . ' ' . self::JOINS . ' WHERE ' . self::DELIVERABLE . " AND $where
             ORDER BY COALESCE(n.created_at, u.created_at) DESC, p.email LIMIT $limit",
            $params,
        );
    }

    /** Writes the audience down as the recipients of a campaign and returns how many there are. */
    public static function copyTo(int $campaignId, array $rules): int
    {
        [$where, $params] = self::where($rules);
        return Db::exec(
            'INSERT IGNORE INTO email_campaign_recipients (campaign_id, email, user_id) SELECT ?, p.email, p.user_id FROM ' . self::CONSENTING . ' ' . self::JOINS . ' WHERE ' . self::DELIVERABLE . " AND $where",
            [$campaignId, ...$params],
        );
    }

    /**
     * Whether one person meets the rules now.
     *
     * @param ?array{id: int, created_at: string, context: array<string, int>, known_order: ?int} $run the way through a flow the rules may ask about
     */
    public static function includes(array $rules, string $email, ?int $userId, ?array $run = null): bool
    {
        [$where, $params] = self::where($rules, $run);
        return Db::value('SELECT 1 FROM (SELECT ? AS email, ? AS user_id) ' . self::JOINS . " WHERE $where", [$email, $userId, ...$params]) !== null;
    }

    /** @return array{string, list<mixed>} */
    private static function where(array $rules, ?array $run = null): array
    {
        if ($rules['rules'] === []) {
            return ['1', []];
        }
        $parts = $params = [];
        foreach ($rules['rules'] as $rule) {
            [$sql, $values] = self::condition($rule['rule'], $rule['op'], $rule['value'], $run);
            $parts[] = in_array($rule['op'], self::NEGATIVE, true) ? "NOT ($sql)" : "($sql)";
            array_push($params, ...$values);
        }
        return ['(' . implode($rules['match'] === 'any' ? ' OR ' : ' AND ', $parts) . ')', $params];
    }

    /**
     * The positive form of a condition; it must never be NULL, or its opposite would be false as well.
     *
     * @return array{string, list<mixed>}
     */
    private static function condition(string $rule, string $op, mixed $value, ?array $run): array
    {
        $since = static fn (string $column): array => ["COALESCE($column >= NOW() - INTERVAL ? DAY, 0)", [$value]];
        $number = static fn (string $sql, array $params = []): array => [$sql . ['at_least' => ' >= ?', 'at_most' => ' <= ?', 'is' => ' = ?'][$op], [...$params, $value]];
        $context = $run['context'] ?? [];
        $orderId = $context['order_id'] ?? null;
        $runId = $run['id'] ?? null;
        return match ($rule) {
            'newsletter' => ["COALESCE(n.status = 'subscribed', 0)", []],
            'has_account' => ['p.user_id IS NOT NULL', []],
            'joined' => $since('GREATEST(COALESCE(u.created_at, n.created_at), COALESCE(n.created_at, u.created_at))'),
            'state' => [self::STATE . ' IN (' . Db::in($value) . ')', $value],
            'tag' => ['EXISTS (SELECT 1 FROM email_tags t WHERE t.email = p.email AND t.tag IN (' . Db::in($value) . '))', $value],
            // "popup" also means "popup:welcome-offer".
            'source' => ["(COALESCE(n.source, '') IN (" . Db::in($value) . ") OR SUBSTRING_INDEX(COALESCE(n.source, ''), ':', 1) IN (" . Db::in($value) . '))', [...$value, ...$value]],
            'orders' => $number('(SELECT COUNT(*) ' . self::ORDERS . ')'),
            'spent' => $number('(SELECT COALESCE(SUM(' . Sales::REVENUE . '), 0) ' . self::ORDERS . ')'),
            'last_order' => ['EXISTS (SELECT 1 ' . self::ORDERS . ' AND o.placed_at >= NOW() - INTERVAL ? DAY)', [$value]],
            'bought_category' => self::inCategories('EXISTS (SELECT 1 ' . self::LINES . ' AND pr.category_id IN (%s))', $value),
            'bought_term' => ['EXISTS (SELECT 1 ' . self::LINES . ' AND EXISTS (SELECT 1 FROM product_terms pt WHERE pt.product_id = pr.id AND pt.term_id IN (' . Db::in($value) . ')))', $value],
            'bought_product' => ['EXISTS (SELECT 1 ' . self::LINES . ' AND oi.product_id IN (' . Db::in($value) . '))', $value],
            'bought_ebook' => ['EXISTS (SELECT 1 ' . self::LINES . " AND oi.type = 'digital')", []],
            'cart' => ['EXISTS (SELECT 1 FROM carts c JOIN cart_items ci ON ci.cart_id = c.id WHERE c.user_id = p.user_id)', []],
            'wishlist' => ['EXISTS (SELECT 1 FROM wishlists w WHERE w.user_id = p.user_id)', []],
            'opened' => $since('e.last_open_at'),
            'clicked' => $since('e.last_click_at'),
            'ordered_since' => ['EXISTS (SELECT 1 ' . self::ORDERS . ' AND o.placed_at >= ? AND o.id <> ?)', [$run['created_at'] ?? null, $run['known_order'] ?? 0]],
            'opened_last' => ['COALESCE((SELECT s.opened_at IS NOT NULL FROM email_sends s WHERE s.run_id = ? ORDER BY s.id DESC LIMIT 1), 0)', [$runId]],
            'clicked_last' => ['COALESCE((SELECT s.clicked_at IS NOT NULL FROM email_sends s WHERE s.run_id = ? ORDER BY s.id DESC LIMIT 1), 0)', [$runId]],
            'coupon_used' => ['EXISTS (SELECT 1 FROM coupons co WHERE co.id = ? AND co.used_count > 0)', [$context['coupon_id'] ?? null]],
            'consent' => ["(COALESCE(u.marketing_opt_in, 0) = 1 OR COALESCE(n.status = 'subscribed', 0))", []],
            'whatsapp_consent' => ['COALESCE(u.whatsapp_marketing_opt_in, 0) = 1', []],
            'order_value' => $number('COALESCE((SELECT o.grand_total FROM orders o WHERE o.id = ?), 0)', [$orderId]),
            'order_category' => self::inCategories('EXISTS (SELECT 1 FROM order_items oi JOIN products pr ON pr.id = oi.product_id WHERE oi.order_id = ? AND pr.category_id IN (%s))', $value, [$orderId]),
            'order_paid' => ["EXISTS (SELECT 1 FROM orders o WHERE o.id = ? AND o.payment_status = 'paid')", [$orderId]],
            'reviewed' => ['EXISTS (SELECT 1 FROM order_items oi JOIN reviews r ON r.product_id = oi.product_id WHERE oi.order_id = ? AND r.user_id = p.user_id)', [$orderId]],
            'quote_answered' => ["EXISTS (SELECT 1 FROM bulk_quotes q WHERE q.id = ? AND q.status IN ('accepted', 'rejected', 'fulfilled'))", [$context['quote_id'] ?? null]],
        };
    }

    /** @param list<int> $categories including everything below them; deleted ones match nothing */
    private static function inCategories(string $sql, array $categories, array $before = []): array
    {
        $ids = array_merge([], ...array_map(CategoryTree::descendantIds(...), $categories));
        return [sprintf($sql, Db::in($ids)), [...$before, ...$ids]];
    }
}
