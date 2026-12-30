<?php
declare(strict_types=1);

/**
 * A tiny Google for "php -S": sign-in, Search Console and PageSpeed with the documented shapes. The signature of the
 * sign-in is checked with the public key in STUB_KEY. A file next to the log chooses an error.
 */
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$raw = (string) file_get_contents('php://input');
$headers = array_change_key_case(getallheaders());
file_put_contents(getenv('STUB_LOG'), json_encode(['method' => $_SERVER['REQUEST_METHOD'], 'path' => $path, 'query' => $_GET, 'body' => json_decode($raw, true) ?? $raw, 'auth' => $headers['authorization'] ?? null]) . "\n", FILE_APPEND);
$mode = trim((string) @file_get_contents(getenv('STUB_LOG') . '.mode'));
$say = static function (int $status, mixed $json): never {
    http_response_code($status);
    header('Content-Type: application/json');
    exit($json === null ? '' : json_encode($json));
};
$error = static fn (int $status, string $reason, string $message = 'Explained by Google') => $say($status, ['error' => ['code' => $status, 'message' => $message, 'errors' => [['reason' => $reason]], 'details' => [['reason' => $reason]]]]);

if ($path === '/token') {
    parse_str($raw, $form);
    [$head, $claims, $signature] = explode('.', $form['assertion'] ?? '..') + ['', '', ''];
    $read = static fn (string $part): string => base64_decode(strtr($part, '-_', '+/'));
    $isSigned = openssl_verify("$head.$claims", $read($signature), file_get_contents(getenv('STUB_KEY')), OPENSSL_ALGO_SHA256) === 1;
    $claims = json_decode($read($claims), true);
    $isRight = $form['grant_type'] === 'urn:ietf:params:oauth:grant-type:jwt-bearer' && $claims['aud'] === 'https://oauth2.googleapis.com/token' && $claims['exp'] - $claims['iat'] <= 3600 && abs($claims['iat'] - time()) < 60;
    $isSigned && $isRight && $mode !== 'deleted_key' ? $say(200, ['access_token' => 'token-of-the-test', 'expires_in' => 3599, 'token_type' => 'Bearer']) : $say(400, ['error' => 'invalid_grant', 'error_description' => 'Invalid JWT Signature.']);
}
if ($path === '/pagespeedonline/v5/runPagespeed') {
    $mode === 'bad_speed_key' && $error(400, 'API_KEY_INVALID', 'API key not valid. Please pass a valid API key.');
    str_contains($_GET['url'], '/broken') && $say(200, ['lighthouseResult' => ['categories' => ['performance' => ['score' => null]], 'runtimeError' => ['code' => 'NO_FCP', 'message' => 'The page did not paint any content.']]]);
    $say(200, [
        'loadingExperience' => ['origin_fallback' => true, 'overall_category' => 'AVERAGE', 'metrics' => ['LARGEST_CONTENTFUL_PAINT_MS' => ['percentile' => 2900, 'category' => 'AVERAGE'], 'CUMULATIVE_LAYOUT_SHIFT_SCORE' => ['percentile' => 4, 'category' => 'FAST'], 'INTERACTION_TO_NEXT_PAINT' => ['percentile' => 150, 'category' => 'FAST']]],
        'lighthouseResult' => ['categories' => ['performance' => ['score' => $_GET['strategy'] === 'mobile' ? 0.784 : 0.97]], 'audits' => [
            'largest-contentful-paint' => ['score' => 0.6, 'numericValue' => 3120.4, 'title' => 'Largest Contentful Paint'], 'cumulative-layout-shift' => ['score' => 1, 'numericValue' => 0.0123], 'total-blocking-time' => ['score' => 0.9, 'numericValue' => 180.2],
            'image-delivery-insight' => ['score' => 0, 'title' => 'Improve image delivery', 'displayValue' => 'Est savings of 120 KiB', 'metricSavings' => ['LCP' => 450]], 'unused-javascript' => ['score' => 0.5, 'title' => 'Reduce unused JavaScript', 'details' => ['overallSavingsMs' => 900]], 'manual' => ['score' => null, 'title' => 'Not scored', 'metricSavings' => ['LCP' => 999]],
        ]],
    ]);
}
// Tests write what Google knows into files next to the log: ".crux" {"origin|PHONE": record}, ".pages" {path: indexStatusResult}, ".search" {first_open, rows}.
$known = static fn (string $name): array => json_decode((string) @file_get_contents(getenv('STUB_LOG') . ".$name"), true) ?? [];
if (preg_match('#^/v1/records:query(History)?Record$#', $path, $m)) {
    $mode === 'crux_off' && $error(403, 'SERVICE_DISABLED');
    $question = json_decode($raw, true);
    $record = $known(isset($m[1]) ? 'history' : 'crux')[($question['origin'] ?? $question['url'] ?? '') . "|{$question['formFactor']}"] ?? null;
    $record === null ? $error(404, 'NOT_FOUND', 'chrome ux report data not found') : $say(200, ['record' => $record]);
}
($headers['authorization'] ?? '') === 'Bearer token-of-the-test' || $error(401, 'authError');
$mode === 'api_off' && $error(403, 'accessNotConfigured');
$mode === 'forbidden' && $error(403, 'forbidden');
$mode === 'quota' && $error(429, 'rateLimitExceeded');
if ($path === '/webmasters/v3/sites') {
    $say(200, $mode === 'no_sites' ? (object) [] : ['siteEntry' => [['siteUrl' => 'https://www.gimt.example/', 'permissionLevel' => 'siteFullUser'], ['siteUrl' => 'sc-domain:gimt.example', 'permissionLevel' => 'siteOwner'], ['siteUrl' => 'https://foreign.example/', 'permissionLevel' => 'siteUnverifiedUser']]]);
}
if ($path === '/v1/urlInspection/index:inspect') {
    $url = json_decode($raw, true)['inspectionUrl'];
    $pages = $known('pages');
    if ($pages !== []) {
        $result = $pages[parse_url($url, PHP_URL_PATH)] ?? ['verdict' => 'NEUTRAL', 'coverageState' => 'URL is unknown to Google'];
        match ($result) {
            'quota' => $error(429, 'rateLimitExceeded'),
            'broken' => $error(500, 'backendError'),
            'refused' => $error(400, 'invalidArgument', 'You do not own this site.'),
            default => $say(200, ['inspectionResult' => ['inspectionResultLink' => 'https://search.google.com/search-console/inspect?x', 'indexStatusResult' => $result]]),
        };
    }
    $say(200, ['inspectionResult' => ['inspectionResultLink' => 'https://search.google.com/search-console/inspect?x', 'indexStatusResult' => ['verdict' => 'PASS', 'coverageState' => 'Submitted and indexed', 'robotsTxtState' => 'ALLOWED', 'indexingState' => 'INDEXING_ALLOWED', 'lastCrawlTime' => '2026-12-20T10:00:00Z', 'pageFetchState' => 'SUCCESSFUL', 'googleCanonical' => 'https://gimt.example/shop', 'userCanonical' => 'https://gimt.example/shop'],
        'richResultsResult' => ['verdict' => 'PASS', 'detectedItems' => [['richResultType' => 'Breadcrumbs', 'items' => []]]]]]);
}
if (preg_match('#^/webmasters/v3/sites/([^/]+)/sitemaps(?:/(.+))?$#', $path)) {
    $_SERVER['REQUEST_METHOD'] === 'PUT' && $say(204, null);
    $say(200, ['sitemap' => [['path' => 'https://gimt.example/sitemap.xml', 'lastSubmitted' => '2026-12-01T00:00:00Z', 'lastDownloaded' => '2026-12-26T00:00:00Z', 'isPending' => false, 'isSitemapsIndex' => true, 'warnings' => '1', 'errors' => '0', 'contents' => [['type' => 'web', 'submitted' => '500'], ['type' => 'image', 'submitted' => '82']]]]]);
}
if (str_ends_with($path, '/searchAnalytics/query')) {
    $query = json_decode($raw, true);
    if (($query['dataState'] ?? '') === 'all') {
        ['first_open' => $open, 'rows' => $rows] = $known('search') + ['first_open' => null, 'rows' => []];
        $filter = $query['dimensionFilterGroups'][0]['filters'][0]['expression'] ?? null;
        $groups = [];
        foreach ($rows as $one) { // {date, query, page, clicks, impressions, position}
            if ($one['date'] >= $query['startDate'] && $one['date'] <= $query['endDate'] && ($filter === null || preg_match('~' . str_replace('~', '\~', $filter) . '~u', $one['query']) === 1)) {
                $groups[implode("\n", array_map(static fn (string $dimension): string => $one[$dimension], $query['dimensions']))][] = $one;
            }
        }
        $answer = [];
        foreach ($groups as $keys => $group) {
            $impressions = array_sum(array_column($group, 'impressions'));
            $answer[] = ['keys' => explode("\n", $keys), 'clicks' => array_sum(array_column($group, 'clicks')), 'impressions' => $impressions, 'position' => array_sum(array_map(static fn (array $one): float => $one['position'] * $one['impressions'], $group)) / $impressions];
        }
        $answer = array_slice($answer, $query['startRow'] ?? 0, $query['rowLimit'] ?? 1000);
        $say(200, ['rows' => $answer] + (in_array('date', $query['dimensions'], true) && $open !== null ? ['metadata' => ['first_incomplete_date' => $open]] : []));
    }
    $isNow = $query['endDate'] >= date('Y-m-d', strtotime('-9 days'));
    $row = static fn (array $keys, int $clicks, int $impressions, float $position): array => ['keys' => $keys, 'clicks' => $clicks, 'impressions' => $impressions, 'ctr' => $clicks / $impressions, 'position' => $position];
    $say(200, match ($query['dimensions']) {
        [] => ['rows' => [$isNow ? $row([], 120, 4000, 11.27) : $row([], 80, 3000, 13.4)]],
        ['date'] => ['rows' => [$row([$query['endDate'] > date('Y-m-d', strtotime('-4 days')) ? date('Y-m-d', strtotime('-4 days')) : $query['endDate'], ], 7, 200, 9.5)]],
        ['query'] => ['rows' => $isNow
            ? [$row(['ncert books'], 60, 900, 3.2), $row(['upsc polity'], 10, 1500, 12.6), $row(['tet guide'], 5, 100, 31.0)]
            : [$row(['ncert books'], 40, 800, 4.0), $row(['upsc polity'], 25, 1400, 9.9), $row(['old term'], 9, 90, 6.0)]],
        default => (object) [],
    });
}
$error(404, 'notFound');
