<?php
declare(strict_types=1);

namespace Gimt\Seed;

use Gimt\Core\Db;

/** Reviews by customers who received the product, put together from the remarks in content/reviews. */
final class Reviews
{
    private const APPROVED = 350;
    private const PENDING = 8;
    private const RATINGS = [5 => 58, 4 => 29, 3 => 9, 2 => 3, 1 => 1];

    private readonly Dice $dice;
    private readonly array $texts;
    /** @var array<string, string> category slug => group of remarks */
    private array $groups = [];
    /** @var array<string, list<array{string, string}>> unhappy remarks with the answer of the store, each used once */
    private array $critical;
    /** @var array<string, true> */
    private array $used = [];

    private function __construct()
    {
        $this->dice = new Dice(350);
        $this->texts = Data::load('content/reviews');
        $this->critical = array_map(fn (array $texts): array => $this->dice->some($texts, count($texts)), $this->texts['critical']);
        foreach ($this->texts['groups'] as $group => [$categories]) {
            $this->groups += array_fill_keys($categories, $group);
        }
    }

    public static function run(): string
    {
        return (new self())->write();
    }

    private function write(): string
    {
        $purchases = Db::all(
            "SELECT i.id AS order_item_id, i.product_id, i.sku, i.type, o.user_id, u.name, u.avatar, o.delivered_at, p.is_book, c.slug AS category
             FROM order_items i JOIN orders o ON o.id = i.order_id JOIN users u ON u.id = o.user_id JOIN products p ON p.id = i.product_id JOIN categories c ON c.id = p.category_id
             WHERE o.status = 'delivered' AND i.returned_qty = 0 AND o.delivered_at < NOW() - INTERVAL 1 DAY ORDER BY o.delivered_at, i.id",
        );
        // One review per customer and product, about the first purchase.
        $unique = [];
        foreach ($purchases as $purchase) {
            $unique["{$purchase['user_id']}-{$purchase['product_id']}"] ??= $purchase;
        }
        $featured = $this->featured($unique);
        $rest = array_diff_key($unique, $featured);
        $rows = array_values(array_map(fn (array $purchase): array => $this->featuredRow($purchase), $featured));
        foreach ($this->dice->some($rest, self::APPROVED + self::PENDING - count($rows)) as $purchase) {
            $rows[] = $this->row($purchase);
        }
        usort($rows, static fn (array $a, array $b): int => $a['created_at'] <=> $b['created_at']);
        // The newest ones still wait for approval.
        $waiting = 0;
        for ($i = count($rows) - 1; $waiting < self::PENDING; $i--) {
            if (!$rows[$i]['is_featured']) {
                $rows[$i] = ['status' => 'pending', 'admin_reply' => null] + $rows[$i];
                $waiting++;
            }
        }
        Db::insertMany('reviews', $rows);
        return count($rows) - $waiting . " approved, $waiting pending, " . count($featured) . ' on the home page';
    }

    /** The purchase behind each homepage review, from a different customer with a picture each time. */
    private function featured(array $purchases): array
    {
        $found = $users = [];
        foreach (array_keys($this->texts['featured']) as $sku) {
            foreach ($purchases as $key => $purchase) {
                if ($purchase['sku'] === $sku && $purchase['avatar'] !== null && !isset($users[$purchase['user_id']])) {
                    $found[$key] = $purchase;
                    $users[$purchase['user_id']] = true;
                    break;
                }
            }
        }
        return $found;
    }

    private function featuredRow(array $purchase): array
    {
        [$rating, $title, $body] = $this->texts['featured'][$purchase['sku']];
        return $this->shape($purchase, $rating, $title, $body, isFeatured: true);
    }

    private function row(array $purchase): array
    {
        $rating = $this->dice->weighted(self::RATINGS);
        $kind = $purchase['type'] === 'digital' ? 'digital' : ($purchase['is_book'] ? 'book' : 'goods');
        if ($rating <= 2 && $this->critical[$kind] === []) {
            $rating = 3;
        }
        if ($rating <= 2) {
            [$body, $reply] = array_pop($this->critical[$kind]);
            return $this->shape($purchase, $rating, $this->dice->pick($this->texts['titles'][$rating]), $body, $reply);
        }
        // Some customers only leave stars.
        $body = $this->dice->chance(8) ? null : $this->body($purchase, $rating);
        $title = $body !== null && $this->dice->chance(75) ? $this->dice->pick($this->texts['titles'][$rating]) : null;
        return $this->shape($purchase, $rating, $title, $body);
    }

    private function body(array $purchase, int $rating): string
    {
        [, $points, $complaints] = $this->texts['groups'][$this->groups[$purchase['category']]];
        $specific = $this->texts['specific'][$purchase['category']] ?? $points;
        $isDigital = $purchase['type'] === 'digital';
        $complaints = $isDigital ? $complaints : [...$complaints, ...$this->texts['general_complaints']];
        // A few attempts to avoid the same review twice.
        for ($attempt = 0; $attempt < 12; $attempt++) {
            $parts = [$this->dice->pick($specific)];
            if ($rating > 3 && $this->dice->chance(45)) {
                $parts[] = $this->dice->pick($points);
            }
            if ($rating === 3 || ($rating === 4 && $this->dice->chance(55))) {
                $parts[] = $this->dice->pick($complaints);
            }
            if ($rating > 3 && $this->dice->chance(40)) {
                $parts[] = $this->dice->pick($this->texts[$isDigital ? 'general_digital' : 'general']);
            }
            $body = implode(' ', array_unique($parts));
            if (!isset($this->used[$body])) {
                break;
            }
        }
        $this->used[$body] = true;
        return $body;
    }

    private function shape(array $purchase, int $rating, ?string $title, ?string $body, ?string $reply = null, bool $isFeatured = false): array
    {
        $delivered = strtotime($purchase['delivered_at']);
        $written = date('Y-m-d H:i:s', $delivered + (int) ((time() - $delivered) * (0.1 + 0.8 * $this->dice->fraction() ** 2)));
        return [
            'product_id' => $purchase['product_id'],
            'user_id' => $purchase['user_id'],
            'order_item_id' => $purchase['order_item_id'],
            'author_name' => $purchase['name'],
            'rating' => $rating,
            'title' => $title,
            'body' => $body,
            'status' => 'approved',
            'is_verified' => true,
            'is_featured' => $isFeatured,
            'is_demo' => true,
            'admin_reply' => $reply,
            'created_at' => $written,
            'updated_at' => $written,
        ];
    }
}
