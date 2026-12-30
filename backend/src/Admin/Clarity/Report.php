<?php
declare(strict_types=1);

namespace Gimt\Admin\Clarity;

use DateTimeImmutable;
use Gimt\Admin\Common\DateRange;
use Gimt\Clarity\Calls;
use Gimt\Clarity\Links;
use Gimt\Clarity\Numbers;
use Gimt\Core\Db;
use Gimt\Store\Seo\Sitemap;
use Gimt\Support\Format;

/** The stored numbers of Clarity for a period, next to the period before. */
final class Report
{
    private const SPLITS = ['device', 'browser', 'os', 'country', 'source'];
    private const SPLIT_ROWS = 30;
    /** Periods that lie completely inside the range. One that reaches over its edge would bring in numbers of other days. */
    private const INSIDE = 'p.last_day <= ? AND p.last_day - INTERVAL (p.days - 1) DAY >= ?';

    private readonly string $sums;

    public function __construct(private readonly DateRange $range)
    {
        $this->sums = Numbers::sums();
    }

    /** ClarityReport without its state */
    public function toArray(): array
    {
        $now = $this->total($this->range);
        $before = $this->total($this->range->previous());
        $change = self::change($now, $before, $this->range->days());
        $splits = $this->splits();
        return [
            'range' => $this->range->toArray(),
            'previous' => $this->range->previous()->toArray(),
            'known_days' => ['now' => $now['days'], 'before' => $before['days']],
            'totals' => $now['totals'],
            'before' => $before['totals'],
            'change' => $change,
            ...$this->days(),
            'latest' => self::latest(),
            'splits' => $splits,
            'insights' => $now['totals'] === null ? [] : Insights::find($now['totals'], $change === null ? null : $before['totals'], $this->pages(), $splits['device']['rows']),
            'links' => Links::all(),
        ];
    }

    /** @return list<array> ClarityPage, in no order */
    public function pages(): array
    {
        $titles = array_column(array_merge(...array_values(Sitemap::data())), 'name', 'path');
        return array_map(
            static fn (array $row): array => ['path' => $row['name'], 'title' => $titles[$row['name']] ?? null] + Numbers::shape($row) + ['heatmap_url' => Links::heatmap($row['name'])],
            $this->rows("n.name, $this->sums", "n.part = 'page' GROUP BY n.name"),
        );
    }

    /** What the list of pages rests on. @return array{known_days: int, is_cut: bool} */
    public function pagesMeta(): array
    {
        $row = Db::one("SELECT SUM(p.days) AS days, MAX(p.is_cut) AS is_cut FROM clarity_periods p WHERE FIND_IN_SET('page', p.parts) AND " . self::INSIDE, self::bounds($this->range));
        return ['known_days' => (int) $row['days'], 'is_cut' => (bool) $row['is_cut']];
    }

    /** ClarityLatest; null when nobody asked for them since yesterday: older numbers are not "the last 24 hours" any more */
    public static function latest(): ?array
    {
        $row = Db::one(
            'SELECT p.ends_at, ' . Numbers::sums() . ' FROM clarity_periods p JOIN clarity_numbers n ON n.period_id = p.id WHERE p.last_day IS NULL AND p.ends_at > ? GROUP BY p.id ORDER BY p.id DESC LIMIT 1',
            [Calls::local(new DateTimeImmutable('-1 day'))],
        );
        return $row === null ? null : ['ends_at' => Format::iso($row['ends_at']), 'numbers' => Numbers::totals($row)];
    }

    /** @return array{days: int, totals: ?array} */
    private function total(DateRange $range): array
    {
        $row = $this->rows("SUM(p.days) AS known, $this->sums", "n.part = 'total'", $range)[0];
        return ['days' => (int) $row['known'], 'totals' => $row['known'] === null ? null : Numbers::totals($row)];
    }

    /** @return array{days: list<array>, blocks: list<array>} ClarityDay[] with a gap for every day that is not known by itself, and ClarityBlock[] */
    private function days(): array
    {
        $single = $blocks = [];
        foreach ($this->rows("p.last_day, p.days, p.ends_at, $this->sums", "n.part = 'total' GROUP BY p.id ORDER BY p.last_day") as $row) {
            $entry = ['ends_at' => Format::iso($row['ends_at']), 'numbers' => Numbers::totals($row)];
            if ($row['days'] === 1) {
                $single[$row['last_day']] = $entry;
            } else {
                $from = (new DateTimeImmutable($row['last_day']))->modify('-' . ($row['days'] - 1) . ' days')->format('Y-m-d');
                $blocks[] = ['from' => $from, 'to' => $row['last_day'], 'days' => $row['days']] + $entry;
            }
        }
        $days = [];
        for ($day = $this->range->from; $day <= $this->range->to; $day = $day->modify('+1 day')) {
            $date = $day->format('Y-m-d');
            $days[] = ['date' => $date, 'label' => $day->format('M d'), 'title' => $day->format('j M Y')] + ($single[$date] ?? ['ends_at' => null, 'numbers' => null]);
        }
        return ['days' => $days, 'blocks' => $blocks];
    }

    /** @return array<string, array{known_days: int, rows: list<array>}> ClaritySplit by dimension */
    private function splits(): array
    {
        $known = implode(', ', array_map(static fn (string $part): string => "SUM(IF(FIND_IN_SET('$part', p.parts), p.days, 0)) AS $part", self::SPLITS));
        $days = Db::one("SELECT $known FROM clarity_periods p WHERE " . self::INSIDE, self::bounds($this->range));
        $splits = array_map(static fn (?string $days): array => ['known_days' => (int) $days, 'rows' => []], $days);
        $rows = $this->rows(
            "n.part, n.name, SUM(SUM(n.sessions)) OVER (PARTITION BY n.part) AS all_sessions, $this->sums",
            "n.part IN ('" . implode("', '", self::SPLITS) . "') GROUP BY n.part, n.name ORDER BY SUM(n.sessions) DESC, n.name",
        );
        foreach ($rows as $row) {
            if (count($splits[$row['part']]['rows']) < self::SPLIT_ROWS) {
                $share = $row['all_sessions'] > 0 ? round(100 * $row['sessions'] / $row['all_sessions'], 1) : 0.0;
                $splits[$row['part']]['rows'][] = ['name' => $row['name'], 'share' => $share] + Numbers::shape($row);
            }
        }
        return $splits;
    }

    /**
     * Percent more or less than before. The number of visits is compared per day, because days can be missing on either
     * side; with less than half of the days known there is nothing to compare.
     */
    private static function change(array $now, array $before, int $length): ?array
    {
        if (2 * min($now['days'], $before['days']) < $length || $now['totals'] === null || $before['totals'] === null) {
            return null;
        }
        $percent = static fn (int|float|null $new, int|float|null $old): ?float => $new === null || $old === null || $old <= 0 ? null : round(100 * ($new - $old) / $old, 1);
        $change = ['sessions' => $percent($now['totals']['sessions'] / $now['days'], $before['totals']['sessions'] / $before['days'])];
        foreach (['visitors_per_day', 'pages_per_session', 'scroll', 'seconds', 'active_seconds'] as $key) {
            $change[$key] = $percent($now['totals'][$key], $before['totals'][$key]);
        }
        foreach (Numbers::TROUBLE as $kind) {
            $change['trouble'][$kind] = $percent($now['totals']['trouble'][$kind]['share'], $before['totals']['trouble'][$kind]['share']);
        }
        return $change;
    }

    /** @param string $condition of the rows, with GROUP BY and ORDER BY when needed */
    private function rows(string $columns, string $condition, ?DateRange $range = null): array
    {
        return Db::all("SELECT $columns FROM clarity_periods p JOIN clarity_numbers n ON n.period_id = p.id WHERE " . self::INSIDE . " AND $condition", self::bounds($range ?? $this->range));
    }

    /** Parameters of INSIDE. @return array{string, string} */
    private static function bounds(DateRange $range): array
    {
        return [$range->toArray()['to'], $range->toArray()['from']];
    }
}
