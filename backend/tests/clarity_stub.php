<?php
declare(strict_types=1);

/**
 * A tiny Clarity for "php -S". The keys and metrics are the ones that Microsoft and others report, see docs/INTEGRATIONS.md;
 * nobody has compared them with a real project. The file next to the log chooses the case; "device:broken" is for one split only.
 */
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$split = $_GET['dimension1'] ?? '';
file_put_contents(getenv('STUB_LOG'), json_encode(['method' => $_SERVER['REQUEST_METHOD'], 'path' => $path, 'query' => $_GET, 'auth' => getallheaders()['Authorization'] ?? null]) . "\n", FILE_APPEND);
$mode = trim((string) @file_get_contents(getenv('STUB_LOG') . '.mode'));
if (str_contains($mode, ':')) {
    [$only, $mode] = explode(':', $mode);
    $mode = $only === strtolower($split ?: 'total') ? $mode : '';
}
$say = static function (int $status, string $body): never {
    http_response_code($status);
    header('Content-Type: application/json');
    exit($body);
};
$path === '/project-live-insights' || $say(404, 'Not found');
match ($mode) {
    'wrong' => $say(401, 'Unauthorized: ' . (getallheaders()['Authorization'] ?? '')),
    'forbidden' => $say(403, 'Forbidden'),
    'used_up' => $say(429, 'Exceeded daily limit'),
    'down' => $say(503, '<html>Service unavailable</html>'),
    'unknown_split' => $say(400, 'Bad request'),
    'broken' => $say(200, '[{"metricName":"Traffic","informa'),
    'other' => $say(200, '{"message":"ok"}'),
    'strange' => $say(200, '[{"metricName":"Weather","information":[{"sun":"1"}]}]'),
    'empty' => $say(200, '[]'),
    'cut_off' => (static function (): never { header('Content-Length: 500'); exit('['); })(),
    default => null,
};

$isOld = $mode === 'old_names'; // the spelling of the documentation, numbers as numbers
$days = (int) $_GET['numOfDays'];
$rows = match ($split) {
    '' => ['' => 400],
    'Device' => ['Mobile' => 300, 'PC' => 100],
    'URL' => [
        'https://gimt.example/' => 200, 'https://www.gimt.example/product/polity?utm_source=x' => 60, 'https://gimt.example/product/polity/' => 40,
        'https://gimt.example/account/orders/GIMT-1' => 3, 'https://gimt.example/account/orders/GIMT-2' => 1, 'https://foreign.example/shop' => 50, '/cart' => 30,
    ],
    'Country/Region', 'Country' => ['India' => 390, 'Nepal' => 10],
    'Source' => ['google' => 250, '' => 150],
    'Browser' => ['ChromeMobile' => 300, 'Edge' => 100],
    'OS' => ['Android' => 300, 'Windows' => 100],
};
$key = ['URL' => 'Url', 'Country/Region' => $isOld ? 'Country/Region' : 'Country'][$split] ?? $split;
$information = static function (callable $values) use ($rows, $key, $isOld): array {
    $list = [];
    foreach ($rows as $name => $sessions) {
        $row = $values((string) $name, $sessions);
        if ($row !== null) {
            $list[] = ($isOld ? $row : array_map(strval(...), $row)) + ($key === '' ? [] : [$key => (string) $name]);
        }
    }
    return $list;
};
$trouble = static fn (float $share, int $each): callable => static fn (string $name, int $sessions): ?array => $sessions < 10 ? null : [
    'sessionsCount' => $sessions * $days, 'sessionsWithMetricPercentage' => $name === 'PC' ? $share / 4 : $share, 'sessionsWithoutMetricPercentage' => 100 - $share, 'pagesViews' => $sessions * 2 * $days, 'subTotal' => $sessions * $each * $days,
];
$say(200, json_encode([
    ['metricName' => 'Traffic', 'information' => $information(static fn (string $name, int $sessions): array => [
        'totalSessionCount' => $sessions * $days, 'totalBotSessionCount' => intdiv($sessions, 10) * $days, $isOld ? 'distantUserCount' : 'distinctUserCount' => intdiv($sessions * 4, 5), $isOld ? 'PagesPerSessionPercentage' : 'pagesPerSessionPercentage' => 2.25,
    ])],
    ['metricName' => $isOld ? 'Scroll Depth' : 'ScrollDepth', 'information' => $information(static fn (string $name): array => ['averageScrollDepth' => $name === '/cart' ? 140 : 35.5])],
    ['metricName' => $isOld ? 'Engagement Time' : 'EngagementTime', 'information' => $information(static fn (string $name, int $sessions): array => ['totalTime' => 90 * $sessions * $days, 'activeTime' => 40 * $sessions * $days])],
    ['metricName' => $isOld ? 'Rage Click Count' : 'RageClickCount', 'information' => $information($trouble(4, 1))],
    ['metricName' => $isOld ? 'Dead Click Count' : 'DeadClickCount', 'information' => $information($trouble(28.5, 2))],
    ['metricName' => $isOld ? 'Quickback Click' : 'QuickbackClick', 'information' => $information($trouble(1, 1))],
    ['metricName' => $isOld ? 'Excessive Scroll' : 'ExcessiveScroll', 'information' => []],
    ['metricName' => $isOld ? 'Script Error Count' : 'ScriptErrorCount', 'information' => $information($trouble(3, 1))],
], JSON_THROW_ON_ERROR)); // no "ErrorClickCount": Clarity did not say
