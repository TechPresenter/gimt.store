<?php
declare(strict_types=1);

namespace Gimt\Analytics;

use Gimt\Core\Db;
use Gimt\Core\FileCache;
use Gimt\Support\Settings;

/** Single visits are kept for some months. Before they are deleted, the totals of their days go to visit_days and stay. */
final class Archive
{
    private const PORTION = 2000;
    /** Cron has more to do; the next run goes on. */
    private const SECONDS = 20;

    /**
     * The last day of which only the totals are left. Its single visits, and those of all days before, are not to be
     * counted any more, even while some of them still wait to be deleted.
     */
    public static function until(): ?string
    {
        return Db::value('SELECT MAX(day) FROM visit_days');
    }

    /** For "console cleanup"; returns how many rows were deleted. */
    public static function run(): int
    {
        if (Db::value("SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'visit_days'") === 0) {
            return 0; // a shop whose database has not been updated yet
        }
        Db::exec(
            'INSERT INTO visit_days (day, visitors, sessions, views, bounces, returning_visits, seconds, conversions, orders, revenue)
             SELECT s.day, COUNT(DISTINCT s.visitor), COUNT(*), SUM(s.views), SUM(s.views = 1 AND s.events = 0), SUM(s.is_returning), SUM(s.seconds), SUM(s.orders > 0), SUM(s.orders), SUM(s.revenue)
             FROM visit_sessions s WHERE s.day < CURDATE() - INTERVAL ? MONTH AND s.day > ? GROUP BY s.day',
            [Settings::get('counting.keep_months'), self::until() ?? '2000-01-01'],
        );
        $until = self::until();
        $deleted = $until === null ? 0 : self::delete('day <= ?', [$until], microtime(true) + self::SECONDS);
        FileCache::flush('visits'); // reports made before
        return $deleted;
    }

    /** Everything that was ever counted. Reports the team has saved stay. */
    public static function clear(): void
    {
        set_time_limit(600);
        ignore_user_abort(true);
        self::delete('day <= ?', [date('Y-m-d')], INF);
        Db::exec('DELETE FROM visit_days');
        FileCache::flush('visits');
    }

    /** In portions, so that nobody waits for a lock. Pages and goals go with their visit. */
    private static function delete(string $condition, array $params, float $end): int
    {
        $deleted = 0;
        foreach (['visit_sessions', 'visit_clicks'] as $table) {
            do {
                $rows = Db::exec("DELETE FROM $table WHERE $condition LIMIT " . self::PORTION, $params);
                $deleted += $rows;
            } while ($rows === self::PORTION && microtime(true) < $end);
        }
        return $deleted;
    }
}
