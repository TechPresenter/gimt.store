<?php
declare(strict_types=1);

/** A tiny Bing Webmaster Tools for "php -S", with the documented shapes. A file next to the log chooses an error. */
$method = basename((string) parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH));
file_put_contents(getenv('STUB_LOG'), json_encode(['method' => $method, 'query' => array_diff_key($_GET, ['apikey' => 1])]) . "\n", FILE_APPEND);
$mode = trim((string) @file_get_contents(getenv('STUB_LOG') . '.mode'));
$say = static function (int $status, array $json): never {
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    exit(json_encode($json));
};
$mode === 'broken' && $say(500, []);
$mode === 'throttled' && $say(400, ['ErrorCode' => 4, 'Message' => 'ThrottleUser']);
($mode === 'bad_key' || ($_GET['apikey'] ?? '') !== 'abcdef0123456789abcdef0123456789') && $say(400, ['ErrorCode' => 3, 'Message' => 'InvalidApiKey']);
$site = static fn (string $url, bool $isVerified): array => ['__type' => 'Site:#Microsoft.Bing.Webmaster.Api', 'AuthenticationCode' => 'x', 'DnsVerificationCode' => 'y', 'IsVerified' => $isVerified, 'Url' => $url];
$page = (int) ($_GET['page'] ?? 0);
$say(200, ['d' => match ($method) {
    'GetUserSites' => match ($mode) {
        'none' => [$site('https://other.example/', true)],
        'unverified' => [$site('https://www.gimt.example/', false)],
        default => [$site('http://gimt.example/', false), $site('https://www.gimt.example/', true)],
    },
    'GetLinkCounts' => $mode === 'empty' ? ['Links' => [], 'TotalPages' => 0] : ['Links' => [['Count' => 3, 'Url' => 'https://www.gimt.example/' . ['shop', 'exam/upsc'][$page]]], 'TotalPages' => 2],
    'GetUrlLinks' => str_contains($_GET['link'], 'upsc')
        ? ['Details' => [['AnchorText' => 'Word 3', 'Url' => 'https://bing3.example/a']], 'TotalPages' => 1]
        : ['Details' => $page === 0 ? [['AnchorText' => 'Word 1', 'Url' => 'https://bing1.example/a'], ['AnchorText' => 'Own', 'Url' => 'https://www.gimt.example/blog']] : [['AnchorText' => '', 'Url' => 'https://bing2.example/a']], 'TotalPages' => 2],
}]);
