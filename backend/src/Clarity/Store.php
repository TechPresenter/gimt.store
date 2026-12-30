<?php
declare(strict_types=1);

namespace Gimt\Clarity;

use DateTimeImmutable;
use Gimt\Core\Db;

/** Writes and deletes the shop's own history of Clarity's numbers. */
final class Store
{
    private const KEEP_DAYS = 400;
    private const KEEP_CALLS = 60;

    /**
     * Replaces one part of a period.
     *
     * @param string|null $lastDay UTC; null = the last 24 hours, of which only the newest are kept
     * @param array{rows: list<array>, is_cut: bool} $answer from Answer::read()
     */
    public static function save(?string $lastDay, int $days, DateTimeImmutable $now, string $part, array $answer): void
    {
        Db::tx(static function () use ($lastDay, $days, $now, $part, $answer): void {
            if ($lastDay === null) {
                Db::delete('clarity_periods', ['last_day' => null]);
            }
            // A period that is there already keeps its end and gives back its id.
            Db::exec('INSERT INTO clarity_periods (last_day, days, ends_at) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id)', [$lastDay, $days, Calls::local($now)]);
            $id = (int) Db::pdo()->lastInsertId();
            Db::delete('clarity_numbers', ['period_id' => $id, 'part' => $part]);
            Db::insertMany('clarity_numbers', array_map(static fn (array $row): array => ['period_id' => $id, 'part' => $part] + $row, $answer['rows']));
            Db::exec("UPDATE clarity_periods SET parts = CONCAT_WS(',', NULLIF(parts, ''), ?), is_cut = IF(? = 'page', ?, is_cut) WHERE id = ?", [$part, $part, $answer['is_cut'], $id]);
        });
    }

    /** For the daily cleanup. Does nothing on a server where "migrate" has not made the tables yet. @return int deleted rows */
    public static function cleanup(): int
    {
        if (Db::value("SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name IN ('clarity_periods', 'clarity_calls')") < 2) {
            return 0;
        }
        return Db::exec('DELETE FROM clarity_periods WHERE last_day < CURDATE() - INTERVAL ? DAY', [self::KEEP_DAYS])
            + Db::exec('DELETE FROM clarity_calls WHERE day < CURDATE() - INTERVAL ? DAY', [self::KEEP_CALLS]);
    }
}
