<?php
declare(strict_types=1);

namespace Gimt\Seo\Google;

/**
 * Chrome UX Report: what visitors with Chrome measured during the last 28 days, for a page or the whole website. Google
 * publishes it only when there were enough visitors.
 */
final class ChromeReport
{
    private const API = 'https://chromeuxreport.googleapis.com/v1/records:';
    private const PERIODS = 25;
    private const DEVICES = ['phone' => 'PHONE', 'computer' => 'DESKTOP'];

    /** The Core Web Vitals; the others only help to understand them. */
    public const CORE = ['lcp', 'inp', 'cls'];

    /** our name => [Google's name, good up to, poor above]; the limits are Google's own */
    public const METRICS = [
        'lcp' => ['largest_contentful_paint', 2500, 4000],
        'inp' => ['interaction_to_next_paint', 200, 500],
        'cls' => ['cumulative_layout_shift', 0.1, 0.25],
        'fcp' => ['first_contentful_paint', 1800, 3000],
        'ttfb' => ['experimental_time_to_first_byte', 800, 1800],
    ];

    /**
     * @param array{origin: string}|array{url: string} $about
     * @param 'phone'|'computer' $device
     * @return array{from: ?string, to: ?string, metrics: list<array>}|null null = too few visitors
     * @throws GoogleException
     */
    public static function now(array $about, string $device, #[\SensitiveParameter] string $key): ?array
    {
        $record = self::ask('queryRecord', $about, $device, $key);
        if ($record === null) {
            return null;
        }
        $metrics = [];
        foreach (self::METRICS as $name => [$metric, $good, $poor]) {
            $value = $record['metrics'][$metric]['percentiles']['p75'] ?? null;
            if (is_numeric($value)) {
                $bins = array_map(static fn (array $bin): float => is_numeric($bin['density'] ?? null) ? round(100 * $bin['density'], 1) : 0.0, $record['metrics'][$metric]['histogram'] ?? []) + [0.0, 0.0, 0.0];
                $metrics[] = ['name' => $name, 'p75' => round((float) $value, 3), 'rating' => $value <= $good ? 'good' : ($value <= $poor ? 'middling' : 'poor'), 'good' => $bins[0], 'middling' => $bins[1], 'poor' => $bins[2]];
            }
        }
        return ['from' => self::day($record['collectionPeriod']['firstDate'] ?? null), 'to' => self::day($record['collectionPeriod']['lastDate'] ?? null), 'metrics' => $metrics];
    }

    /** @return list<array{to: string, lcp: ?float, inp: ?float, cls: ?float}> one entry a week, each about 28 days */
    public static function history(array $about, string $device, #[\SensitiveParameter] string $key): array
    {
        $record = self::ask('queryHistoryRecord', $about, $device, $key, ['collectionPeriodCount' => self::PERIODS]) ?? [];
        $history = [];
        foreach ($record['collectionPeriods'] ?? [] as $i => $period) {
            $row = ['to' => self::day($period['lastDate'] ?? null)];
            foreach (self::CORE as $name) {
                $value = $record['metrics'][self::METRICS[$name][0]]['percentilesTimeseries']['p75s'][$i] ?? null;
                $row[$name] = is_numeric($value) ? round((float) $value, 3) : null;
            }
            $history[] = $row;
        }
        return array_values(array_filter($history, static fn (array $row): bool => $row['to'] !== null));
    }

    private static function ask(string $method, array $about, string $device, string $key, array $more = []): ?array
    {
        $body = $about + ['formFactor' => self::DEVICES[$device], 'metrics' => array_column(self::METRICS, 0)] + $more;
        try {
            return Google::call('POST', self::API . "$method?key=" . rawurlencode($key), $body)['record'] ?? null;
        } catch (GoogleException $e) {
            return match ($e->status) {
                404 => null,
                403 => throw new GoogleException('Google does not let the PageSpeed key read what visitors measured. In Google Cloud switch on the "Chrome UX Report API", and allow it for this key under Credentials.', 403),
                default => throw $e,
            };
        }
    }

    /** @param array{year: int, month: int, day: int}|null $date */
    private static function day(?array $date): ?string
    {
        return $date === null ? null : sprintf('%04d-%02d-%02d', $date['year'], $date['month'], $date['day']);
    }
}
