<?php
declare(strict_types=1);

namespace Gimt\Analytics\Report;

/** Order, search and pieces of TrafficRow[]. Even the longest list, that of the pages, has only some thousand rows. */
final class Table
{
    /** ?sort=: a metric (highest first), with "_asc" lowest first, or "label": by name, days and hours in their order. */
    public static function sortOf(?string $wanted, Dimension $by): string
    {
        $sorts = [...Numbers::METRICS, ...array_map(static fn (string $metric): string => "{$metric}_asc", Numbers::METRICS), 'label'];
        return in_array($wanted, $sorts, true) ? $wanted : ($by->isTime ? 'label' : 'sessions');
    }

    /** Rows that contain every word in their name, details or key. */
    public static function search(array $rows, string $text, Dimension $by): array
    {
        $words = preg_split('/\s+/u', mb_strtolower($text), flags: PREG_SPLIT_NO_EMPTY);
        if ($words === []) {
            return $rows;
        }
        return array_values(array_filter(self::cut($rows, 0, null, $by), static function (array $row) use ($words): bool {
            $name = mb_strtolower("{$row['label']} {$row['note']} {$row['key']}");
            return array_filter($words, static fn (string $word): bool => !str_contains($name, $word)) === [];
        }));
    }

    public static function sort(array $rows, string $sort, Dimension $by): array
    {
        if ($sort === 'label') {
            $name = $by->isTime ? 'key' : 'label';
            usort($rows, static fn (array $a, array $b): int => strnatcasecmp($a[$name], $b[$name]) ?: strcmp($a['key'], $b['key']));
            return $rows;
        }
        $isUp = str_ends_with($sort, '_asc');
        $metric = $isUp ? substr($sort, 0, -4) : $sort;
        // What is not known stands at the end, whatever the direction. Equal rows keep an order, or they would repeat on the next page.
        usort($rows, static fn (array $a, array $b): int => [$a[$metric] === null, $isUp ? $a[$metric] : -$a[$metric], -$a['sessions'], $a['key']] <=> [$b[$metric] === null, $isUp ? $b[$metric] : -$b[$metric], -$b['sessions'], $b['key']]);
        return $rows;
    }

    /** Rows from $offset on, with the titles of pages. */
    public static function cut(array $rows, int $offset, ?int $limit, Dimension $by): array
    {
        $rows = array_slice($rows, $offset, $limit);
        $titles = $by->isPath ? Dimension::titles(array_column($rows, 'key')) : [];
        return $by->isPath ? array_map(static fn (array $row): array => ['note' => ($titles[$row['key']] ?? '') ?: null] + $row, $rows) : $rows;
    }
}
