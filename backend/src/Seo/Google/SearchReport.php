<?php
declare(strict_types=1);

namespace Gimt\Seo\Google;

use DateTimeImmutable;
use DateTimeZone;
use Gimt\Core\FileCache;

/** Clicks, impressions, CTR and position of a period next to the period before. Google's numbers are kept for some hours. */
final class SearchReport
{
    public const DIMENSIONS = ['query', 'page', 'country', 'device'];
    public const DEVICES = ['MOBILE', 'DESKTOP', 'TABLET'];
    /** Google needs some days until numbers are final. */
    private const DELAY = 3;
    private const ROWS = 5000;
    private const CACHE = 6 * 3600;
    /** Better than this is page one already; worse than 20 needs more than a better title. */
    private const CHANCE = [4.5, 20.5];

    private readonly array $current;
    private readonly array $previous;

    /** @param array<string, string> $filters dimension => exact value */
    public function __construct(private readonly SearchConsole $console, private readonly string $site, int $days, private readonly array $filters = [], private readonly bool $isAi = false)
    {
        $end = new DateTimeImmutable($this->lastDay());
        $range = static fn (DateTimeImmutable $end): array => ['from' => $end->modify('-' . ($days - 1) . ' days')->format('Y-m-d'), 'to' => $end->format('Y-m-d')];
        $this->current = $range($end);
        $this->previous = $range($end->modify("-$days days"));
    }

    /** @return array{current: array{from: string, to: string}, previous: array{from: string, to: string}} */
    public function range(): array
    {
        return ['current' => $this->current, 'previous' => $this->previous];
    }

    /** @return array{totals: array{current: array, previous: array}, days: list<array{date: string, clicks: int, impressions: int, position: ?float, clicks_before: int}>} */
    public function overview(): array
    {
        $sum = fn (array $range): array => $this->rows($range, [])[0] ?? ['keys' => [], 'clicks' => 0, 'impressions' => 0, 'position' => null];
        $byDay = static fn (array $rows): array => array_column(array_map(static fn (array $row): array => ['date' => $row['keys'][0]] + $row, $rows), null, 'date');
        $now = $byDay($this->rows($this->current, ['date']));
        $before = $byDay($this->rows($this->previous, ['date']));
        $days = [];
        $other = new DateTimeImmutable($this->previous['from']);
        for ($day = new DateTimeImmutable($this->current['from']); $day->format('Y-m-d') <= $this->current['to']; $day = $day->modify('+1 day'), $other = $other->modify('+1 day')) {
            $row = $now[$day->format('Y-m-d')] ?? null; // Google leaves out days without impressions
            $days[] = [
                'date' => $day->format('Y-m-d'),
                'clicks' => $row['clicks'] ?? 0,
                'impressions' => $row['impressions'] ?? 0,
                'position' => $row['position'] ?? null,
                'clicks_before' => $before[$other->format('Y-m-d')]['clicks'] ?? 0,
            ];
        }
        return ['totals' => ['current' => self::shape($sum($this->current)), 'previous' => self::shape($sum($this->previous))], 'days' => $days];
    }

    /**
     * One row per search term, page, country or device.
     *
     * @param 'all'|'winners'|'losers'|'chances' $view
     * @return list<array{key: string, clicks: int, impressions: int, ctr: float, position: ?float, before: ?array, change: int}>
     */
    public function table(string $dimension, string $view = 'all'): array
    {
        $before = array_column(array_map(static fn (array $row): array => ['key' => $row['keys'][0]] + $row, $this->rows($this->previous, [$dimension])), null, 'key');
        $rows = [];
        foreach ($this->rows($this->current, [$dimension]) as $row) {
            $key = $row['keys'][0];
            $rows[$key] = ['key' => $key] + self::shape($row) + ['before' => isset($before[$key]) ? self::shape($before[$key]) : null, 'change' => $row['clicks'] - ($before[$key]['clicks'] ?? 0)];
        }
        if ($view === 'losers') { // what disappeared completely is a loss as well
            foreach (array_diff_key($before, $rows) as $key => $row) {
                $rows[$key] = ['key' => (string) $key, 'clicks' => 0, 'impressions' => 0, 'ctr' => 0.0, 'position' => null, 'before' => self::shape($row), 'change' => -$row['clicks']];
            }
        }
        [$keep, $order] = match ($view) {
            'winners' => [static fn (array $r): bool => $r['change'] > 0, static fn (array $a, array $b): int => $b['change'] <=> $a['change']],
            'losers' => [static fn (array $r): bool => $r['change'] < 0, static fn (array $a, array $b): int => $a['change'] <=> $b['change']],
            'chances' => [static fn (array $r): bool => $r['position'] !== null && $r['position'] >= self::CHANCE[0] && $r['position'] <= self::CHANCE[1], static fn (array $a, array $b): int => $b['impressions'] <=> $a['impressions']],
            default => [static fn (): bool => true, static fn (array $a, array $b): int => [$b['clicks'], $b['impressions']] <=> [$a['clicks'], $a['impressions']]],
        };
        $rows = array_filter(array_values($rows), $keep);
        usort($rows, $order);
        return $rows;
    }

    /** The last day with final numbers. A new property without any gets the usual delay. */
    private function lastDay(): string
    {
        $today = new DateTimeImmutable('now', new DateTimeZone('America/Los_Angeles'));
        $usual = $today->modify('-' . self::DELAY . ' days')->format('Y-m-d');
        return $this->cached('last-day', 3600, function () use ($today, $usual): string {
            $rows = $this->console->query(['startDate' => $today->modify('-10 days')->format('Y-m-d'), 'endDate' => $today->format('Y-m-d'), 'dimensions' => ['date']]);
            return $rows === [] ? $usual : max(array_map(static fn (array $row): string => $row['keys'][0], $rows));
        });
    }

    private function rows(array $range, array $dimensions): array
    {
        $query = ['startDate' => $range['from'], 'endDate' => $range['to'], 'dimensions' => $dimensions, 'rowLimit' => self::ROWS, 'type' => 'web'];
        if ($this->filters !== []) {
            $query['dimensionFilterGroups'] = [['filters' => array_map(
                static fn (string $dimension, string $value): array => ['dimension' => $dimension, 'operator' => 'equals', 'expression' => $value],
                array_keys($this->filters),
                $this->filters,
            )]];
        }
        if ($this->isAi) {
            $query['scope'] = 'generativeAi';
        }
        return $this->cached(json_encode($query, JSON_THROW_ON_ERROR), self::CACHE, fn (): array => $this->console->query($query));
    }

    private function cached(string $key, int $ttl, callable $load): mixed
    {
        return FileCache::remember('google:' . sha1("$this->site|$key"), $ttl, $load);
    }

    private static function shape(array $row): array
    {
        return [
            'clicks' => $row['clicks'],
            'impressions' => $row['impressions'],
            'ctr' => $row['impressions'] === 0 ? 0.0 : round(100 * $row['clicks'] / $row['impressions'], 2),
            'position' => $row['position'] === null ? null : round($row['position'], 1),
        ];
    }
}
