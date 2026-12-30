<?php
declare(strict_types=1);

namespace Gimt\Support;

use Gimt\Core\App;
use Gimt\Core\Db;
use Gimt\Core\Logger;
use Gimt\Core\Request;
use Gimt\Core\Response;

/**
 * Who changed what in the admin panel. Every admin write calls log().
 *
 * Old and new values come by themselves: while an admin request runs, Db tells about every row that is about to change
 * (watch), and log() compares the row of its entity with what it was. Values that are not a row of their own, such as
 * settings, are handed over with note() or compare() by the class that saves them.
 */
final class Audit
{
    /** entity => table with its row. An entity that is missing here is written down without old and new values. */
    private const TABLES = [
        'author' => 'authors', 'brand' => 'brands', 'bulk_quote' => 'bulk_quotes', 'category' => 'categories', 'collection' => 'collections',
        'coupon' => 'coupons', 'courier_booking' => 'courier_bookings', 'customer' => 'users', 'deal' => 'deals', 'design_block' => 'design_blocks', 'design_theme' => 'design_themes',
        'ebook' => 'digital_files', 'email_campaign' => 'email_campaigns', 'email_flow' => 'email_flows', 'email_segment' => 'email_segments',
        'expense' => 'expenses', 'faq' => 'faqs', 'media' => 'media', 'message' => 'contact_messages', 'order' => 'orders', 'page' => 'pages',
        'payment' => 'payments', 'payout' => 'vendor_payouts', 'pincode' => 'pincode_rules', 'post' => 'blog_posts', 'product' => 'products',
        'purchase' => 'purchases', 'redirect' => 'redirects', 'return' => 'return_requests', 'review' => 'reviews', 'script' => 'custom_scripts',
        'security_incident' => 'security_incidents', 'seo_backlink' => 'seo_backlinks', 'seo_keyword' => 'seo_keywords', 'seo_miss' => 'seo_misses',
        'seo_override' => 'seo_overrides', 'shipment' => 'shipments', 'shipping_method' => 'shipping_methods', 'staff' => 'users',
        'subscriber' => 'newsletter_subscribers', 'term' => 'terms', 'user' => 'users', 'vendor' => 'vendors', 'visit_report' => 'visit_reports',
    ];
    /** Columns that say nothing to a reader. */
    private const QUIET = ['id', 'created_at', 'updated_at', 'search_text', 'open_key', 'alerted_at', 'open_order_id', 'label_url', 'label_file', 'checked_at', 'next_check_at', 'failures'];
    private const MAX_FIELDS = 60;
    private const MAX_TEXT = 300;

    private static bool $isWatching = false;
    /** @var array<string, ?array> "table:id" => the row before this request touched it, null = it did not exist */
    private static array $before = [];
    /** @var array<string, array{field: string, from: ?string, to: ?string}> */
    private static array $notes = [];

    /** Middleware of the whole API; listens only while staff change something. */
    public static function watch(Request $request, callable $next): Response
    {
        if (in_array($request->method, ['GET', 'HEAD'], true) || !str_starts_with($request->path, App::API . '/admin/')) {
            return $next($request);
        }
        [self::$isWatching, self::$before, self::$notes] = [true, [], []];
        Db::watch(self::remember(...));
        try {
            return $next($request);
        } finally {
            Db::watch(null);
            self::$isWatching = false;
        }
    }

    /**
     * Audit::log($request, 'product.update', 'product', 12, 'Changed price of Indian Polity')
     *
     * @param Request|null $request null for console commands
     * @param array $data more to keep with the entry; secret-looking keys are removed
     */
    public static function log(?Request $request, string $action, ?string $entity = null, int|string|null $entityId = null, ?string $summary = null, array $data = []): void
    {
        $changes = self::changes($entity, $entityId);
        $data = Logger::redact($data + ($changes === [] ? [] : ['changes' => $changes]));
        Db::insert('audit_logs', [
            'user_id' => $request?->admin['id'] ?? null,
            'action' => $action,
            'entity' => $entity,
            'entity_id' => $entityId === null ? null : (string) $entityId,
            'summary' => $summary === null ? null : mb_substr($summary, 0, 300),
            'data' => $data === [] ? null : $data,
            'ip' => $request?->ip(),
        ]);
    }

    /** One changed value for the next log(), e.g. of a setting. Of a secret only that it changed. */
    public static function note(string $field, mixed $from, mixed $to): void
    {
        [$old, $new] = [self::text($from), self::text($to)];
        if (!self::$isWatching || $old === $new) {
            return;
        }
        // A transaction that is run again after a deadlock notes the same thing twice; the later one replaces the first.
        self::$notes[$field] = Logger::isSecret($field) ? self::secret($field) : self::excerpt($field, $old, $new);
    }

    /** Notes what differs between two groups of values: "seller.state". Lists count as one value. */
    public static function compare(array $before, array $after, string $prefix = ''): void
    {
        foreach ($after as $key => $value) {
            $old = $before[$key] ?? null;
            if (is_array($value) && $value !== [] && !array_is_list($value)) {
                self::compare(is_array($old) ? $old : [], $value, "$prefix$key.");
            } else {
                self::note("$prefix$key", $old, $value);
            }
        }
    }

    /**
     * The changes of a stored entry for reading; the one place that knows how they are kept.
     *
     * @return list<array{field: string, from: ?string, to: ?string}> AuditDetail.changes in security.ts
     */
    public static function readable(?string $data): array
    {
        $changes = Format::json($data)['changes'] ?? null;
        $lines = [];
        foreach (is_array($changes) ? $changes : [] as $change) {
            // The switches of the website write their own list: {key, from, to, devices?: {from, to}}
            $field = $change['field'] ?? Features::all()[$change['key'] ?? '']['label'] ?? $change['key'] ?? null;
            if (!is_string($field)) {
                continue;
            }
            $isYesNo = preg_match('/(^|\.)(is|has)_|_opt_in$/', $field) === 1;
            $read = static fn (mixed $value): ?string => $isYesNo && in_array($value, ['0', '1'], true) ? self::text($value === '1') : self::text($value);
            $label = ucfirst(strtr(preg_replace('/(^|\.)is_/', '$1', $field), ['_' => ' ', '.' => ' › ']));
            [$from, $to] = [$read($change['from'] ?? null), $read($change['to'] ?? null)];
            if ($from !== $to) {
                $lines[] = ['field' => $label, 'from' => $from, 'to' => $to];
            }
            if (isset($change['devices'])) {
                $lines[] = ['field' => "$label, devices", 'from' => self::text($change['devices']['from'] ?? null), 'to' => self::text($change['devices']['to'] ?? null)];
            }
        }
        return $lines;
    }

    // ── Internals ───────────────────────────────────────────

    /** Db is about to change this row. Only the first time counts: later the request sees its own work. */
    private static function remember(string $table, int $id, bool $isNew): void
    {
        if (in_array($table, self::TABLES, true) && !array_key_exists("$table:$id", self::$before)) {
            self::$before["$table:$id"] = $isNew ? null : self::row($table, $id);
        }
    }

    private static function row(string $table, int $id): ?array
    {
        return Db::one("SELECT * FROM `$table` WHERE id = ?", [$id]);
    }

    /** What has changed since the last entry about the same thing. */
    private static function changes(?string $entity, int|string|null $id): array
    {
        [$changes, self::$notes] = [array_values(self::$notes), []];
        $table = self::TABLES[$entity ?? ''] ?? null;
        $key = "$table:$id";
        if ($table === null || !array_key_exists($key, self::$before)) {
            return array_slice($changes, 0, self::MAX_FIELDS);
        }
        $before = self::$before[$key];
        $after = self::$before[$key] = self::row($table, (int) $id);
        foreach (array_keys(array_diff_key($after ?? $before ?? [], array_flip(self::QUIET))) as $field) {
            [$old, $new] = [self::text($before[$field] ?? null), self::text($after[$field] ?? null)];
            // Of a new or a deleted row, empty fields are left out.
            if ($old === $new || ($before === null && $new === '') || ($after === null && $old === '')) {
                continue;
            }
            $changes[] = Logger::isSecret($field) ? self::secret($field) : self::excerpt($field, $old, $new);
        }
        return array_slice($changes, 0, self::MAX_FIELDS);
    }

    private static function text(mixed $value): ?string
    {
        return match (true) {
            $value === null => null,
            is_bool($value) => $value ? 'yes' : 'no',
            is_array($value) => $value !== [] && array_is_list($value) && array_filter($value, is_array(...)) === []
                ? implode(', ', array_map(static fn (mixed $item): string => (string) self::text($item), $value))
                : json_encode($value, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR),
            default => (string) $value,
        };
    }

    private static function secret(string $field): array
    {
        return ['field' => $field, 'from' => null, 'to' => 'changed'];
    }

    /** Long texts are cut to the part where they differ, or both sides could look the same. */
    private static function excerpt(string $field, ?string $from, ?string $to): array
    {
        $start = 0;
        if ($from !== null && $to !== null && max(mb_strlen($from), mb_strlen($to)) > self::MAX_TEXT) {
            // XOR gives zero bytes as far as both are the same.
            $start = max(0, mb_strlen(mb_strcut($from, 0, strspn($from ^ $to, "\0"))) - 60);
        }
        $cut = static fn (?string $text): ?string => $text === null ? null : ($start > 0 ? '…' : '') . mb_strimwidth(mb_substr($text, $start), 0, self::MAX_TEXT, '…');
        return ['field' => $field, 'from' => $cut($from), 'to' => $cut($to)];
    }
}
