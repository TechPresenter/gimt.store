<?php
declare(strict_types=1);

require_once __DIR__ . '/analytics_fixtures.php';

use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Core\FileCache;
use Gimt\Support\Settings;

const VISIT_TABLES = ['visit_sessions', 'visit_views', 'visit_events', 'visit_clicks'];

/** @return list<int> rows of the four tables */
function counted(): array
{
    return array_map(static fn (string $table): int => Db::value("SELECT COUNT(*) FROM $table"), VISIT_TABLES);
}

test('a visit grows with every message, and a repeated one changes nothing', static function (): void {
    $book = makeProduct(['slug' => 'algebra']);
    $first = batch('a', 'home', ['view' => ['path' => '/', 'kind' => 'home'], 'arrival' => arrival(['referrer' => 'https://www.google.com/'])]);
    visit($first);
    $row = visitRow('a');
    same(
        ['search', 'Google', 'https://www.google.com/', 'IN', 'phone', 'Chrome', 'Android', 412, 'hi-IN', '/', '/', 1, 0, 0, 0, 1],
        array_map(static fn (string $name): mixed => $row[$name], ['channel', 'source', 'referrer', 'country', 'device', 'browser', 'os', 'screen', 'language', 'landing', 'exit_path', 'views', 'seconds', 'step', 'events', 'has_arrival']),
    );
    same([date('Y-m-d'), visitId('visitor of a')], [$row['day'], $row['visitor']]);

    visit(['seconds' => 30, 'scroll' => 60, 'vitals' => ['lcp' => 2100.4, 'cls' => 80]] + $first);
    visit(['seconds' => 12, 'scroll' => 20, 'vitals' => ['lcp' => 1800, 'inp' => 90]] + $first); // overtaken by the one before
    $second = batch('a', 'algebra', ['view' => ['path' => '/product/algebra', 'kind' => 'product'], 'seconds' => 10, 'events' => [goal('view_item', 'look', ['product_id' => $book]), goal('add_to_cart', 'put', ['product_id' => $book])], 'clicks' => [['target' => 'Add to cart', 'kind' => 'click', 'count' => 2], ['target' => 'Picture', 'kind' => 'dead', 'count' => 1]]]);
    visit($second);
    visit(['clicks' => []] + $second);

    $row = visitRow('a');
    same([2, 40, 1, 2, '/', '/product/algebra'], [$row['views'], $row['seconds'], $row['events'], $row['step'], $row['landing'], $row['exit_path']]);
    $view = Db::one('SELECT * FROM visit_views WHERE token = ?', [visitId('home')]);
    same([30, 60, 2100, 90, 80, null], [$view['seconds'], $view['scroll'], $view['lcp'], $view['inp'], $view['cls'], $view['fcp']]);
    same($book, Db::value('SELECT product_id FROM visit_views WHERE token = ?', [visitId('algebra')]));
    same([1, 2, 2, 2], counted());
    same([['Add to cart', 2, 0, 0], ['Picture', 0, 0, 1]], array_map(array_values(...), Db::all('SELECT target, clicks, rage, dead FROM visit_clicks ORDER BY target')));
});

test('a message that comes too late or not at all does not spoil the visit', static function (): void {
    visit(batch('late', 'second', ['seconds' => 5]));
    same(['direct', 0, '/second'], [visitRow('late')['channel'], visitRow('late')['has_arrival'], visitRow('late')['landing']]);
    visit(batch('late', 'first', ['seconds' => 7, 'arrival' => arrival(['tags' => ['utm_source' => 'whatsapp']])]));
    $row = visitRow('late');
    same(['messaging', 'WhatsApp', 'IN', '/first', '/second', 2, 12], [$row['channel'], $row['source'], $row['country'], $row['landing'], $row['exit_path'], $row['views'], $row['seconds']]);
    visit(batch('late', 'first', ['seconds' => 9, 'arrival' => arrival(['referrer' => 'https://www.bing.com/'])]));
    same(['WhatsApp', 14], [visitRow('late')['source'], visitRow('late')['seconds']], 'the first arrival stays');

    visit(batch('thief', 'first', ['seconds' => 900]));
    same(null, visitRow('thief'), 'the page of another visit is not taken over');
    same(14, visitRow('late')['seconds']);
});

test('messages that arrive at the same moment are counted once', static function (): void {
    $file = Config::storage('worker.php');
    $batches = [batch('race', 'one', ['seconds' => 10, 'arrival' => arrival(), 'events' => [goal('search', 'race-goal', ['label' => 'ncert'])], 'clicks' => [['target' => 'Search', 'kind' => 'click', 'count' => 1]]]), batch('race', 'two', ['seconds' => 20, 'clicks' => [['target' => 'Search', 'kind' => 'click', 'count' => 1]]])];
    file_put_contents($file, '<?php
        require ' . var_export(dirname(__DIR__) . '/src/bootstrap.php', true) . ';
        require ' . var_export(__DIR__ . '/support.php', true) . ';
        while (microtime(true) < (float) $argv[1]) { usleep(200); }
        foreach (json_decode(' . var_export(json_encode($batches), true) . ', true) as $batch) {
            (new Browser())->send("POST", "/visits", $batch, ["user-agent" => ' . var_export(PHONE, true) . ']);
        }');
    $at = (string) (microtime(true) + 1.5);
    $workers = array_map(static function () use ($file, $at): mixed {
        return proc_open([PHP_BINARY, $file, $at], [1 => ['file', Config::storage('worker.out'), 'a'], 2 => ['file', Config::storage('worker.out'), 'a']], $pipes);
    }, range(1, 6));
    array_map(proc_close(...), $workers);
    same('', trim((string) file_get_contents(Config::storage('worker.out'))));
    $row = visitRow('race');
    same([2, 30, 1], [$row['views'], $row['seconds'], $row['events']]);
    same([1, 1, 2, 1], [Db::value('SELECT COUNT(*) FROM visit_sessions WHERE token = ?', [visitId('race')]), Db::value('SELECT COUNT(*) FROM visit_events WHERE token = ?', [visitId('race-goal')]), Db::value('SELECT COUNT(*) FROM visit_views WHERE session_id = ?', [$row['id']]), Db::value("SELECT COUNT(*) FROM visit_clicks WHERE target = 'Search' AND path = '/one'")]);
    same('6', (string) Db::value("SELECT clicks FROM visit_clicks WHERE target = 'Search' AND path = '/one'"), 'clicks have no id: every message counts');
});

test('an order counts once, with the amount of the database', static function (): void {
    $user = userOf(signIn('customer'));
    $book = makeProduct(['slug' => 'geometry']);
    $order = static function (array $values) use ($user, $book): string {
        $id = makeOrder($user, [[$book, '250.00', 1, '0', null, null, '0']], $values + ['placed_at' => date('Y-m-d H:i:s', time() - 60)]);
        return Db::value('SELECT order_number FROM orders WHERE id = ?', [$id]);
    };
    $total = static fn (string $number): int => (int) round(100 * (float) Db::value('SELECT grand_total FROM orders WHERE order_number = ?', [$number]));
    $good = $order(['payment_method' => 'cod', 'payment_status' => 'unpaid', 'status' => 'placed']);
    $buy = static fn (string $visit, ?string $number, array $values = []): mixed => visit(batch($visit, "result-$visit", ['view' => ['path' => '/checkout/result', 'kind' => 'checkout'], 'events' => [goal('purchase', "goal-$visit", ['order_number' => $number, 'value' => 9_999_999] + $values)]]));
    $buy('buyer', $good);
    same([1, $total($good), 4, 1], [visitRow('buyer')['orders'], visitRow('buyer')['revenue'], visitRow('buyer')['step'], visitRow('buyer')['events']]);
    $buy('copycat', $good);
    same([0, 0, 0], [visitRow('copycat')['orders'], visitRow('copycat')['revenue'], visitRow('copycat')['step']], 'somebody else with the same number');

    foreach ([
        'made up' => 'GIMT-000000', 'none' => null, 'too long' => str_repeat('A', 50), 'words' => "' OR 1=1 --",
        'cancelled' => $order(['payment_method' => 'cod', 'payment_status' => 'unpaid', 'status' => 'cancelled']),
        'not paid' => $order(['payment_method' => 'cashfree', 'payment_status' => 'unpaid', 'status' => 'pending_payment']),
        'a test' => $order(['payment_method' => 'cod', 'payment_status' => 'unpaid', 'status' => 'placed', 'is_test' => 1]),
        'old' => $order(['payment_method' => 'cod', 'payment_status' => 'unpaid', 'status' => 'placed', 'placed_at' => date('Y-m-d H:i:s', time() - 49 * 3600)]),
    ] as $what => $number) {
        $buy("order $what", $number);
        same([0, 0, 0, 0], [visitRow("order $what")['orders'], visitRow("order $what")['revenue'], visitRow("order $what")['step'], visitRow("order $what")['events']], $what);
    }
    same(1, Db::value("SELECT COUNT(*) FROM visit_events WHERE name = 'purchase'"));
});

test('what is too long is cut, what is unknown is left out, and what is wrong counts nothing', static function (): void {
    visit(batch('wild', 'x', [
        'view' => ['path' => '/' . str_repeat('ä', 400) . '?secret=1#x', 'title' => "Line\none\0 " . str_repeat('t', 400), 'kind' => 'spaceship', 'is_missing' => true],
        'seconds' => 1e9, 'scroll' => -5, 'is_returning' => true, 'vitals' => ['lcp' => 1e12, 'inp' => 'fast', 'cls' => -3, 'speed' => 1],
        'arrival' => ['referrer' => 'https://example.org/' . str_repeat('r', 900) . '?q=secret', 'tags' => ['utm_source' => str_repeat('s', 500), 'evil' => 'x', 'utm_campaign' => ['a']], 'screen' => 1e9, 'language' => '<script>', 'timezone' => str_repeat('z', 500)],
        'events' => [...array_map(static fn (int $n): array => goal('search', "many-$n", ['label' => 'maths']), range(1, 60)), goal('hacked', 'g1'), ['id' => 'short', 'name' => 'search'], 'text', goal('search', 'g2')],
        'clicks' => [...array_map(static fn (int $n): array => ['target' => "Button $n", 'kind' => 'click', 'count' => 1e9], range(1, 80)), ['target' => '', 'kind' => 'click', 'count' => 1], ['target' => 'x', 'kind' => 'hover', 'count' => 1]],
    ]));
    $row = visitRow('wild');
    $view = Db::one('SELECT * FROM visit_views WHERE session_id = ?', [$row['id']]);
    same([190, 190, 'other', 1, 1800, 0, 60_000, null, 0], [mb_strlen($view['path']), mb_strlen($view['title']), $view['kind'], $view['is_missing'], $view['seconds'], $view['scroll'], $view['lcp'], $view['inp'], $view['cls']]);
    check(str_starts_with($view['title'], 'Line one t') && !str_contains($view['path'], 'secret'), $view['title']);
    same([80, 255, null, '', 0, '', 40], [mb_strlen($row['source']), mb_strlen($row['referrer']), $row['campaign'], $row['language'], $row['is_returning'], $row['country'], $row['events']]);
    same([60, 200], [Db::value("SELECT COUNT(*) FROM visit_clicks WHERE target LIKE 'Button%'"), Db::value("SELECT clicks FROM visit_clicks WHERE target = 'Button 1'")]);

    visit(batch('mail', 'search', ['view' => ['path' => '/search', 'kind' => 'search'], 'events' => [goal('search', 'mail-goal', ['label' => 'somebody@example.org'])]]));
    same(null, Db::value('SELECT label FROM visit_events WHERE token = ?', [visitId('mail-goal')]), 'an e-mail address typed into the search');
    visit(batch('account', 'order', ['view' => ['path' => '/account/orders/GIMT-123456/', 'title' => 'Order GIMT-123456', 'kind' => 'account']]));
    same(['/account/orders/*', 'Order'], array_values(Db::one('SELECT path, title FROM visit_views WHERE token = ?', [visitId('order')])));

    $before = counted();
    foreach ([
        [], ['visit' => 'x'], ['visit' => visitId('v') . "\n"] + batch('w1', 'w1'), ['visitor' => null] + batch('w2', 'w2'), ['view' => 'text'] + batch('w3', 'w3'), ['view' => ['id' => 5, 'path' => '/']] + batch('w4', 'w4'),
        ...array_map(static fn (mixed $path): array => batch('w5', 'w5', ['view' => ['path' => $path]]), ['', 'product/x', '//evil.example', '/admin', '/admin/orders', '/ADMIN/x', '/studio-preview/x', '/api/v1/site', ['x'], null, "\xB1\x31"]),
    ] as $bad) {
        $body = json_encode($bad, JSON_INVALID_UTF8_IGNORE);
        visit(json_decode($body, true));
    }
    same($before, counted());
});

test('any other answer than 204 is only given to a request that is not from the shop', static function (): void {
    $before = counted();
    $send = static fn (string $body, array $headers): int => Gimt\Core\App::handle(new Gimt\Core\Request('POST', '/api/v1/visits', [], null, $headers + ['user-agent' => PHONE], [], [], $body, '203.0.113.5'))->status;
    $good = json_encode(batch('plain', 'plain'));
    foreach (['{', '"text"', 'null', '[[[[[[[[[[[[[[[[[[[[[[[[[[[[[[[[[[[[[[1]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]', "\xFF\xFE", '', str_pad($good, 33_000)] as $body) {
        same(204, $send($body, ['x-gimt-client' => 'web']), substr($body, 0, 30));
    }
    same(403, $send($good, []));
    same($before, counted());
    foreach (VISIT_TABLES as $table) {
        Db::exec("RENAME TABLE $table TO away_$table");
    }
    same(204, $send($good, ['x-gimt-client' => 'web']), 'a database without the new tables');
    foreach (VISIT_TABLES as $table) {
        Db::exec("RENAME TABLE away_$table TO $table");
    }
    same('', implode('', array_map(file_get_contents(...), glob(Config::storage('logs/app-*.log')))), 'and nothing is written into the log');
});

test('programs, chosen addresses and a switched off counting leave nothing behind', static function (): void {
    $before = counted();
    visit(batch('robot', 'robot'), 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)');
    visit(batch('robot', 'robot'), '');
    Settings::update(['counting' => ['skip_addresses' => ['198.51.100.0/24', '2001:db8::/32']]]);
    visit(batch('office', 'office'), PHONE, '198.51.100.77');
    visit(batch('office', 'office'), PHONE, '2001:db8:1::5');
    Settings::update(['counting' => ['is_on' => false]]);
    visit(batch('off', 'off'));
    same($before, counted());
    Settings::update(['counting' => ['is_on' => true]]);
    visit(batch('on', 'on'));
    same($before[0] + 1, counted()[0]);
});

test('a returning visitor is only known when the owner wants it', static function (): void {
    visit(batch('back', 'back', ['is_returning' => true]));
    same(0, visitRow('back')['is_returning']);
    Settings::update(['counting' => ['recognise_returning' => true]]);
    visit(batch('back again', 'back again', ['is_returning' => true]));
    same(1, visitRow('back again')['is_returning']);
    Settings::update(['counting' => ['recognise_returning' => false]]);
});

test('one network cannot fill the database, and its address is written down nowhere', static function (): void {
    $before = counted()[0];
    Db::exec('DELETE FROM rate_limits');
    visit(batch('limit 0', 'limit 0'), PHONE, '192.0.2.44');
    Db::exec('UPDATE rate_limits SET hits = 600');
    visit(batch('limit 1', 'limit 1'), PHONE, '192.0.2.44');
    visit(batch('limit 2', 'limit 2'), PHONE, '192.0.2.99');
    same($before + 2, counted()[0], 'the network that sent too much, and another one');

    $all = implode('', array_map(static fn (string $table): string => json_encode(Db::all("SELECT * FROM $table")), [...VISIT_TABLES, 'rate_limits']));
    foreach (glob(Config::storage('logs/*.log')) as $log) {
        $all .= file_get_contents($log);
    }
    foreach (['192.0.2', '203.0.113', 'Mozilla', 'AppleWebKit', hash('sha256', '192.0.2.44')] as $trace) {
        check(!str_contains($all, $trace), "$trace was written down");
    }
    check(is_string(FileCache::get('analytics:salt')), 'the hash in the limiter is mixed with a number of the day');
});
