<?php
declare(strict_types=1);

namespace Gimt\Clarity;

use DateTimeImmutable;
use Gimt\Core\Db;
use Gimt\Support\Integrations;

/**
 * Which days are missing and when they can be fetched.
 *
 * Clarity counts back from the moment of the request, so right after 00:00 UTC "the last 24 hours" are the day that has
 * just ended. The later the request, the more of the next day is in it: after LAST the shop does not ask any more. The
 * next night it asks for two or three days at once, which Clarity answers with one number for all of them. It is stored
 * as one period of so many days. Days further back are lost and stay empty.
 */
final class Schedule
{
    /** UTC: 05:35 to 09:30 in India. */
    private const FIRST = '00:05';
    private const LAST = '04:00';
    private const MAX_DAYS = 3;
    /** Seconds until a failed request is repeated; doubled each time. */
    private const PAUSE = 1800;

    /** Parts in the order of their weight => what Clarity may call the split. Seven requests, so three of the ten are left for the panel. */
    private const PARTS = [
        'total' => [null], 'device' => ['Device'], 'page' => ['URL'], 'source' => ['Source'], 'country' => ['Country/Region', 'Country'], 'browser' => ['Browser'], 'os' => ['OS'],
    ];

    /**
     * What is missing of the period that ended last.
     *
     * @return array{last_day: string, days: int, parts: array<string, list<string|null>>} parts => names to try
     */
    public static function missing(DateTimeImmutable $now): array
    {
        $yesterday = Calls::utc($now)->modify('-1 day')->format('Y-m-d');
        $stored = Db::one('SELECT last_day, days, parts FROM clarity_periods WHERE last_day IS NOT NULL ORDER BY last_day DESC LIMIT 1');
        // Names that Clarity refused as unknown are tried again after a month.
        $refused = Db::column('SELECT dimension FROM clarity_calls WHERE status = 400 AND dimension IS NOT NULL AND at > ? - INTERVAL 30 DAY', [Calls::local($now)]);
        $parts = array_filter(array_map(static fn (array $names): array => array_values(array_diff($names, $refused)), self::PARTS));
        if ($stored !== null && $stored['last_day'] >= $yesterday) {
            return ['last_day' => $stored['last_day'], 'days' => $stored['days'], 'parts' => array_diff_key($parts, array_flip(explode(',', $stored['parts'])))];
        }
        $gap = $stored === null ? 1 : (new DateTimeImmutable($stored['last_day']))->diff(new DateTimeImmutable($yesterday))->days;
        return ['last_day' => $yesterday, 'days' => min(self::MAX_DAYS, $gap), 'parts' => $parts];
    }

    /** When cron asks Clarity again; $now or earlier = it is due. Null without a token. */
    public static function nextAt(DateTimeImmutable $now): ?DateTimeImmutable
    {
        if (Fetch::token() === '') {
            return null;
        }
        $first = Calls::utc($now)->modify(self::FIRST);
        $failed = Db::column("SELECT at FROM clarity_calls WHERE day = ? AND purpose = 'days' AND is_ok = 0 AND (status <> 400 OR dimension IS NULL) ORDER BY number", [Calls::day($now)]);
        $isRefused = $failed !== [] && self::isRefused();
        if ($isRefused || Calls::left($now) === 0 || self::missing($now)['parts'] === []) {
            return $first->modify('+1 day');
        }
        $next = $failed === [] ? $first : (new DateTimeImmutable(end($failed)))->modify('+' . self::PAUSE * 2 ** (count($failed) - 1) . ' seconds');
        return max($next, $now) > $first->modify(self::LAST) ? $first->modify('+1 day') : $next;
    }

    /** Has Clarity refused the token that is saved now? */
    public static function isRefused(): bool
    {
        return (Integrations::row('clarity')['check']['ok'] ?? true) === false;
    }
}
