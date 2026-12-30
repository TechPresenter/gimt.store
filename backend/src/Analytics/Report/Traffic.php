<?php
declare(strict_types=1);

namespace Gimt\Analytics\Report;

use Gimt\Analytics\Archive;
use Gimt\Analytics\Counting;
use Gimt\Core\Db;
use Gimt\Support\Money;

/**
 * The numbers of a period and of the one before: totals, chart, and split by anything. All of them come from the same
 * selection of visits, so they add up. Days whose single visits are gone have only totals, and only without a filter.
 */
final class Traffic
{
    /** Over the rows of source(): "one" is 1 in one row of every visit. */
    private const SUMS = 'COUNT(DISTINCT w.visitor) AS visitors, SUM(w.one) AS sessions, SUM(w.views) AS views, SUM(w.one AND w.is_bounce) AS bounces, SUM(w.one AND w.is_returning) AS returning_visits,
        SUM(w.seconds) AS seconds, SUM(w.one AND w.orders > 0) AS conversions, SUM(w.one * w.orders) AS orders, SUM(w.one * w.revenue) AS revenue';
    private const SUMS_OF_DAYS = 'SUM(d.visitors) AS visitors, SUM(d.sessions) AS sessions, SUM(d.views) AS views, SUM(d.bounces) AS bounces, SUM(d.returning_visits) AS returning_visits, SUM(d.seconds) AS seconds,
        SUM(d.conversions) AS conversions, SUM(d.orders) AS orders, SUM(d.revenue) AS revenue';

    /** A flood of made-up addresses must not stop the reports: more rows than this, the smallest, are left out. */
    private const MAX_ROWS = 20_000;

    /** False when the totals of the period before are not known completely: then nothing can be said about a change. */
    public readonly bool $hasBefore;
    /** The same for all that is counted from single visits. They are deleted after some months, while the totals stay. */
    public readonly bool $hasVisitsBefore;
    private readonly ?string $since;
    private readonly ?string $archived;
    private ?int $kept = null;
    /** @var array{array, array}|null */
    private ?array $totals = null;

    public function __construct(public readonly Period $period, public readonly Filter $filter)
    {
        $since = Counting::since();
        $this->since = $since === null ? null : substr($since, 0, 10);
        $this->archived = Archive::until();
        $isCounted = $this->since !== null && $this->since <= $period->previousFrom;
        $this->hasVisitsBefore = $isCounted && ($this->archived === null || $this->archived < $period->previousFrom);
        $this->hasBefore = $filter->isEmpty() ? $isCounted : $this->hasVisitsBefore;
    }

    /**
     * The chosen visits as a query, with is_now (or of the period before), is_bounce and bucket (place in the chart).
     *
     * @param bool|null $withBefore null = when there is something to compare with
     * @return array{string, list<mixed>} SQL and its parameters
     */
    public function visits(?bool $withBefore = null): array
    {
        [$filter, $params] = $this->filter->sql($this->period);
        $kept = $this->archived === null ? '' : " AND s.day > '$this->archived'";
        // A bounce opened one page and reached no goal. "events" does not count looking at a product.
        return ["SELECT s.*, {$this->period->isNow()} AS is_now, (s.views = 1 AND s.events = 0) AS is_bounce, {$this->period->bucket()} AS bucket
            FROM visit_sessions s WHERE {$this->period->condition($withBefore ?? $this->hasVisitsBefore)}$kept$filter", $params];
    }

    /** Sums of the period and of the one before, see Numbers. The latter are 0 when counting began too late to compare. @return array{array, array} */
    public function totals(): array
    {
        if ($this->totals === null) {
            $sums = $this->sums('w.is_now', $this->hasBefore);
            $this->totals = [Numbers::of($sums[1] ?? null), Numbers::of($sums[0] ?? null)];
        }
        return $this->totals;
    }

    /** TrafficNumbers from sums. Whether visitors can be recognised is decided for the whole report. */
    public function numbers(array $sum): array
    {
        return Numbers::shape($sum, Counting::recognises() || $this->totals()[0]['returning_visits'] > 0);
    }

    /** TrafficPoint[]; with a path only what happened on that page. */
    public function series(?string $path = null): array
    {
        if ($this->period->unit === 'hour' && $this->archived !== null && $this->period->from <= $this->archived) {
            return []; // of this day only the totals are left
        }
        // Before this day nothing can be drawn. Of days without single visits neither the hours are known nor what a filter leaves.
        $start = ($this->period->unit === 'hour' || !$this->filter->isEmpty()) && $this->archived !== null ? date('Y-m-d', strtotime("$this->archived +1 day")) : $this->since;
        $sums = $this->sums("CONCAT(w.is_now, '|', w.bucket)", true, $path);
        $shape = static function (?array $sum): array {
            $sum = Numbers::of($sum);
            return ['visitors' => $sum['visitors'], 'sessions' => $sum['sessions'], 'views' => $sum['views'], 'orders' => $sum['orders'], 'revenue' => Money::rupees($sum['revenue'])];
        };
        $points = [];
        foreach ($this->period->buckets() as $i => $bucket) {
            $isCounted = $start !== null && $start <= $this->period->previousDay($bucket['offset']);
            unset($bucket['offset']);
            $points[] = $bucket + $shape($sums["1|$i"] ?? null) + ['before' => $isCounted ? $shape($sums["0|$i"] ?? null) : null];
        }
        return $points;
    }

    /**
     * Sums for every value the visits of the period have, and sessions_before.
     *
     * @param Dimension|null $then second level: rows have k1, the key of $by, and k2
     * @param list<string>|null $only keys of $by
     */
    public function split(Dimension $by, ?Dimension $then = null, ?array $only = null): array
    {
        [$source, $params] = $this->source(array_filter([$by, $then]), $this->hasVisitsBefore);
        $conditions = ['1'];
        foreach (['k1' => $by, 'k2' => $then] as $key => $dimension) {
            if ($dimension?->isOptional) {
                $conditions[] = "w.$key <> ''";
            }
        }
        if ($only !== null) {
            $conditions[] = 'w.k1 IN (' . Db::in($only) . ')';
            array_push($params, ...$only);
        }
        $keys = $then === null ? 'w.k1' : 'w.k1, w.k2';
        $now = $before = [];
        $groups = "SELECT $keys, w.is_now, " . self::SUMS . ', ROW_NUMBER() OVER (PARTITION BY w.is_now ORDER BY SUM(w.one) DESC) AS place'
            . " FROM ($source) w WHERE " . implode(' AND ', $conditions) . " GROUP BY $keys, w.is_now";
        foreach (Db::all("SELECT * FROM ($groups) r WHERE r.place <= " . self::MAX_ROWS, $params) as $sum) {
            $key = $sum['k1'] . "\n" . ($sum['k2'] ?? '');
            $sum['is_now'] ? $now[$key] = $sum : $before[$key] = $sum['sessions'];
        }
        return array_map(static fn (array $sum, string $key): array => $sum + ['sessions_before' => $before[$key] ?? 0], $now, array_keys($now));
    }

    /**
     * Rows of split() as TrafficRow[], without the titles of pages. A page has the time of one look at it, as in PageReport.
     *
     * @param 'k1'|'k2' $key
     * @param int $all visits of the report, for "share"
     */
    public function rows(array $sums, Dimension $by, int $all, string $key = 'k1'): array
    {
        $described = $by->describe(array_values(array_unique(array_map(strval(...), array_column($sums, $key)))));
        return array_map(function (array $sum) use ($by, $described, $key, $all): array {
            $value = (string) $sum[$key];
            $numbers = $this->numbers($sum);
            return ['key' => $value, 'label' => $described[$value][0], 'note' => $described[$value][1], 'share' => Numbers::percent($numbers['sessions'], $all) ?? 0.0, 'change' => $this->change($numbers['sessions'], (int) $sum['sessions_before'])]
                + ($by->isOfViews ? ['seconds' => Numbers::average((int) $sum['seconds'], $numbers['views'], 0)] : []) + $numbers;
        }, $sums);
    }

    /** Every TrafficRow of a dimension, without order and titles. Days and hours have no gaps. */
    public function table(Dimension $by): array
    {
        $sums = $this->split($by);
        $all = $this->kept();
        if ($by->name === 'day' && $this->filter->isEmpty() && $this->archived !== null) {
            $days = Db::all('SELECT d.day AS k1, d.*, 0 AS sessions_before FROM visit_days d WHERE d.day BETWEEN ? AND ?', [$this->period->from, $this->period->to]);
            $sums = [...$days, ...$sums];
            $all += array_sum(array_column($days, 'sessions'));
        }
        if ($by->isTime) {
            $byKey = array_column($sums, null, 'k1');
            $sums = array_map(static fn (string $key): array => $byKey[$key] ?? ['k1' => $key, 'sessions_before' => 0] + Numbers::NONE, $by->keys($this->period));
        }
        return $this->rows($sums, $by, $all);
    }

    /** The first rows of a dimension, ready to show. */
    public function top(string $dimension, int $limit, string $sort = 'sessions'): array
    {
        $by = new Dimension($dimension);
        return Table::cut(Table::sort($this->table($by), $sort, $by), 0, $limit, $by);
    }

    /** Visits of the period that are still there one by one; rows are shares of these. */
    public function kept(): int
    {
        if ($this->kept === null) {
            [$visits, $params] = $this->visits(withBefore: false);
            $this->kept = Db::value("SELECT COUNT(*) FROM ($visits) s", $params);
        }
        return $this->kept;
    }

    /** Percent more or less than in the period before; null when that is not known. */
    public function change(int|float $now, int|float $before): ?float
    {
        return $this->hasVisitsBefore ? Numbers::change($now, $before) : null;
    }

    /** @return array<string|int, array> group => sums */
    private function sums(string $group, bool $withBefore, ?string $path = null): array
    {
        [$source, $params] = $this->source($path === null ? [] : [new Dimension('page')], $withBefore, $path);
        $sums = array_column(Db::all("SELECT $group AS name, " . self::SUMS . " FROM ($source) w GROUP BY name", $params), null, 'name');
        if ($path === null && $this->filter->isEmpty() && $this->archived !== null && $this->archived >= ($first = $withBefore ? $this->period->previousFrom : $this->period->from)) {
            $days = "SELECT d.*, {$this->period->isNow('d.day')} AS is_now, " . ($this->period->unit === 'hour' ? '0' : $this->period->bucket('d.day')) . ' AS bucket FROM visit_days d WHERE d.day BETWEEN ? AND ?';
            foreach (Db::all('SELECT ' . str_replace('w.', 'd.', $group) . ' AS name, ' . self::SUMS_OF_DAYS . " FROM ($days) d GROUP BY name", [$first, $this->period->to]) as $row) {
                $sums[$row['name']] = Numbers::add($sums[$row['name']] ?? [], $row);
            }
        }
        return $sums;
    }

    /**
     * One row per visit; when split by something a visit can have several of, one row per page.
     *
     * @param list<Dimension> $dimensions become k1 and k2
     * @return array{string, list<mixed>}
     */
    private function source(array $dimensions, bool $withBefore, ?string $path = null): array
    {
        [$visits, $params] = $this->visits($withBefore);
        $keys = '';
        foreach ($dimensions as $i => $dimension) {
            $keys .= ", $dimension->sql AS k" . ($i + 1);
        }
        $ofViews = array_column(array_filter($dimensions, static fn (Dimension $dimension): bool => $dimension->isOfViews), 'name');
        if ($ofViews === []) {
            return ["SELECT s.*, 1 AS one$keys FROM ($visits) s", $params];
        }
        // A page has one kind, so beside a page or a product the kind divides nothing further.
        $one = $ofViews === ['kind'] ? 't.is_first_of_kind' : 't.is_first';
        $where = $path === null ? '' : ' WHERE t.path = ?';
        return ["SELECT s.visitor, s.is_now, s.is_bounce, s.is_returning, s.bucket, s.orders, s.revenue, $one AS one, 1 AS views, t.seconds$keys
            FROM ($visits) s JOIN visit_views t ON t.session_id = s.id$where", $path === null ? $params : [...$params, $path]];
    }
}
