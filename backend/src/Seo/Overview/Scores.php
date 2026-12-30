<?php
declare(strict_types=1);

namespace Gimt\Seo\Overview;

use Gimt\Core\Db;
use Gimt\Seo\Audit\Problems;
use Gimt\Seo\ProductData;
use Gimt\Seo\SpeedTests;

/**
 * Four marks from 0 to 100, each from data the shop has; null while there is none.
 *
 * Technology: the site check with its technical problems only, counted as the site check does (a page starts with 100 and
 *             loses 30, 8 or 2 points for a kind of problem; problems of the whole site count at the end).
 * Content:    half the same with the problems of titles, descriptions and texts, half the share of active products that
 *             lack neither description, picture, ISBN nor a title of fitting length.
 * Speed:      average of the last tests on a phone, one for each kind of page, not older than 60 days.
 * Visibility: half the share of indexed pages among the checked ones, half the visibility of the followed search words.
 * All:        the average of the marks that exist.
 */
final class Scores
{
    private const SPEED_DAYS = 60;

    /**
     * @param array|null $indexing from Overview::indexing()
     * @param array|null $rankings from Overview::rankings()
     * @return array{technology: ?int, content: ?int, speed: ?int, visibility: ?int, all: ?int}
     */
    public static function all(?int $audit, ?array $indexing, ?array $rankings): array
    {
        $indexed = ($indexing['checked'] ?? 0) === 0 ? null : 100 * $indexing['indexed'] / $indexing['checked'];
        $scores = [
            'technology' => $audit === null ? null : self::audit($audit, false),
            'content' => self::average([$audit === null ? null : self::audit($audit, true), ProductData::complete()]),
            'speed' => self::speed(),
            'visibility' => self::average([$indexed, $rankings['totals']['visibility'] ?? null]),
        ];
        return array_map(static fn (?float $score): ?int => $score === null ? null : (int) round($score), $scores + ['all' => self::average(array_values($scores))]);
    }

    /** The mark of a site check from its problems of texts, or from all others. */
    private static function audit(int $audit, bool $isText): ?float
    {
        $pages = Db::column('SELECT id FROM seo_audit_pages WHERE audit_id = ? AND score IS NOT NULL', [$audit]);
        if ($pages === []) {
            return null;
        }
        $loss = array_fill_keys($pages, 0);
        $site = 0;
        foreach (Db::all('SELECT DISTINCT page_id, code FROM seo_audit_issues WHERE audit_id = ?', [$audit]) as ['page_id' => $page, 'code' => $code]) {
            if (!isset(Problems::ALL[$code]) || in_array($code, Problems::TEXTS, true) !== $isText) {
                continue;
            }
            $points = in_array($code, ['page_error', 'page_missing'], true) ? 100 : Problems::POINTS[Problems::severity($code)];
            if ($page === null) {
                $site += $points;
            } elseif (isset($loss[$page])) {
                $loss[$page] += $points;
            }
        }
        return max(0, array_sum(array_map(static fn (int $points): int => max(0, 100 - $points), $loss)) / count($pages) - $site);
    }

    private static function speed(): ?float
    {
        $paths = array_column(SpeedTests::templates(), 'path');
        return self::average(array_map('floatval', Db::column(
            "SELECT score FROM seo_speed_tests WHERE id IN (
                SELECT MAX(id) FROM seo_speed_tests WHERE status = 'done' AND strategy = 'mobile' AND finished_at > NOW() - INTERVAL ? DAY AND path IN (" . Db::in($paths) . ') GROUP BY path
             )',
            [self::SPEED_DAYS, ...$paths],
        )));
    }

    /** @param list<?float> $parts */
    private static function average(array $parts): ?float
    {
        $known = array_filter($parts, static fn (?float $part): bool => $part !== null);
        return $known === [] ? null : array_sum($known) / count($known);
    }
}
