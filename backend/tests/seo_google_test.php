<?php
declare(strict_types=1);

require_once __DIR__ . '/integrations_fixtures.php';

use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Core\FileCache;
use Gimt\Seo\Google\Google;
use Gimt\Seo\Google\PageSpeed;
use Gimt\Seo\SpeedTests;

// A throw-away key pair, made for this run only.
$options = ['private_key_bits' => 2048, 'private_key_type' => OPENSSL_KEYTYPE_RSA];
$options += PHP_OS_FAMILY === 'Windows' ? ['config' => dirname(PHP_BINARY) . '/extras/ssl/openssl.cnf'] : [];
$pair = openssl_pkey_new($options);
openssl_pkey_export($pair, $privateKey, null, $options);
$publicKey = openssl_pkey_get_details($pair)['key'];
file_put_contents(Config::storage('public.pem'), $publicKey);
$file = json_encode(['type' => 'service_account', 'project_id' => 'test-project', 'private_key_id' => 'kid1', 'private_key' => $privateKey, 'client_email' => 'reader@test-project.iam.gserviceaccount.com', 'token_uri' => 'https://evil.example/token']);

$log = Config::storage('google.log');
$port = startStub(static fn (int $port): array => ['-S', "127.0.0.1:$port", __DIR__ . '/seo_google_stub.php'], ['STUB_LOG' => $log, 'STUB_KEY' => Config::storage('public.pem')]);
$env = static function (string $url) use ($port): void {
    putenv("GOOGLE_API=http://127.0.0.1:$port");
    putenv("APP_URL=$url");
    Config::load(Config::root());
};
$env('http://localhost:3100');
$mode = static function (string $mode) use ($log): void {
    file_put_contents("$log.mode", $mode);
    FileCache::flush('google');
};
$asked = static fn (string $path): array => array_values(array_filter(array_map(static fn (string $line): array => json_decode($line, true), file($log)), static fn (array $r): bool => str_contains($r['path'], $path)));
$owner = signIn('super_admin');
$manager = signIn('manager');

test('the sign-in is a signed statement as Google describes it', static function () use ($file, $publicKey): void {
    $jwt = Google::jwt(Google::readKey($file) + ['site' => ''], 1_800_000_000);
    [$head, $claims, $signature] = array_map(static fn (string $part): string => base64_decode(strtr($part, '-_', '+/')), explode('.', $jwt));
    same(['alg' => 'RS256', 'typ' => 'JWT', 'kid' => 'kid1'], json_decode($head, true));
    same(['iss' => 'reader@test-project.iam.gserviceaccount.com', 'scope' => 'https://www.googleapis.com/auth/webmasters', 'aud' => 'https://oauth2.googleapis.com/token', 'iat' => 1_800_000_000, 'exp' => 1_800_003_600], json_decode($claims, true));
    same(1, openssl_verify(substr($jwt, 0, strrpos($jwt, '.')), $signature, $publicKey, OPENSSL_ALGO_SHA256));
    check(!str_contains($jwt, '='), 'no padding');
});

test('wrong key files are explained', static function (): void {
    foreach (['not json', '{"type":"authorized_user"}', '{"type":"service_account"}', '{"type":"service_account","client_email":"a@b.in","private_key":"x"}'] as $bad) {
        $error = throws('validation_failed', static fn () => Google::readKey($bad));
        check(strlen($error->fields['service_account']) > 20, $bad);
    }
});

test('nothing is shown before a key is saved, and only a super admin saves it', static function () use ($owner, $manager, $file): void {
    same(409, $owner->send('GET', '/admin/seo/search')['status']);
    same(null, $owner->send('GET', '/admin/seo/google')['data']['client_email']);
    same(403, $manager->send('PUT', '/admin/seo/google', ['service_account' => $file, 'site' => ''])['status']);
    same(422, $owner->send('PUT', '/admin/seo/google', ['site' => 'gimt.example'])['status'], 'a key is needed');
    $answer = $owner->send('PUT', '/admin/seo/google', ['service_account' => $file, 'pagespeed_key' => 'AIzaTestTestTestTestTest1234', 'site' => '']);
    same([200, 'reader@test-project.iam.gserviceaccount.com', true, true, '1234'], [$answer['status'], $answer['data']['client_email'], $answer['data']['connection']['has_private_key'], $answer['data']['connection']['has_pagespeed_key'], $answer['data']['connection']['pagespeed_key_ending']]);
    same([200, null], [($m = $manager->send('GET', '/admin/seo/google'))['status'], $m['data']['connection']['pagespeed_key_ending']]);
});

test('the check finds the website and says in plain words what is wrong', static function () use ($owner, $mode, $env): void {
    $check = static fn (): array => $owner->send('POST', '/admin/seo/google/check')['data'];
    $mode('');
    $answer = $check();
    same([false, ['https://www.gimt.example/', 'sc-domain:gimt.example']], [$answer['ok'], $answer['sites']], 'two websites and none is this shop');
    $env('https://www.gimt.example');
    same([true, 'sc-domain:gimt.example'], [($answer = $check())['ok'], $answer['site']], 'the domain covers everything');
    foreach (['deleted_key' => 'does not know this key', 'api_off' => 'switched off', 'forbidden' => 'Users and permissions', 'no_sites' => 'may not see any website', 'quota' => 'no more requests'] as $case => $words) {
        $mode($case);
        $answer = $check();
        check(!$answer['ok'] && str_contains($answer['message'], $words), "$case: {$answer['message']}");
    }
    $mode('');
    same(true, $check()['ok']);
    same(true, $owner->send('GET', '/admin/seo/google')['data']['connection']['check']['ok']);
});

test('the report compares two periods and keeps the answer for a while', static function () use ($manager, $asked): void {
    $report = $manager->send('GET', '/admin/seo/search?days=7')['data'];
    same([120, 4000, 3.0, 11.3], [$report['totals']['current']['clicks'], $report['totals']['current']['impressions'], (float) $report['totals']['current']['ctr'], $report['totals']['current']['position']]);
    same([7, 80], [count($report['days']), $report['totals']['previous']['clicks']]);
    $range = $report['range'];
    same([6, 1], [(int) (new DateTime($range['current']['from']))->diff(new DateTime($range['current']['to']))->days, (int) (new DateTime($range['previous']['to']))->diff(new DateTime($range['current']['from']))->days]);
    same($range['current']['to'], end($report['days'])['date']);

    $table = static fn (string $view): array => $manager->send('GET', "/admin/seo/search/table?days=7&dimension=query&view=$view")['data'];
    same(['ncert books', 'upsc polity', 'tet guide'], array_column($table('all'), 'key'));
    same([['tet guide', 5], ['ncert books', 20]], array_map(static fn (array $r): array => [$r['key'], $r['change']], array_reverse($table('winners'))));
    same([['upsc polity', -15], ['old term', -9]], array_map(static fn (array $r): array => [$r['key'], $r['change']], $table('losers')));
    same(['upsc polity'], array_column($table('chances'), 'key'));

    $count = count($asked('searchAnalytics'));
    $manager->send('GET', '/admin/seo/search?days=7');
    same($count, count($asked('searchAnalytics')), 'answered from the cache');
    $manager->send('GET', '/admin/seo/search?days=7&query=ncert%20books&device=MOBILE&ai=1');
    $last = array_slice($asked('searchAnalytics'), -1)[0]['body'];
    same([['dimension' => 'query', 'operator' => 'equals', 'expression' => 'ncert books'], ['dimension' => 'device', 'operator' => 'equals', 'expression' => 'MOBILE']], $last['dimensionFilterGroups'][0]['filters']);
    same(['generativeAi', '/webmasters/v3/sites/sc-domain%3Agimt.example/searchAnalytics/query'], [$last['scope'], $asked('searchAnalytics')[0]['path']]);
});

test('a page is inspected and the sitemap submitted for the public address', static function () use ($manager, $asked, $env): void {
    $env('http://localhost:3100');
    $answer = $manager->send('POST', '/admin/seo/search/inspect', ['path' => '/shop'])['data'];
    same(['https://gimt.example/shop', 'PASS', 'Submitted and indexed', ['Breadcrumbs']], [$answer['url'], $answer['verdict'], $answer['coverage'], $answer['rich']['types']]);
    same(['inspectionUrl' => 'https://gimt.example/shop', 'siteUrl' => 'sc-domain:gimt.example', 'languageCode' => 'en'], $asked('urlInspection')[0]['body']);
    same(422, $manager->send('POST', '/admin/seo/search/inspect', ['path' => 'https://evil.example/'])['status']);
    $maps = $manager->send('POST', '/admin/seo/search/sitemaps')['data'];
    same([582, 1, 0], [$maps[0]['urls'], $maps[0]['warnings'], $maps[0]['errors']]);
    same('/webmasters/v3/sites/sc-domain%3Agimt.example/sitemaps/https%3A%2F%2Fgimt.example%2Fsitemap.xml', array_values(array_filter($asked('/sitemaps/'), static fn (array $r): bool => $r['method'] === 'PUT'))[0]['path']);
});

test('speed tests: score, laboratory, visitors and advice; only for a shop Google can reach', static function () use ($manager, $env, $mode, $asked): void {
    same(409, $manager->send('POST', '/admin/seo/speed', ['path' => '/'])['status'], 'a shop on localhost');
    $env('https://www.gimt.example');
    $test = $manager->send('POST', '/admin/seo/speed', ['path' => '/', 'strategy' => 'mobile'])['data'];
    same($test['id'], $manager->send('POST', '/admin/seo/speed', ['path' => '/', 'strategy' => 'mobile'])['data']['id'], 'queued once');
    same('queued', $test['status']);
    $done = $manager->send('POST', "/admin/seo/speed/{$test['id']}/run")['data'];
    same(['done', 78, 3120, 0.04, 'site'], [$done['status'], $done['score'], (int) $done['metrics']['lab']['lcp'], $done['metrics']['field']['cls']['value'], $done['metrics']['field_scope']]);
    same(['Reduce unused JavaScript', 'Improve image delivery'], array_column($done['metrics']['advice'], 'title'));
    same(['https://www.gimt.example/', 'mobile', 'AIzaTestTestTestTestTest1234'], array_values(array_intersect_key($asked('runPagespeed')[0]['query'], ['url' => 1, 'strategy' => 1, 'key' => 1])));

    $broken = $manager->send('POST', '/admin/seo/speed', ['path' => '/broken', 'strategy' => 'desktop'])['data']['id'];
    $answer = $manager->send('POST', "/admin/seo/speed/$broken/run")['data'];
    check($answer['status'] === 'failed' && str_contains($answer['message'], 'did not paint'), $answer['message']);
    $mode('bad_speed_key');
    SpeedTests::run($id = SpeedTests::queue('/shop', 'mobile'));
    check(str_contains(Db::value('SELECT message FROM seo_speed_tests WHERE id = ?', [$id]), 'does not accept the PageSpeed key'), 'the reason is shown');
    $mode('');
    $page = $manager->send('GET', '/admin/seo/speed')['data']['pages'][0];
    same(['Homepage', 78, 1], [$page['name'], $page['mobile']['result']['score'], count($page['mobile']['history'])]);
    same(true, PageSpeed::read(['lighthouseResult' => ['categories' => ['performance' => ['score' => 1]]]])['score'] === 100, 'an answer without visitors');
});

test('an interrupted test does not hang for ever', static function () use ($manager): void {
    $id = SpeedTests::queue('/lost', 'mobile');
    Db::exec("UPDATE seo_speed_tests SET status = 'running', started_at = NOW() - INTERVAL 10 MINUTE WHERE id = ?", [$id]);
    same('failed', $manager->send('GET', "/admin/seo/speed/$id")['data']['status']);
});

test('keys never leave the server and can be removed one by one', static function () use ($owner, $privateKey): void {
    $line = explode("\n", $privateKey)[3];
    foreach ([$line, 'AIzaTestTestTestTestTest1234', 'token-of-the-test'] as $secret) {
        check(!str_contains(writtenDown(), $secret), 'not in tables or logs');
        check(!str_contains($owner->send('GET', '/admin/seo/google')['response']->content(), $secret), 'not in the answer');
        foreach (glob(Config::storage('cache/*')) as $cached) {
            check(is_dir($cached) || !str_contains(file_get_contents($cached), $secret), 'not in the cache');
        }
    }
    $answer = $owner->send('DELETE', '/admin/seo/google/search')['data'];
    same([false, true, null], [$answer['connection']['has_private_key'], $answer['connection']['has_pagespeed_key'], $answer['client_email']]);
    same(false, $owner->send('DELETE', '/admin/seo/google/speed')['data']['connection']['is_saved']);
});
