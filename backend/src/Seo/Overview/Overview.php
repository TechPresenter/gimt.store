<?php
declare(strict_types=1);

namespace Gimt\Seo\Overview;

use DateTimeImmutable;
use Gimt\Core\Db;
use Gimt\Seo\Google\ChromeReport;
use Gimt\Seo\Indexing\States;
use Gimt\Seo\Rankings\Board;
use Gimt\Seo\Tables;
use Gimt\Support\Format;

/** Short summaries for the first page of the suite, from stored data only: no other service is asked. */
final class Overview
{
    private const STATES = 4;
    private const NEAR_WORDS = 5;

    /**
     * Visits from search engines on whole days up to yesterday, and on as many days before.
     *
     * @return array|null null while the shop does not count visits
     */
    public static function organic(int $days): ?array
    {
        if (!Tables::has('visit_sessions')) {
            return null;
        }
        $today = new DateTimeImmutable('today');
        [$from, $before] = [$today->modify("-$days days")->format('Y-m-d'), $today->modify('-' . 2 * $days . ' days')->format('Y-m-d')];
        $first = Db::value('SELECT MIN(day) FROM visit_sessions');
        if ($first === null || $first >= $today->format('Y-m-d')) {
            return null;
        }
        $sum = static fn (string $from, string $to): array => Db::one("SELECT COUNT(*) AS visits, COALESCE(SUM(orders), 0) AS orders, COALESCE(SUM(revenue), 0) AS revenue FROM visit_sessions WHERE channel = 'search' AND day >= ? AND day < ?", [$from, $to]);
        $shape = static fn (array $row): array => ['visits' => $row['visits'], 'orders' => (int) $row['orders'], 'revenue' => $row['revenue'] / 100];
        $byDay = Db::pairs("SELECT day, COUNT(*) FROM visit_sessions WHERE channel = 'search' AND day >= ? AND day < ? GROUP BY day", [$from, $today->format('Y-m-d')]);
        return [
            'from' => $from,
            'to' => $today->modify('-1 day')->format('Y-m-d'),
            'now' => $shape($sum($from, $today->format('Y-m-d'))),
            'before' => $first <= $before ? $shape($sum($before, $from)) : null,
            'series' => array_map(static function (int $i) use ($from, $byDay): array {
                $day = (new DateTimeImmutable($from))->modify("+$i days")->format('Y-m-d');
                return ['day' => $day, 'visits' => $byDay[$day] ?? 0];
            }, range(0, $days - 1)),
        ];
    }

    /** Clicks in Google up to its last finished day, as the ranking work has stored them. */
    public static function google(int $days): ?array
    {
        $until = Tables::has('seo_search_days') ? Board::until() : null;
        if ($until === null) {
            return null;
        }
        $sum = static function (int $ago) use ($until, $days): ?array {
            $row = Db::one(
                'SELECT COUNT(*) AS days, SUM(clicks) AS clicks, SUM(impressions) AS impressions, SUM(position * impressions) / NULLIF(SUM(IF(position IS NULL, 0, impressions)), 0) AS position
                 FROM seo_search_days WHERE day <= ? - INTERVAL ? DAY AND day > ? - INTERVAL ? DAY',
                [$until, $ago, $until, $ago + $days],
            );
            return $row['days'] < $days ? null : ['clicks' => (int) $row['clicks'], 'impressions' => (int) $row['impressions'], 'position' => $row['position'] === null ? null : round((float) $row['position'], 1)];
        };
        return [
            'from' => (new DateTimeImmutable($until))->modify('-' . ($days - 1) . ' days')->format('Y-m-d'),
            'to' => $until,
            'now' => $sum(0),
            'before' => $sum($days),
            'series' => Db::all('SELECT day, clicks, impressions FROM seo_search_days WHERE day <= ? AND day > ? - INTERVAL ? DAY ORDER BY day', [$until, $until, $days]),
        ];
    }

    /** @return array|null null while no words are followed */
    public static function rankings(): ?array
    {
        $words = Tables::has('seo_keywords') ? Board::words() : [];
        if ($words === []) {
            return null;
        }
        $summary = Board::summary(1);
        $count = static fn (callable $is): int => count(array_filter($words, $is));
        $near = array_filter($words, static fn (array $word): bool => Board::isNear($word['position']));
        usort($near, static fn (array $a, array $b): int => $b['impressions'] <=> $a['impressions']);
        return [
            'words' => count($words),
            'until' => Board::until(),
            'totals' => $summary['totals'],
            'week_before' => $summary['week_before'],
            'better' => $count(static fn (array $word): bool => ($word['change_7d'] ?? 0) > 0),
            'worse' => $count(static fn (array $word): bool => ($word['change_7d'] ?? 0) < 0),
            'warnings' => $count(static fn (array $word): bool => $word['warning'] !== null),
            'near' => count($near),
            'near_words' => array_map(static fn (array $word): array => array_intersect_key($word, ['id' => 1, 'phrase' => 1, 'position' => 1, 'impressions' => 1]), array_slice($near, 0, self::NEAR_WORDS)),
        ];
    }

    /** @return array{pages: int, checked: int, indexed: int, states: list<array>}|null null while no page was checked */
    public static function indexing(): ?array
    {
        $counts = Tables::has('seo_index_pages') ? Db::pairs('SELECT state, COUNT(*) FROM seo_index_pages GROUP BY state') : [];
        $checked = array_diff_key($counts, ['waiting' => 1]);
        if ($checked === []) {
            return null;
        }
        $problems = array_diff_key(array_intersect_key(States::ALL, $checked), ['indexed' => 1]);
        return [
            'pages' => array_sum($counts),
            'checked' => array_sum($checked),
            'indexed' => $counts['indexed'] ?? 0,
            'states' => array_slice(array_map(static fn (string $state): array => States::describe($state) + ['count' => $counts[$state]], array_keys($problems)), 0, self::STATES),
        ];
    }

    /** @return array{links: int, websites: int, new_30d: int, lost_30d: int}|null null while no link is known */
    public static function backlinks(): ?array
    {
        $row = Tables::has('seo_backlinks') ? Db::one(
            "SELECT COUNT(*) AS known, SUM(state <> 'lost') AS links, COUNT(DISTINCT IF(state <> 'lost', domain, NULL)) AS websites,
                SUM(state <> 'lost' AND first_seen_at >= NOW() - INTERVAL 30 DAY) AS new_30d, SUM(state = 'lost' AND lost_at >= NOW() - INTERVAL 30 DAY) AS lost_30d
             FROM seo_backlinks WHERE is_removed = 0",
        ) : ['known' => 0];
        return $row['known'] === 0 ? null : array_map('intval', array_diff_key($row, ['known' => 1]));
    }

    /** What visitors with a phone measured on the whole shop. @return array{to: ?string, metrics: list<array>}|null */
    public static function vitals(): ?array
    {
        $numbers = Tables::has('seo_field_data') ? Format::json(Db::value("SELECT numbers FROM seo_field_data WHERE path = '' AND device = 'phone'")) : [];
        $metrics = array_values(array_filter($numbers['metrics'] ?? [], static fn (array $metric): bool => in_array($metric['name'], ChromeReport::CORE, true)));
        return $metrics === [] ? null : ['to' => $numbers['to'], 'metrics' => $metrics];
    }
}
