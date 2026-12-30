<?php
declare(strict_types=1);

namespace Gimt\Analytics\Report;

use Gimt\Analytics\Places;
use Gimt\Core\Db;
use Gimt\Support\Format;
use Gimt\Support\Money;

/** LiveTraffic in analytics.ts: who is on the website now. Somebody counts for five minutes after the last sign of life. */
final class Live
{
    private const ACTIVE = 's.last_at >= NOW() - INTERVAL 5 MINUTE';
    private const MINUTES = 30;
    private const ROWS = 30;
    private const STEPS = ['visit', 'product', 'cart', 'checkout', 'purchase'];

    public static function people(): int
    {
        return Db::value('SELECT COUNT(DISTINCT s.visitor) FROM visit_sessions s WHERE ' . self::ACTIVE);
    }

    public static function all(): array
    {
        [$today, $yesterday] = (new Traffic(Period::today(), Filter::none()))->totals();
        $day = static fn (array $sum): array => ['revenue' => Money::rupees($sum['revenue'])] + array_intersect_key($sum, ['visitors' => 1, 'views' => 1, 'orders' => 1]);
        $places = [];
        foreach (self::groups('s.country, s.region, s.city') as $row) {
            $places[] = ['label' => Places::label($row['country'], $row['region'], $row['city']), 'country' => $row['country'], 'people' => $row['people']];
        }
        return [
            'at' => date(DATE_ATOM),
            'active' => self::people(),
            'minutes' => self::minutes(),
            'today' => $day($today),
            'yesterday' => $day($yesterday),
            'pages' => self::pages(),
            'sources' => array_map(static fn (array $row): array => ['label' => self::source($row['source']), 'channel' => $row['channel'], 'people' => $row['people']], self::groups('s.source, s.channel')),
            'places' => $places,
            'devices' => array_column(self::groups('s.device'), 'people', 'device') + ['phone' => 0, 'tablet' => 0, 'computer' => 0],
            'visits' => self::visits(),
            'events' => self::events(),
        ];
    }

    /** People by a property of their visit, most first. */
    private static function groups(string $columns): array
    {
        return Db::all("SELECT $columns, COUNT(DISTINCT s.visitor) AS people FROM visit_sessions s WHERE " . self::ACTIVE . " GROUP BY $columns ORDER BY people DESC, $columns LIMIT 10");
    }

    /** Pages opened per minute; the last value is the minute that has just begun. @return list<int> */
    private static function minutes(): array
    {
        $first = strtotime(date('Y-m-d H:i')) - (self::MINUTES - 1) * 60;
        $byMinute = Db::pairs("SELECT TIMESTAMPDIFF(MINUTE, ?, t.at) AS minute, COUNT(*) FROM visit_views t WHERE t.at >= ? GROUP BY minute", array_fill(0, 2, date('Y-m-d H:i:s', $first)));
        return array_map(static fn (int $minute): int => $byMinute[$minute] ?? 0, range(0, self::MINUTES - 1));
    }

    private static function pages(): array
    {
        $rows = self::groups('s.exit_path');
        $titles = Dimension::titles(array_column($rows, 'exit_path'));
        return array_map(static fn (array $row): array => ['path' => $row['exit_path'], 'title' => $titles[$row['exit_path']] ?? '', 'people' => $row['people']], $rows);
    }

    private static function visits(): array
    {
        $rows = Db::all('SELECT s.* FROM visit_sessions s WHERE ' . self::ACTIVE . ' ORDER BY s.last_at DESC, s.id DESC LIMIT ' . self::ROWS);
        $titles = Dimension::titles(array_values(array_unique(array_column($rows, 'exit_path'))));
        return array_map(static fn (array $row): array => [
            'id' => $row['id'],
            'started_at' => Format::iso($row['started_at']),
            'last_at' => Format::iso($row['last_at']),
            'path' => $row['exit_path'],
            'title' => $titles[$row['exit_path']] ?? '',
            'place' => Places::label($row['country'], $row['region'], $row['city']),
            'country' => $row['country'],
            'device' => $row['device'],
            'browser' => $row['browser'],
            'source' => self::source($row['source']),
            'channel' => $row['channel'],
            'views' => $row['views'],
            'seconds' => $row['seconds'],
            'step' => self::STEPS[$row['step']],
        ], $rows);
    }

    /** Pages and goals in one list. The two tables count their rows separately, so even ids are pages and odd ones goals. */
    private static function events(): array
    {
        $rows = Db::all(
            'SELECT t.id * 2 AS id, t.at, \'view\' AS name, t.title AS label, 0 AS value, t.path, s.country, s.region, s.city
                FROM (SELECT * FROM visit_views ORDER BY id DESC LIMIT ' . self::ROWS . ') t JOIN visit_sessions s ON s.id = t.session_id
             UNION ALL
             SELECT e.id * 2 + 1, e.at, e.name, COALESCE(p.name, e.label), e.value, COALESCE(t.path, \'\'), s.country, s.region, s.city
                FROM (SELECT * FROM visit_events WHERE name <> \'view_item\' ORDER BY id DESC LIMIT ' . self::ROWS . ') e
                JOIN visit_sessions s ON s.id = e.session_id LEFT JOIN visit_views t ON t.id = e.view_id LEFT JOIN products p ON p.id = e.product_id
             ORDER BY at DESC, id DESC LIMIT ' . self::ROWS,
        );
        return array_map(static fn (array $row): array => [
            'id' => (int) $row['id'],
            'at' => Format::iso($row['at']),
            'name' => $row['name'],
            'label' => ($row['value'] > 0 ? Money::format((int) $row['value']) : $row['label']) ?: null,
            'path' => $row['path'],
            'place' => Places::label($row['country'], $row['region'], $row['city']),
        ], $rows);
    }

    private static function source(string $source): string
    {
        return $source === '' ? 'Direct' : $source;
    }
}
