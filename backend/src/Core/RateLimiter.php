<?php
declare(strict_types=1);

namespace Gimt\Core;

/** Fixed-window counters in rate_limits. Call outside transactions, or a rollback forgets the hit. */
final class RateLimiter
{
    /** Counts one attempt and throws rate_limited once more than $max happen within $seconds. */
    public static function hit(string $action, string $identity, int $max, int $seconds): void
    {
        $state = self::count($action, $identity, $seconds);
        if ($state['hits'] > $max) {
            throw ApiException::rateLimited($state['retry_after']);
        }
    }

    /** Counts one attempt; false when over the limit. For limits that must stay invisible. */
    public static function allow(string $action, string $identity, int $max, int $seconds): bool
    {
        return self::count($action, $identity, $seconds)['hits'] <= $max;
    }

    /** Counts one attempt and returns how many there were within $seconds. For limits with consequences of their own. */
    public static function add(string $action, string $identity, int $seconds): int
    {
        return self::count($action, $identity, $seconds)['hits'];
    }

    /** Takes one counted attempt back, for limits that should count failures only. */
    public static function release(string $action, string $identity): void
    {
        Db::exec('UPDATE rate_limits SET hits = hits - 1 WHERE bucket = ? AND hits > 0', [self::bucket($action, $identity)]);
    }

    /** Forgets earlier attempts, e.g. after a successful login. */
    public static function clear(string $action, string $identity): void
    {
        Db::delete('rate_limits', ['bucket' => self::bucket($action, $identity)]);
    }

    /** @return array{hits: int, retry_after: int} */
    private static function count(string $action, string $identity, int $seconds): array
    {
        $bucket = self::bucket($action, $identity);
        Db::exec(
            'INSERT INTO rate_limits (bucket, hits, reset_at) VALUES (?, 1, NOW() + INTERVAL ? SECOND)
             ON DUPLICATE KEY UPDATE hits = IF(reset_at <= NOW(), 1, hits + 1),
                                     reset_at = IF(reset_at <= NOW(), NOW() + INTERVAL ? SECOND, reset_at)',
            [$bucket, $seconds, $seconds],
        );
        $row = Db::one('SELECT hits, GREATEST(1, TIMESTAMPDIFF(SECOND, NOW(), reset_at)) AS retry_after FROM rate_limits WHERE bucket = ?', [$bucket]);
        return ['hits' => (int) ($row['hits'] ?? 1), 'retry_after' => (int) ($row['retry_after'] ?? $seconds)];
    }

    /**
     * One internet connection usually owns a whole IPv6 /64, so an IPv6 address counts as its network.
     * Applied to every identity; needed by hand only when an address is part of a longer one.
     */
    public static function network(string $ip): string
    {
        if (!filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV6)) {
            return $ip;
        }
        $bytes = inet_pton($ip);
        $isMappedIpv4 = str_starts_with($bytes, str_repeat("\0", 10) . "\xff\xff");
        return inet_ntop($isMappedIpv4 ? substr($bytes, 12) : substr($bytes, 0, 8) . str_repeat("\0", 8));
    }

    private static function bucket(string $action, string $identity): string
    {
        return hash('sha256', $action . '|' . mb_strtolower(self::network($identity)));
    }
}
