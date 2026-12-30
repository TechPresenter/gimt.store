<?php
declare(strict_types=1);

require_once __DIR__ . '/integrations_fixtures.php';

use Gimt\Clarity\Answer;
use Gimt\Clarity\Calls;
use Gimt\Clarity\ClarityException;
use Gimt\Clarity\Fetch;
use Gimt\Clarity\Schedule;
use Gimt\Clarity\Store;
use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Support\Integrations;

const TOKEN = 'eyJhbGciOiJub25lIn0.eyJuYW1lIjoiaW52ZW50ZWQifQ.ThisTokenIsInventedForTheTest-9876';

$log = Config::storage('clarity.log');
$port = startStub(static fn (int $port): array => ['-S', "127.0.0.1:$port", __DIR__ . '/clarity_stub.php'], ['STUB_LOG' => $log]);
$api = static function (int $port): void {
    putenv("CLARITY_API=http://127.0.0.1:$port");
    putenv('APP_URL=https://www.gimt.example');
    Config::load(Config::root());
};
$api($port);
$mode = static fn (string $mode): int => file_put_contents("$log.mode", $mode);
$asked = static fn (): array => array_map(static fn (string $line): array => json_decode($line, true), file($log));
$utc = static fn (string $time): DateTimeImmutable => new DateTimeImmutable($time, new DateTimeZone('UTC'));
$connect = static function () use ($mode): void {
    foreach (['clarity_periods', 'clarity_calls'] as $table) {
        Db::pdo()->exec("DELETE FROM $table");
    }
    Integrations::save('clarity', [], ['token' => TOKEN]);
    $mode('');
};
$status = static function (callable $body): int {
    try {
        $body();
    } catch (ClarityException $e) {
        return $e->status;
    }
    throw new RuntimeException('nothing was thrown');
};
$row = static fn (string $part, string $name): ?array => Db::one('SELECT n.* FROM clarity_numbers n JOIN clarity_periods p ON p.id = n.period_id WHERE p.last_day IS NOT NULL AND part = ? AND name = ? ORDER BY p.last_day DESC LIMIT 1', [$part, $name]);

test('names are read without regard to case and spaces, numbers may be text', static function (): void {
    $read = static fn (array $traffic, string $part): array => Answer::read([['metricName' => 'traffic ', 'information' => [$traffic]]], $part)['rows'];
    $expected = ['name' => 'India', 'sessions' => 12.0, 'visitors' => 9.0, 'pages_per_session' => 1.09];
    foreach ([
        ['totalSessionCount' => '12', 'distinctUserCount' => '9', 'pagesPerSessionPercentage' => 1.0904, 'Country' => 'India'],
        ['TotalSessionCount' => 12, 'distantUserCount' => 9, 'PagesPerSessionPercentage' => '1.09', 'Country/Region' => 'India'],
        ['total session count' => 12.0, 'distinctUserCount' => 9, 'pagesPerSessionPercentage' => 1.09, 'somethingNew' => ' India '],
    ] as $traffic) {
        same($expected, array_filter($read($traffic, 'country')[0], static fn (mixed $value): bool => $value !== null));
    }
    same(null, $read(['totalSessionCount' => 5, 'distinctUserCount' => 'many'], 'total')[0]['visitors'], 'no number');
    same([['name' => '10', 'sessions' => 3.0]], array_map(static fn (array $r): array => array_slice($r, 0, 2), $read(['totalSessionCount' => 3, 'OS' => 10], 'os')), 'a name that looks like a number');
});

test('pages are paths of this shop; other websites are left out and variants added up', static function (): void {
    foreach ([
        'https://gimt.example/Product/x?utm_source=a#b' => '/Product/x', 'www.gimt.example/cart/' => '/cart', '/shop?page=2' => '/shop', 'https://gimt.example' => '/',
        'https://gimt.example.evil.example/' => null, '//foreign.example/shop' => null, 'https://gimt.example/account/orders/GIMT-77/print' => '/account/orders/*/print', '' => null,
    ] as $address => $path) {
        same($path, Answer::path($address), $address);
    }
    same(190, mb_strlen(Answer::path('/' . str_repeat('a', 500))));
});

test('without a token nothing is planned and nothing is asked', static function () use ($utc): void {
    same(null, Schedule::nextAt($utc('2026-12-10 00:10')));
});

test('a night fetches seven parts, and a second run changes nothing', static function () use ($connect, $asked, $utc, $row): void {
    $connect();
    $now = $utc('2026-12-10 00:06');
    check(Schedule::nextAt($utc('2026-12-10 00:01')) == $utc('2026-12-10 00:05'), 'not before the day is over');
    check(Schedule::nextAt($now) <= $now, 'due');
    same(7, Fetch::days($now, 60));
    same([null, 'Device', 'URL', 'Source', 'Country/Region', 'Browser', 'OS'], array_map(static fn (array $r): ?string => $r['query']['dimension1'] ?? null, $asked()));
    same(['GET', '/project-live-insights', '1', 'Bearer ' . TOKEN], [$asked()[0]['method'], $asked()[0]['path'], $asked()[0]['query']['numOfDays'], $asked()[0]['auth']]);
    $total = $row('total', '');
    same([400, 40, 320, '2.25', '35.50', '36000.00', '16000.00'], array_values(array_intersect_key($total, array_flip(['sessions', 'bot_sessions', 'visitors', 'pages_per_session', 'scroll', 'total_time', 'active_time']))));
    same([400, '4.00', 800, '28.50', 0, '0.00', null, null], [$total['rage'], $total['rage_share'], $total['dead'], $total['dead_share'], $total['excessive_scroll'], $total['excessive_scroll_share'], $total['click_error'], $total['click_error_share']], 'none, and not said');
    same(['/' => 200, '/account/orders/*' => 4, '/cart' => 30, '/product/polity' => 100], Db::pairs("SELECT name, sessions FROM clarity_numbers WHERE part = 'page' ORDER BY name"));
    same([200, '28.50', null, null], [$row('page', '/product/polity')['dead'], $row('page', '/product/polity')['dead_share'], $row('page', '/product/polity')['visitors'], $row('page', '/cart')['scroll']], 'added, weighted, not known, above 100');
    same([150, 10], [$row('source', '')['sessions'], $row('country', 'Nepal')['sessions']]);
    same(['last_day' => '2026-12-09', 'days' => 1, 'is_cut' => 0], Db::one('SELECT last_day, days, is_cut FROM clarity_periods'));
    check(Schedule::nextAt($now) == $utc('2026-12-11 00:05'), 'tomorrow');
    same(0, Fetch::days($now, 60));
    same([7, 3], [count($asked()), Calls::left($now)]);
});

test('the spelling of the documentation gives the same numbers', static function () use ($connect, $mode, $utc, $row): void {
    $before = array_diff_key($row('total', ''), ['period_id' => 1]);
    $connect();
    $mode('old_names');
    same(7, Fetch::days($utc('2026-12-10 00:06'), 60));
    same($before, array_diff_key($row('total', ''), ['period_id' => 1]));
    same(390, $row('country', 'India')['sessions']);
});

test('after days without a request one period covers up to three of them', static function () use ($connect, $utc, $asked): void {
    $connect();
    Fetch::days($utc('2026-12-10 00:06'), 60);
    Fetch::days($utc('2026-12-12 00:06'), 60);
    same('2', $asked()[count($asked()) - 1]['query']['numOfDays']);
    Fetch::days($utc('2026-12-20 00:06'), 60);
    same([['last_day' => '2026-12-09', 'days' => 1], ['last_day' => '2026-12-11', 'days' => 2], ['last_day' => '2026-12-19', 'days' => 3]], Db::all('SELECT last_day, days FROM clarity_periods ORDER BY last_day'));
    check(Schedule::nextAt($utc('2026-12-22 04:30')) == $utc('2026-12-23 00:05'), 'too late for a whole day: the next night');
});

test('what fails is repeated later, and what is there stays', static function () use ($connect, $mode, $utc, $status): void {
    $connect();
    $mode('url:down');
    $now = $utc('2026-12-10 00:06');
    same(503, $status(static fn () => Fetch::days($now, 60)));
    same('total,device', Db::value('SELECT parts FROM clarity_periods'));
    check(Schedule::nextAt($now) == $utc('2026-12-10 00:36'), 'half an hour later');
    $mode('');
    same(5, Fetch::days($utc('2026-12-10 00:36'), 60));
    same(['total,device,page,source,country,browser,os', 2], [Db::value('SELECT parts FROM clarity_periods'), Calls::left($now)]);

    $connect();
    $mode('down');
    foreach (['00:06', '00:36', '01:36', '03:36'] as $time) {
        check(Schedule::nextAt($utc("2026-12-10 $time")) == $utc($time === '00:06' ? '2026-12-10 00:05' : "2026-12-10 $time"), "due at $time");
        $status(static fn () => Fetch::days($utc("2026-12-10 $time"), 60));
    }
    check(Schedule::nextAt($utc('2026-12-10 03:37')) == $utc('2026-12-11 00:05'), 'the window is over');
});

test('a split that cannot be read does not stop the others', static function () use ($connect, $mode, $utc, $status): void {
    $connect();
    $mode('device:broken');
    same(200, $status(static fn () => Fetch::days($utc('2026-12-10 00:06'), 60)));
    same('total,page,source,country,browser,os', Db::value('SELECT parts FROM clarity_periods'));
    $connect();
    $mode('os:unknown_split');
    same(400, $status(static fn () => Fetch::days($utc('2026-12-10 00:06'), 60)));
    check(!isset(Schedule::missing($utc('2026-12-10 00:06'))['parts']['os']), 'not asked again for a month');
    check(isset(Schedule::missing($utc('2027-01-15 00:06'))['parts']['os']), 'but later');
});

test('the countries are asked for by their second name when the first is unknown', static function () use ($connect, $mode, $utc, $row): void {
    foreach (['unknown_split', 'broken'] as $case) {
        $connect();
        $mode("country/region:$case");
        same([7, 390, 2], [Fetch::days($utc('2026-12-10 00:06'), 60), $row('country', 'India')['sessions'], Calls::left($utc('2026-12-10 00:06'))]);
        same($case === 'broken' ? ['Country/Region', 'Country'] : ['Country'], Schedule::missing($utc('2026-12-11 00:06'))['parts']['country']);
    }
});

test('every kind of refusal has its own words and stores nothing', static function () use ($connect, $mode, $utc, $status, $api, $port): void {
    foreach (['wrong' => 401, 'forbidden' => 403, 'used_up' => 429, 'down' => 503, 'broken' => 200, 'other' => 200, 'strange' => 200, 'cut_off' => 0] as $case => $expected) {
        $connect();
        $mode($case);
        same($expected, $status(static fn () => Fetch::days($utc('2026-12-10 00:06'), 60)), $case);
        same([0, 1, $expected], [Db::value('SELECT COUNT(*) FROM clarity_periods'), Db::value('SELECT COUNT(*) FROM clarity_calls'), Db::value('SELECT status FROM clarity_calls')], $case);
    }
    $connect();
    $api(1); // nobody listens there
    same(0, $status(static fn () => Fetch::days($utc('2026-12-10 00:06'), 60)));
    $api($port);
    $texts = array_map(ClarityException::explain(...), [0, 200, 401, 403, 429, 503]);
    same(6, count(array_unique($texts)));
});

test('an empty answer is a day without visits, not a day without numbers', static function () use ($connect, $mode, $utc, $row): void {
    $connect();
    $mode('empty');
    same(7, Fetch::days($utc('2026-12-10 00:06'), 60));
    same([0, null, null], [$row('total', '')['sessions'], $row('total', '')['visitors'], $row('total', '')['rage']]);
});

test('a refused token rests until tomorrow or until there is a new one', static function () use ($connect, $mode, $utc, $status): void {
    $connect();
    $mode('wrong');
    $now = $utc('2026-12-10 00:06');
    $status(static fn () => Fetch::days($now, 60));
    same([true, 1], [Schedule::isRefused(), Db::value("SELECT COUNT(*) FROM notifications WHERE link = '/admin/analytics/clarity'")]);
    check(Schedule::nextAt($now) == $utc('2026-12-11 00:05'), 'tomorrow');
    Integrations::save('clarity', [], ['token' => TOKEN . 'x']);
    check(Schedule::nextAt($now) == $utc('2026-12-10 00:36'), 'the new token is tried today');
});

test('never more than ten requests a day, counted by UTC', static function () use ($connect, $mode, $utc, $status, $asked): void {
    $connect();
    $now = $utc('2026-12-10 23:59');
    Fetch::days($utc('2026-12-10 00:06'), 60);
    for ($i = 0; $i < 3; $i++) {
        Fetch::latest(TOKEN, 'latest', $now);
    }
    $before = count($asked());
    same([0, 429, $before], [Calls::left($now), $status(static fn () => Fetch::latest(TOKEN, 'latest', $now)), count($asked())], 'the eleventh is not sent');
    same([1, 400], [Db::value('SELECT COUNT(*) FROM clarity_periods WHERE last_day IS NULL'), (int) Fetch::latest(TOKEN, 'latest', $now->modify('+2 minutes'))['sessions']], 'only the newest stays; a new day begins');
    same(1, Db::value('SELECT COUNT(*) FROM clarity_periods WHERE last_day IS NULL'));

    $connect();
    $mode('used_up');
    $status(static fn () => Fetch::latest(TOKEN, 'latest', $now));
    same(0, Calls::left($now), 'Clarity says it is enough');
});

test('days older than 400 days are deleted', static function () use ($connect): void {
    $connect();
    foreach (['-399 days', '-402 days'] as $day) {
        Store::save(date('Y-m-d', strtotime($day)), 1, new DateTimeImmutable(), 'total', Answer::read([], 'total'));
    }
    same([1, 1, 1], [Store::cleanup(), Db::value('SELECT COUNT(*) FROM clarity_periods'), Db::value('SELECT COUNT(*) FROM clarity_numbers')]);
});

test('only super admins handle the token; it never comes back', static function () use ($mode): void {
    Db::pdo()->exec('DELETE FROM clarity_calls');
    Integrations::remove('clarity');
    $mode('');
    [$owner, $manager, $catalog, $orders] = array_map(signIn(...), ['super_admin', 'manager', 'catalog', 'orders']);
    $url = '/admin/analytics/clarity';
    same([401, 403, 200, 200], array_map(static fn (Browser $who): int => $who->send('GET', "$url/connection")['status'], [new Browser(), $orders, $catalog, $manager]));
    foreach ([['PUT', '/connection', ['token' => TOKEN]], ['DELETE', '/connection', null], ['POST', '/check', []]] as [$method, $path, $body]) {
        same([403, 403], [$manager->send($method, $url . $path, $body)['status'], $catalog->send($method, $url . $path, $body)['status']], "$method $path");
    }
    same([403, 409], [$catalog->send('POST', "$url/fetch")['status'], $manager->send('POST', "$url/fetch")['status']]);
    foreach (['too short', str_repeat('two words ', 10), ''] as $bad) {
        check($owner->send('PUT', "$url/connection", ['token' => $bad])['error']['fields']['token'] !== '', $bad);
    }
    $old = 'a.' . rtrim(strtr(base64_encode('{"exp":1700000000}'), '+/', '-_'), '=') . '.' . str_repeat('x', 40);
    check(str_contains($owner->send('PUT', "$url/connection", ['token' => $old])['error']['fields']['token'], 'expired on 15 Nov 2023'), 'expired');
    $valid = 'a.' . rtrim(strtr(base64_encode('{"exp":1999999999}'), '+/', '-_'), '=') . '.' . str_repeat('x', 40);
    same('2033-05-18T09:03:19+05:30', $owner->send('PUT', "$url/connection", ['token' => $valid])['data']['token_expires_at']);

    $state = $owner->send('PUT', "$url/connection", ['token' => ' ' . TOKEN . "\n"])['data'];
    same([true, '9876', true, null, null], [$state['connection']['has_token'], $state['connection']['token_ending'], $state['can_change'], $state['connection']['check'], $state['token_expires_at']]);
    same([null, false], [($seen = $manager->send('GET', "$url/connection")['data'])['connection']['token_ending'], $seen['can_change']]);

    $check = $owner->send('POST', "$url/check")['data'];
    same([true, 9], [$check['ok'], $check['calls']['left']]);
    check(str_contains($check['message'], '400 visits') && str_contains($check['message'], 'one of the ten requests') && str_contains($check['message'], 'Left for today: 9.'), $check['message']);
    $mode('wrong');
    $check = $owner->send('POST', "$url/check", ['token' => str_repeat('typed-', 10)])['data'];
    same([false, 8, false], [$check['ok'], $check['calls']['left'], $owner->send('GET', "$url/connection")['data']['is_refused']], 'a typed token says nothing about the saved one');
    check(!$owner->send('POST', "$url/check")['data']['ok'] && $owner->send('GET', "$url/connection")['data']['is_refused'], 'the saved one is refused');
    $mode('');
    $fetched = $manager->send('POST', "$url/fetch")['data'];
    same([400, 6, false, true], [$fetched['latest']['numbers']['sessions'], $fetched['state']['calls']['left'], $fetched['state']['is_refused'], $fetched['state']['last_fetch']['ok']]);
    $mode('down');
    $answer = $manager->send('POST', "$url/fetch");
    same([409, 'Clarity has a problem at the moment. Try again later.'], [$answer['status'], $answer['error']['message']]);

    $everything = writtenDown() . json_encode([$owner->send('GET', "$url/connection")['data'], $owner->send('GET', $url)['data'], Db::all('SELECT * FROM clarity_calls')]);
    foreach (['eyJhbGci', 'ThisTokenIsInvented', 'typed-typed', TOKEN] as $secret) {
        check(!str_contains($everything, $secret), "$secret is written down");
    }
    check(str_contains($everything, 'Bearer [removed]'), 'the answer of Clarity is in the log, without the token');
    same([200, false], [($gone = $owner->send('DELETE', "$url/connection"))['status'], $gone['data']['connection']['has_token']]);
    same(404, $owner->send('DELETE', "$url/connection")['status']);
    same(3, Db::value("SELECT COUNT(*) FROM audit_logs WHERE entity_id = 'clarity' AND action LIKE 'integration.%'"));
});
