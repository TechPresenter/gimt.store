<?php
declare(strict_types=1);

namespace Gimt\Seo\Google;

use Gimt\Core\Config;

/** The Search Console API (developers.google.com/webmaster-tools/v1), for one property. */
final class SearchConsole
{
    private const API = 'https://www.googleapis.com/webmasters/v3/sites';
    private const INSPECT = 'https://searchconsole.googleapis.com/v1/urlInspection/index:inspect';
    private const CAN_READ = ['siteOwner', 'siteFullUser', 'siteRestrictedUser'];

    /** @param array $account from Google::account() */
    public function __construct(private readonly array $account)
    {
    }

    /** Null until a key is saved and the website is chosen. */
    public static function connected(): ?self
    {
        $account = Google::account();
        return ($account['site'] ?? '') === '' ? null : new self($account);
    }

    /** The public address of a page, also when the shop runs on a developer's computer. */
    public function pageUrl(string $path): string
    {
        $site = $this->account['site'];
        if (!str_starts_with($site, 'sc-domain:')) {
            return rtrim($site, '/') . $path;
        }
        $domain = substr($site, strlen('sc-domain:'));
        $host = (string) parse_url(Config::str('app.url'), PHP_URL_HOST);
        return ($host === $domain || str_ends_with($host, ".$domain")) ? Config::url($path) : "https://$domain$path";
    }

    /** @return list<string> the properties the service account may read: "sc-domain:gimt.store", "https://gimt.store/" */
    public function sites(): array
    {
        $sites = array_filter(Google::send($this->account, 'GET', self::API)['siteEntry'] ?? [], static fn (array $site): bool => in_array($site['permissionLevel'] ?? '', self::CAN_READ, true));
        return array_values(array_column($sites, 'siteUrl'));
    }

    /**
     * @param array $query request body of searchanalytics.query; the dates are Pacific Time
     * @return list<array{keys: list<string>, clicks: int, impressions: int, position: ?float}>
     */
    public function query(array $query): array
    {
        return $this->days($query)['rows'];
    }

    /**
     * The same, with the first day whose numbers may still change. Google says it when the rows are grouped by date and
     * dataState is "all".
     *
     * @return array{rows: list<array{keys: list<string>, clicks: int, impressions: int, position: ?float}>, first_open: ?string}
     */
    public function days(array $query): array
    {
        $answer = Google::send($this->account, 'POST', $this->site('/searchAnalytics/query'), $query);
        $rows = array_map(static fn (array $row): array => [
            'keys' => array_map('strval', $row['keys'] ?? []),
            'clicks' => (int) round($row['clicks'] ?? 0),
            'impressions' => (int) round($row['impressions'] ?? 0),
            'position' => isset($row['position']) ? (float) $row['position'] : null,
        ], $answer['rows'] ?? []);
        return ['rows' => $rows, 'first_open' => $answer['metadata']['first_incomplete_date'] ?? null];
    }

    /** @return array{link: ?string, verdict: string, coverage: ?string, robots: string, indexing: string, fetch: string, crawled_at: ?string, google_canonical: ?string, own_canonical: ?string, sitemaps: list<string>, referrers: list<string>, rich: ?array{verdict: string, types: list<string>}} */
    public function inspect(string $url): array
    {
        $result = Google::send($this->account, 'POST', self::INSPECT, ['inspectionUrl' => $url, 'siteUrl' => $this->account['site'], 'languageCode' => 'en'])['inspectionResult'] ?? [];
        $index = $result['indexStatusResult'] ?? [];
        $rich = $result['richResultsResult'] ?? null;
        return [
            'link' => $result['inspectionResultLink'] ?? null,
            'verdict' => $index['verdict'] ?? 'VERDICT_UNSPECIFIED',
            'coverage' => $index['coverageState'] ?? null,
            'robots' => $index['robotsTxtState'] ?? 'ROBOTS_TXT_STATE_UNSPECIFIED',
            'indexing' => $index['indexingState'] ?? 'INDEXING_STATE_UNSPECIFIED',
            'fetch' => $index['pageFetchState'] ?? 'PAGE_FETCH_STATE_UNSPECIFIED',
            'crawled_at' => $index['lastCrawlTime'] ?? null,
            'google_canonical' => $index['googleCanonical'] ?? null,
            'own_canonical' => $index['userCanonical'] ?? null,
            'sitemaps' => array_values($index['sitemap'] ?? []),
            'referrers' => array_values($index['referringUrls'] ?? []),
            'rich' => $rich === null ? null : ['verdict' => $rich['verdict'] ?? 'VERDICT_UNSPECIFIED', 'types' => array_values(array_unique(array_column($rich['detectedItems'] ?? [], 'richResultType')))],
        ];
    }

    /** @return list<array{path: string, submitted_at: ?string, read_at: ?string, is_pending: bool, warnings: int, errors: int, urls: int}> */
    public function sitemaps(): array
    {
        return array_map(static fn (array $map): array => [
            'path' => (string) ($map['path'] ?? ''),
            'submitted_at' => $map['lastSubmitted'] ?? null,
            'read_at' => $map['lastDownloaded'] ?? null,
            'is_pending' => (bool) ($map['isPending'] ?? false),
            'warnings' => (int) ($map['warnings'] ?? 0),
            'errors' => (int) ($map['errors'] ?? 0),
            'urls' => (int) array_sum(array_column($map['contents'] ?? [], 'submitted')),
        ], Google::send($this->account, 'GET', $this->site('/sitemaps'))['sitemap'] ?? []);
    }

    public function submitSitemap(string $url): void
    {
        Google::send($this->account, 'PUT', $this->site('/sitemaps/' . rawurlencode($url)));
    }

    private function site(string $path): string
    {
        return self::API . '/' . rawurlencode($this->account['site']) . $path;
    }
}
