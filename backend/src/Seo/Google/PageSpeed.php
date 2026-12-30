<?php
declare(strict_types=1);

namespace Gimt\Seo\Google;

/** PageSpeed Insights v5: a test in Google's laboratory, and what real visitors of the last 28 days measured. */
final class PageSpeed
{
    private const API = 'https://www.googleapis.com/pagespeedonline/v5/runPagespeed';
    private const TIMEOUT = 120;

    /** our name => [audit of Lighthouse, metric of the Chrome report, divisor of the Chrome value] */
    private const METRICS = [
        'lcp' => ['largest-contentful-paint', 'LARGEST_CONTENTFUL_PAINT_MS', 1],
        'inp' => [null, 'INTERACTION_TO_NEXT_PAINT', 1],
        'cls' => ['cumulative-layout-shift', 'CUMULATIVE_LAYOUT_SHIFT_SCORE', 100],
        'fcp' => ['first-contentful-paint', 'FIRST_CONTENTFUL_PAINT_MS', 1],
        'ttfb' => ['server-response-time', 'EXPERIMENTAL_TIME_TO_FIRST_BYTE', 1],
        'tbt' => ['total-blocking-time', null, 1],
        'si' => ['speed-index', null, 1],
    ];
    private const MAX_ADVICE = 6;

    /**
     * @param 'mobile'|'desktop' $strategy
     * @return array{score: int, metrics: array}
     * @throws GoogleException
     */
    public static function test(string $url, string $strategy, string $key): array
    {
        $query = ['url' => $url, 'strategy' => $strategy, 'category' => 'performance', 'locale' => 'en'] + ($key === '' ? [] : ['key' => $key]);
        return self::read(Google::call('GET', self::API . '?' . http_build_query($query), timeout: self::TIMEOUT));
    }

    /** @return array{score: int, metrics: array{lab: array<string, float>, field: array<string, array{value: float, rating: string}>, field_scope: ?string, advice: list<array{title: string, saving: ?string}>}} */
    public static function read(array $answer): array
    {
        $report = $answer['lighthouseResult'] ?? [];
        $score = $report['categories']['performance']['score'] ?? null;
        if (!is_numeric($score)) {
            throw new GoogleException('Google could not test this page: ' . mb_substr($report['runtimeError']['message'] ?? 'the result has no score.', 0, 200));
        }
        $audits = $report['audits'] ?? [];
        // Without enough visitors on the page Google gives the numbers of the whole website, or none.
        $visitors = $answer['loadingExperience'] ?? [];
        $scope = ($visitors['metrics'] ?? []) === [] ? null : (($visitors['origin_fallback'] ?? false) ? 'site' : 'page');
        if ($scope === null && ($answer['originLoadingExperience']['metrics'] ?? []) !== []) {
            [$visitors, $scope] = [$answer['originLoadingExperience'], 'site'];
        }
        $lab = $field = [];
        foreach (self::METRICS as $name => [$audit, $metric, $divisor]) {
            if ($audit !== null && is_numeric($audits[$audit]['numericValue'] ?? null)) {
                $lab[$name] = round((float) $audits[$audit]['numericValue'], $name === 'cls' ? 3 : 0);
            }
            $real = $metric === null ? null : $visitors['metrics'][$metric] ?? null;
            if (is_numeric($real['percentile'] ?? null)) {
                $field[$name] = ['value' => round($real['percentile'] / $divisor, 3), 'rating' => strtolower($real['category'] ?? 'none')];
            }
        }
        return ['score' => (int) round(100 * $score), 'metrics' => ['lab' => $lab, 'field' => $field, 'field_scope' => $scope, 'advice' => self::advice($audits)]];
    }

    /** What would help most, by the time it could save. */
    private static function advice(array $audits): array
    {
        $found = [];
        foreach ($audits as $audit) {
            $saving = max(0, (float) ($audit['details']['overallSavingsMs'] ?? 0), ...array_map('floatval', array_values($audit['metricSavings'] ?? [])));
            if (($audit['score'] ?? 1) !== null && ($audit['score'] ?? 1) < 0.9 && $saving > 0 && is_string($audit['title'] ?? null)) {
                $found[] = ['title' => $audit['title'], 'saving' => ($audit['displayValue'] ?? '') === '' ? null : $audit['displayValue'], 'ms' => $saving];
            }
        }
        usort($found, static fn (array $a, array $b): int => $b['ms'] <=> $a['ms']);
        return array_map(static fn (array $row): array => ['title' => $row['title'], 'saving' => $row['saving']], array_slice($found, 0, self::MAX_ADVICE));
    }
}
