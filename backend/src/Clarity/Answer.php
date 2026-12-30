<?php
declare(strict_types=1);

namespace Gimt\Clarity;

use Gimt\Core\Config;

/**
 * Turns an answer of Clarity into rows of clarity_numbers. Microsoft documents only one example, and its spelling differs
 * from what others report, so names are compared by their letters alone and numbers may be text.
 */
final class Answer
{
    private const MAX_ROWS = 1000;
    private const MAX_NAME = 190;

    /** How the split is called in a row of the answer. */
    private const SPLITS = ['total' => [], 'page' => ['url'], 'device' => ['device'], 'browser' => ['browser'], 'os' => ['os'], 'country' => ['countryregion', 'country'], 'source' => ['source']];
    /** metric => our column => spellings of its key */
    private const METRICS = [
        'traffic' => [
            'sessions' => ['totalsessioncount'],
            'bot_sessions' => ['totalbotsessioncount'],
            'visitors' => ['distinctusercount', 'distantusercount'],
            'pages_per_session' => ['pagespersessionpercentage'],
        ],
        'scrolldepth' => ['scroll' => ['averagescrolldepth']],
        'engagementtime' => ['total_time' => ['totaltime'], 'active_time' => ['activetime']],
    ];
    /** metric without "count" => our name. All six have the same keys. */
    private const TROUBLE = [
        'rageclick' => 'rage', 'deadclick' => 'dead', 'quickbackclick' => 'quick_back', 'excessivescroll' => 'excessive_scroll', 'scripterror' => 'script_error', 'errorclick' => 'click_error',
    ];
    /** Keys that belong to a metric. Whatever else is in a row says what the row is about. */
    private const KEYS = [
        'totalsessioncount', 'totalbotsessioncount', 'distinctusercount', 'distantusercount', 'pagespersessionpercentage', 'averagescrolldepth', 'totaltime', 'activetime',
        'sessionscount', 'sessionswithmetricpercentage', 'sessionswithoutmetricpercentage', 'pagesviews', 'subtotal',
    ];

    /**
     * @param list<mixed> $metrics from Api::ask()
     * @return array{rows: list<array<string, int|float|string|null>>, is_cut: bool} rows for clarity_numbers; "total" has exactly one
     * @throws ClarityException when nothing in it can be read
     */
    public static function read(array $metrics, string $part): array
    {
        $found = self::metrics($metrics);
        if ($found === [] && $metrics !== []) {
            throw new ClarityException(200);
        }
        $sizes = array_map('count', $found);
        $isCut = $sizes !== [] && (max($sizes) >= self::MAX_ROWS || array_sum($sizes) === self::MAX_ROWS);
        $records = [];
        foreach ($found as $metric => $rows) {
            foreach ($rows as $row) {
                $name = self::name($row, $part);
                if ($name !== null) {
                    $records[$name] = ($records[$name] ?? []) + self::values($metric, $row);
                }
            }
        }
        if ($records === [] && array_filter($sizes) !== []) {
            throw new ClarityException(200);
        }
        if ($part === 'total' && $records === []) {
            $records[''] = ['sessions' => 0]; // an accepted request without any row: nobody was counted
        }
        // Clarity lists a page only under the troubles it had; in a list that was cut off nobody knows.
        $none = [];
        foreach (self::TROUBLE as $metric => $kind) {
            $isNone = isset($found[$metric]) && !$isCut;
            $none += [$kind => $isNone ? 0 : null, "{$kind}_share" => $isNone ? 0.0 : null];
        }
        return ['rows' => self::rows($records, $part, $none + array_fill_keys(Numbers::columns(), null)), 'is_cut' => $isCut];
    }

    /** The path of a page of this shop, without what follows "?"; null for other websites. The order number in an address is left out. */
    public static function path(string $address): ?string
    {
        $parts = parse_url(preg_match('#^(?:https?:/)?/#i', $address) ? $address : "https://$address");
        $host = static fn (?string $name): string => preg_replace('/^www\./', '', strtolower((string) $name));
        if ($parts === false || (isset($parts['host']) && $host($parts['host']) !== $host(parse_url(Config::str('app.url'), PHP_URL_HOST)))) {
            return null;
        }
        $path = '/' . trim($parts['path'] ?? '', '/');
        return mb_substr(preg_replace('#^/account/orders/[^/]+#', '/account/orders/*', $path), 0, self::MAX_NAME);
    }

    /** @return array<string, list<array<string, mixed>>> the metrics the shop knows => their rows with plain keys */
    private static function metrics(array $metrics): array
    {
        $found = [];
        foreach ($metrics as $metric) {
            $metric = is_array($metric) ? self::plainKeys($metric) : [];
            $name = is_string($metric['metricname'] ?? null) ? preg_replace('/count$/', '', self::plain($metric['metricname'])) : '';
            if (is_array($metric['information'] ?? null) && (isset(self::METRICS[$name]) || isset(self::TROUBLE[$name]))) {
                $found[$name] = array_map(self::plainKeys(...), array_values(array_filter($metric['information'], is_array(...))));
            }
        }
        return $found;
    }

    /** What a row is about: "Mobile", the address of a page, '' for the total or when Clarity does not know. Null = the row does not say. */
    private static function name(array $row, string $part): ?string
    {
        if ($part === 'total') {
            return '';
        }
        $others = array_keys(array_diff_key($row, array_flip(self::KEYS)));
        $key = array_values(array_intersect(self::SPLITS[$part], $others))[0] ?? (count($others) === 1 ? $others[0] : null);
        return match (true) {
            $key === null, is_array($row[$key]) => null,
            default => trim((string) $row[$key]),
        };
    }

    /** @return array<string, int|float|null> our columns of one row; "base" = the sessions its shares are a part of */
    private static function values(string $metric, array $row): array
    {
        if (isset(self::TROUBLE[$metric])) {
            $kind = self::TROUBLE[$metric];
            return [$kind => self::number($row['subtotal'] ?? null), "{$kind}_share" => self::number($row['sessionswithmetricpercentage'] ?? null, 100), 'base' => self::number($row['sessionscount'] ?? null)];
        }
        $values = [];
        foreach (self::METRICS[$metric] as $column => $keys) {
            $key = array_values(array_filter($keys, static fn (string $key): bool => isset($row[$key])))[0] ?? null;
            $values[$column] = self::number($row[$key ?? ''] ?? null, ['scroll' => 100, 'pages_per_session' => 10_000][$column] ?? 4_000_000_000);
        }
        return $values;
    }

    /**
     * Rows ready to be stored. Without a number of sessions a row says nothing.
     *
     * @param array<string, array> $records name => values
     * @param array<string, int|float|null> $none what is stored for a value that was not sent
     */
    private static function rows(array $records, string $part, array $none): array
    {
        $groups = [];
        foreach ($records as $name => $record) {
            $name = $part === 'page' ? self::path((string) $name) : trim(mb_substr((string) $name, 0, self::MAX_NAME));
            $record['sessions'] ??= $record['base'] ?? null;
            if ($name !== null && $record['sessions'] !== null) {
                $groups[$name][] = array_intersect_key($record + $none, $none);
            }
        }
        if ($part === 'total' && $groups === []) {
            throw new ClarityException(200);
        }
        $timesAreSums = Numbers::timesAreSums();
        return array_map(static fn (string|int $name, array $rows): array => ['name' => (string) $name] + Numbers::merge($rows, $timesAreSums), array_keys($groups), $groups);
    }

    /** Clarity sends counts as text. What is no number, or a percentage above 100, is not known. */
    private static function number(mixed $value, int $max = 4_000_000_000): ?float
    {
        $number = is_numeric($value) ? round((float) $value, 2) : null;
        return $number === null || $number < 0 || $number > $max ? null : $number;
    }

    private static function plainKeys(array $row): array
    {
        return array_combine(array_map(static fn (string|int $key): string => self::plain((string) $key), array_keys($row)), $row);
    }

    private static function plain(string $name): string
    {
        return preg_replace('/[^a-z]/', '', strtolower($name));
    }
}
