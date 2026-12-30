<?php
declare(strict_types=1);

namespace Gimt\Analytics;

use Gimt\Admin\Common\Sales;
use Gimt\Core\Db;
use Gimt\Core\FileCache;
use Gimt\Core\RateLimiter;
use Gimt\Core\Request;
use Gimt\Support\Money;

/**
 * Takes what the storefront tells about a page that is open. The same page is told about several times, two messages may
 * arrive together or in the wrong order, and a message may be lost: the highest value counts, and what has an id counts
 * once. The internet address and the user agent are read here and written nowhere.
 */
final class Collector
{
    /** Farthest step of a visit: 0 visit, 1 product, 2 cart, 3 checkout, 4 purchase */
    private const STEPS = ['view_item' => 1, 'add_to_cart' => 2, 'begin_checkout' => 3, 'add_payment_info' => 3, 'purchase' => 4];
    private const MAX_BYTES = 32_768;
    /** In India many phones share one address, in a college or in a mobile network. */
    private const PER_MINUTE = 600;
    private const PER_DAY = 40_000;
    /** Nobody opens more pages in one visit. Every new one is compared with all others of the visit. */
    private const MAX_VIEWS = 1000;

    public static function take(Request $request): void
    {
        $agent = $request->userAgent();
        if (!Counting::isOn() || strlen($request->rawBody()) > self::MAX_BYTES || Agent::isRobot($agent) || Counting::skips($request->ip())) {
            return;
        }
        $batch = Batch::read($request->body());
        if ($batch === null || !self::isWithinLimit($request->ip())) {
            return;
        }
        $owner = Db::value('SELECT s.token FROM visit_views v JOIN visit_sessions s ON s.id = v.session_id WHERE v.token = ?', [$batch->view]);
        if ($owner !== null && $owner !== $batch->visit) {
            return; // a page belongs to one visit
        }
        $visit = Db::tx(static function () use ($batch, $agent, $request): array {
            $visit = self::visit($batch, $agent, $request->ip());
            self::count($batch, $visit);
            return $visit;
        });
        self::clicks($batch, $visit); // on its own, because everybody writes to the same rows
    }

    /** The visit with its row locked, so that messages of one visit are worked on one after the other. */
    private static function visit(Batch $batch, string $agent, string $ip): array
    {
        $find = static fn (): ?array => Db::one('SELECT id, day, views, device, has_arrival FROM visit_sessions WHERE token = ? FOR UPDATE', [$batch->visit]);
        $visit = $find();
        if ($visit !== null && ($visit['has_arrival'] || $batch->arrival === null)) {
            return $visit;
        }
        $about = self::about($batch, $agent, $ip);
        if ($visit === null) {
            $now = date('Y-m-d H:i:s');
            $row = $about + [
                'token' => $batch->visit, 'visitor' => $batch->visitor, 'is_returning' => $batch->isReturning && Counting::recognises(),
                'day' => substr($now, 0, 10), 'started_at' => $now, 'last_at' => $now, 'landing' => $batch->path, 'exit_path' => $batch->path,
            ];
            // The second of two first messages finds the row of the other one.
            Db::exec('INSERT INTO visit_sessions (' . implode(', ', array_keys($row)) . ') VALUES (' . Db::in($row) . ') ON DUPLICATE KEY UPDATE id = id', array_values($row));
        } else {
            // The message of the first page was overtaken by that of the second.
            Db::update('visit_sessions', $about + ['landing' => $batch->path], ['id' => $visit['id']]);
        }
        return $find();
    }

    /** Source, place and device, which stay the same during a visit. */
    private static function about(Batch $batch, string $agent, string $ip): array
    {
        $arrival = $batch->arrival ?? ['referrer' => '', 'tags' => [], 'screen' => 0, 'language' => '', 'timezone' => ''];
        $device = Agent::read($agent, $arrival['screen']);
        return ['has_arrival' => $batch->arrival !== null, 'screen' => $arrival['screen'], 'language' => $arrival['language']]
            + $device + Arrival::read($arrival['tags'], $arrival['referrer'], $device['browser']) + Places::of($ip, $arrival['timezone']);
    }

    /** The page and its goals, and what they add to the visit. */
    private static function count(Batch $batch, array $visit): void
    {
        $page = Db::one('SELECT id, seconds FROM visit_views WHERE token = ?', [$batch->view]);
        $isNew = $page === null;
        if ($isNew && $visit['views'] >= self::MAX_VIEWS) {
            return;
        }
        $page ??= ['id' => self::open($batch, $visit), 'seconds' => 0];
        if (!$isNew) {
            $highest = array_map(static fn (string $name): string => "$name = GREATEST(COALESCE($name, 0), ?)", array_keys($batch->vitals));
            Db::exec(
                'UPDATE visit_views SET seconds = GREATEST(seconds, ?), scroll = GREATEST(scroll, ?), is_missing = GREATEST(is_missing, ?), title = IF(title = \'\', ?, title)' . implode('', array_map(static fn (string $set): string => ", $set", $highest)) . ' WHERE id = ?',
                [$batch->seconds, $batch->scroll, $batch->isMissing, $batch->title, ...array_values($batch->vitals), $page['id']],
            );
        }
        $goals = ['events' => 0, 'step' => $batch->kind === 'product' ? 1 : 0, 'orders' => 0, 'revenue' => 0];
        foreach ($batch->events as $event) {
            $order = $event['name'] === 'purchase' ? self::order($event['order_number']) : null;
            if (($event['name'] === 'purchase' && $order === null) || !self::reach($event, $order, $page['id'], $visit)) {
                continue;
            }
            // Looking at a product is what the page is for: a visit that did nothing else is still a bounce.
            $goals['events'] += (int) ($event['name'] !== 'view_item');
            $goals['step'] = max($goals['step'], self::STEPS[$event['name']] ?? 0);
            $goals['orders'] += (int) ($order !== null);
            $goals['revenue'] += $order['value'] ?? 0;
        }
        // The first page can arrive after the second; then the visit did not end there.
        $isLast = $isNew && ($batch->arrival === null || $visit['views'] === 0);
        Db::exec(
            'UPDATE visit_sessions SET last_at = GREATEST(last_at, NOW()), views = LEAST(views + ?, 65000), seconds = seconds + ?, exit_path = IF(?, ?, exit_path),
                 events = LEAST(events + ?, 65000), step = GREATEST(step, ?), orders = orders + ?, revenue = revenue + ? WHERE id = ?',
            [(int) $isNew, max(0, $batch->seconds - $page['seconds']), $isLast, $batch->path, $goals['events'], $goals['step'], $goals['orders'], $goals['revenue'], $visit['id']],
        );
    }

    /** Writes down a page that was not known yet and returns its id. */
    private static function open(Batch $batch, array $visit): int
    {
        $opened = Db::one('SELECT COALESCE(MAX(path = ?), 0) AS page, COALESCE(MAX(kind = ?), 0) AS kind FROM visit_views WHERE session_id = ?', [$batch->path, $batch->kind, $visit['id']]);
        $slug = $batch->kind === 'product' && preg_match('~^/product/([^/]+)$~', $batch->path, $m) === 1 ? $m[1] : null;
        return Db::insert('visit_views', $batch->vitals + [
            'session_id' => $visit['id'],
            'token' => $batch->view,
            'day' => $visit['day'], // also after midnight: a visit counts for the day on which it began
            'at' => date('Y-m-d H:i:s'),
            'path' => $batch->path,
            'title' => $batch->title,
            'kind' => $batch->kind,
            'product_id' => $slug === null ? null : Db::value('SELECT id FROM products WHERE slug = ?', [$slug]),
            'is_missing' => $batch->isMissing,
            'is_first' => !$opened['page'],
            'is_first_of_kind' => !$opened['kind'],
            'seconds' => $batch->seconds,
            'scroll' => $batch->scroll,
        ]);
    }

    /** False when this event, or this order, is counted already. */
    private static function reach(array $event, ?array $order, int $viewId, array $visit): bool
    {
        return Db::exec(
            'INSERT INTO visit_events (session_id, view_id, token, day, at, name, label, product_id, order_id, value) VALUES (?, ?, ?, ?, NOW(), ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE id = id',
            [$visit['id'], $viewId, $event['id'], $visit['day'], $event['name'], $event['label'], $event['product_id'], $order['id'] ?? null, $order['value'] ?? 0],
        ) === 1;
    }

    /** An order that was really made, and just now. @return array{id: int, value: int}|null */
    private static function order(?string $number): ?array
    {
        $order = $number === null ? null : Db::one('SELECT o.id, o.grand_total FROM orders o WHERE o.order_number = ? AND o.placed_at > NOW() - INTERVAL 48 HOUR AND ' . Sales::COUNTED, [$number]);
        return $order === null ? null : ['id' => $order['id'], 'value' => Money::paise($order['grand_total'])];
    }

    private static function clicks(Batch $batch, array $visit): void
    {
        if ($batch->clicks === []) {
            return;
        }
        $rows = [];
        foreach ($batch->clicks as $target => $count) {
            array_push($rows, $visit['day'], $batch->path, (string) $target, $visit['device'], $count['click'], $count['rage'], $count['dead']);
        }
        Db::exec(
            'INSERT INTO visit_clicks (day, path, target, device, clicks, rage, dead) VALUES ' . implode(', ', array_fill(0, count($batch->clicks), '(?, ?, ?, ?, ?, ?, ?)'))
                . ' ON DUPLICATE KEY UPDATE clicks = clicks + VALUES(clicks), rage = rage + VALUES(rage), dead = dead + VALUES(dead)',
            $rows,
        );
    }

    /** The limiter keeps a hash of the address for a day at most. It is mixed with a number that is thrown away every day, so that nobody can find the address again. */
    private static function isWithinLimit(string $ip): bool
    {
        $salt = FileCache::remember('analytics:salt', 86_400, static fn (): string => bin2hex(random_bytes(16)));
        $network = hash('sha256', $salt . RateLimiter::network($ip));
        return RateLimiter::allow('visits', $network, self::PER_MINUTE, 60) && RateLimiter::allow('visits-day', $network, self::PER_DAY, 86_400);
    }
}
