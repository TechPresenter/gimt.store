<?php
declare(strict_types=1);

namespace Gimt\Analytics\Report;

use Gimt\Analytics\Batch;
use Gimt\Core\Db;

/**
 * VitalsReport in analytics.ts: how fast the shop felt. The number that counts is the 75th percentile: three of four pages
 * were at least that fast. It is found by counting how often each value occurs, and exact up to VISITS visits.
 */
final class Vitals
{
    /** Up to here good, up to here middling: the limits of Google; cls times 1000. */
    private const LIMITS = ['lcp' => [2500, 4000], 'inp' => [200, 500], 'cls' => [100, 250], 'fcp' => [1800, 3000], 'ttfb' => [800, 1800]];
    private const SHORT = ['lcp', 'inp', 'cls'];
    private const FEWEST = 5;
    private const PAGES = 20;
    /** More visits would not change the numbers, only the time it takes: of more than these every second, third … counts, from all of the period. */
    private const VISITS = 50_000;
    private const MAX_ROWS = 200_000;

    public static function all(Traffic $traffic): array
    {
        $samples = 0;
        $values = [];
        foreach (self::measured($traffic) as $row) {
            $samples++;
            foreach (['all', "device {$row['device']}", "kind {$row['kind']}", "page {$row['path']}", "bucket {$row['bucket']}"] as $group) {
                $values[$group] ??= ['samples' => 0];
                $values[$group]['samples']++;
                self::count($values[$group], $row);
            }
        }
        $devices = $kinds = $pages = [];
        foreach ($values as $group => $of) {
            [$what, $key] = explode(' ', $group, 2) + [1 => ''];
            match ($what) {
                'device' => $devices[] = ['device' => $key, 'samples' => $of['samples'], 'metrics' => self::numbers($of)],
                'kind' => $kinds[] = ['kind' => $key, 'label' => Dimension::KINDS[$key], 'samples' => $of['samples']] + self::short($of),
                'page' => $of['samples'] < self::FEWEST ? null : $pages[] = ['path' => $key, 'title' => '', 'samples' => $of['samples']] + self::short($of),
                default => null,
            };
        }
        $byKey = static fn (string $key): callable => static fn (array $a, array $b): int => $b[$key] <=> $a[$key];
        usort($devices, $byKey('samples'));
        usort($kinds, $byKey('samples'));
        usort($pages, $byKey('lcp'));
        $pages = array_slice($pages, 0, self::PAGES);
        $titles = Dimension::titles(array_column($pages, 'path'));
        return [
            'range' => $traffic->period->toArray(),
            'samples' => $samples,
            'metrics' => self::numbers($values['all'] ?? []),
            'devices' => $devices,
            'kinds' => $kinds,
            'pages' => array_map(static fn (array $page): array => ['title' => $titles[$page['path']] ?? ''] + $page, $pages),
            'series' => array_map(static fn (int $i, array $bucket): array => array_diff_key($bucket, ['offset' => 1]) + self::short($values["bucket $i"] ?? []), array_keys($traffic->period->buckets()), $traffic->period->buckets()),
        ];
    }

    /** VitalNumbers[] of the page the visits are filtered by. */
    public static function ofPage(Traffic $traffic): array
    {
        $values = [];
        foreach (self::measured($traffic, 't.path = ?', [$traffic->filter->get('path')]) as $row) {
            self::count($values, $row);
        }
        return self::numbers($values);
    }

    /** Measured pages of the period, newest first. */
    private static function measured(Traffic $traffic, string $condition = '1', array $more = []): iterable
    {
        [$visits, $params] = $traffic->visits(withBefore: false);
        $every = max(1, (int) ceil($traffic->kept() / self::VISITS));
        return Db::each("SELECT t.lcp, t.inp, t.cls, t.fcp, t.ttfb, t.kind, t.path, s.device, s.bucket FROM ($visits) s JOIN visit_views t ON t.session_id = s.id
            WHERE COALESCE(t.lcp, t.inp, t.cls, t.fcp, t.ttfb) IS NOT NULL AND s.id % $every = 0 AND $condition ORDER BY s.day DESC, s.id DESC, t.id DESC LIMIT " . self::MAX_ROWS, [...$params, ...$more]);
    }

    /** @param array<string, array<int, int>> $values name => how often each value occurs */
    private static function count(array &$values, array $row): void
    {
        foreach (Batch::VITALS as $name) {
            if ($row[$name] !== null) {
                $values[$name][$row[$name]] = ($values[$name][$row[$name]] ?? 0) + 1;
            }
        }
    }

    /** @param array<string, array<int, int>> $values name => how often each value occurs */
    private static function numbers(array $values): array
    {
        return array_map(static function (string $name) use ($values): array {
            $counts = $values[$name] ?? [];
            [$good, $middling] = self::LIMITS[$name];
            $samples = array_sum($counts);
            $upTo = static fn (int $limit): int => array_sum(array_filter($counts, static fn (int $value): bool => $value <= $limit, ARRAY_FILTER_USE_KEY));
            $p75 = self::p75($counts);
            return [
                'name' => $name,
                'p75' => $name === 'cls' && $p75 !== null ? $p75 / 1000 : $p75,
                'rating' => match (true) {
                    $p75 === null => null,
                    $p75 <= $good => 'good',
                    $p75 <= $middling => 'middling',
                    default => 'poor',
                },
                'good' => Numbers::percent($upTo($good), $samples) ?? 0.0,
                'middling' => Numbers::percent($upTo($middling) - $upTo($good), $samples) ?? 0.0,
                'poor' => Numbers::percent($samples - $upTo($middling), $samples) ?? 0.0,
                'samples' => $samples,
            ];
        }, Batch::VITALS);
    }

    /** @return array{lcp: ?int, inp: ?int, cls: ?float} */
    private static function short(array $values): array
    {
        $p75 = array_map(static fn (string $name): ?int => self::p75($values[$name] ?? []), array_combine(self::SHORT, self::SHORT));
        return ['cls' => $p75['cls'] === null ? null : $p75['cls'] / 1000] + $p75;
    }

    /** The smallest value that at least 75 % of the samples do not exceed. @param array<int, int> $counts */
    private static function p75(array $counts): ?int
    {
        ksort($counts);
        $left = (int) ceil(0.75 * array_sum($counts));
        foreach ($counts as $value => $count) {
            $left -= $count;
            if ($left <= 0) {
                return $value;
            }
        }
        return null;
    }
}
