<?php
declare(strict_types=1);

require_once __DIR__ . '/security_sign_in_fixtures.php';

use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Core\FileCache;
use Gimt\Security\AddressRules;

$owner = member('super_admin', ['name' => 'Olivia Owner', 'email' => 'owner@safe.test']);
$root = signedIn($owner, '203.0.113.5');
$add = static fn (string $type, string $range, ?int $hours = null, ?string $note = null): array => $root->send('POST', '/admin/security/addresses', ['type' => $type, 'range' => $range, 'hours' => $hours, 'note' => $note]);
$remove = static function (string $range) use ($root): array {
    $rules = $root->send('GET', '/admin/security/addresses')['data']['rules'];
    return $root->send('DELETE', '/admin/security/addresses/' . array_column($rules, 'id', 'range')[$range]);
};
$knock = static fn (string $ip): int => (new Browser($ip))->send('GET', '/admin/me')['status']; // 401 = let in

test('addresses and ranges are read as people write them', static function (): void {
    foreach ([
        '203.0.113.7' => '203.0.113.7', ' 203.0.113.99/24 ' => '203.0.113.0/24', '10.1.2.3/8' => '10.0.0.0/8', '203.0.113.7/32' => '203.0.113.7',
        '2001:DB8::1' => '2001:db8::1', '2001:db8:1:2:3::/64' => '2001:db8:1:2::/64', '2001:db8:ffff::/33' => '2001:db8:8000::/33', '::ffff:203.0.113.7' => '203.0.113.7',
        '10.0.0.0/7' => null, '0.0.0.0/0' => null, '::/0' => null, '::/16' => null, '::fffe:0:0/95' => null, '203.0.113.7/33' => null, '203.0.113' => null, '203.0.113.7/' => null, '203.0.113.7/-1' => null, 'gimt.store' => null, '' => null,
    ] as $text => $range) {
        same($range, AddressRules::parse($text)['address'] ?? null, $text);
    }
    $range = AddressRules::parse('203.0.113.99/30');
    same(['203.0.113.96', '203.0.113.99'], [inet_ntop(substr($range['first'], 12)), inet_ntop(substr($range['last'], 12))]);
});

test('a blocked address opens no page of the panel and sends nothing to the shop, but reads it', static function () use ($add, $remove, $knock): void {
    $saved = $add('block', '198.51.100.0/24', null, 'Spam');
    same([200, '203.0.113.5', false], [$saved['status'], $saved['data']['own'], $saved['data']['allow_only']]);
    same(['block', '198.51.100.0/24', 'Spam', null, false, 'Olivia Owner'], array_values(array_diff_key($saved['data']['rules'][0], ['id' => 1, 'created_at' => 1])));
    same([403, 403, 401], [$knock('198.51.100.1'), $knock('198.51.100.255'), $knock('198.51.101.1')]);
    $blocked = new Browser('198.51.100.77');
    same(403, login($blocked, ['email' => 'owner@safe.test'])['status']);
    same(['blocked: Address blocked'], lastSignIns());
    same('owner@safe.test', Db::value('SELECT u.email FROM sign_ins s JOIN users u ON u.id = s.user_id ORDER BY s.id DESC LIMIT 1'));
    same([200, 403], [$blocked->send('GET', '/site')['status'], $blocked->send('POST', '/newsletter', ['email' => 'a@safe.test'])['status']]);
    check($blocked->send('POST', '/webhooks/cashfree', ['x' => 1])['status'] !== 403, 'messages of the payment service get through');

    $add('allow', '198.51.100.77');
    same([401, 403], [$knock('198.51.100.77'), $knock('198.51.100.78')], 'an allowed address inside a blocked range');
    $remove('198.51.100.77');
    same(403, $knock('198.51.100.77'));
    $remove('198.51.100.0/24');
    same(401, $knock('198.51.100.77'));
});

test('a rule ends by itself', static function () use ($add, $remove, $knock): void {
    $saved = $add('block', '198.51.100.5', 24);
    check(abs(strtotime($saved['data']['rules'][0]['expires_at']) - time() - 86400) < 5, 'for a day');
    same(403, $knock('198.51.100.5'));
    Db::exec('UPDATE address_rules SET expires_at = NOW() - INTERVAL 1 SECOND');
    FileCache::flush('security');
    same([401, []], [$knock('198.51.100.5'), AddressRules::describe('203.0.113.5')['rules']]);
    same(200, $add('block', '198.51.100.5')['status'], 'an ended rule makes room for a new one');
    $twice = $add('block', '198.51.100.5');
    same([422, ['range']], [$twice['status'], array_keys($twice['error']['fields'])]);
    $remove('198.51.100.5');
});

test('nobody shuts themself or the server out', static function () use ($root, $add, $remove, $knock): void {
    foreach (['203.0.113.5', '203.0.113.0/24', '127.0.0.1', '127.0.0.0/8', '::1', '0.0.0.0/0', 'nonsense'] as $range) {
        same(['range'], array_keys($add('block', $range)['error']['fields'] ?? []), $range);
    }
    same([422, 422], [$add('block', '198.51.100.1', 5)['status'], $add('other', '198.51.100.1')['status']]);
    $only = static fn (bool $on): array => $root->send('PUT', '/admin/security/addresses/allow-only', ['on' => $on]);
    same(409, $only(true)['status'], 'the own address is not allowed yet');
    $add('allow', '203.0.113.0/24', 1);
    same(409, $only(true)['status'], 'in an hour it would be shut out');
    $add('allow', '203.0.113.5');
    same(true, $only(true)['data']['allow_only']);
    same([401, 401, 403], [$knock('203.0.113.5'), $knock('203.0.113.6'), $knock('198.51.100.1')]);
    login(new Browser('198.51.100.1'), ['email' => 'owner@safe.test']);
    same(['blocked: Not on the allow list'], lastSignIns());
    check((new Browser('198.51.100.1'))->send('POST', '/newsletter', ['email' => 'b@safe.test'])['status'] !== 403, 'the shop is open for everybody');
    same(409, $remove('203.0.113.5')['status'], 'the rule that lets oneself in');
    $remove('203.0.113.0/24');
    same(false, $only(false)['data']['allow_only']);
    same(200, $remove('203.0.113.5')['status']);
    same(401, $knock('198.51.100.1'));

    $add('allow', '203.0.113.5');
    $add('block', '203.0.113.0/24');
    same(409, $remove('203.0.113.5')['status'], 'without it the blocked range counts');
    $remove('203.0.113.0/24');
    $remove('203.0.113.5');
});

test('twenty failed sign-ins block an address for an hour, but never one that staff use', static function () use ($knock): void {
    policy(['attempts' => 20]);
    $fail = static function (string $ip, int $times): void {
        for ($i = 1; $i <= $times; $i++) {
            login(new Browser($ip), ['email' => "guess-$i@safe.test"], 'wrong');
        }
    };
    $fail('198.18.7.7', 19);
    same(401, $knock('198.18.7.7'));
    $fail('198.18.7.7', 1);
    same(403, $knock('198.18.7.7'));
    check((new Browser('198.18.7.7'))->send('POST', '/newsletter', ['email' => 'neighbour@safe.test'])['status'] !== 403, 'customers who share the address can still use the shop');
    $rule = Db::one("SELECT * FROM address_rules WHERE address = '198.18.7.7'");
    same([1, 'block'], [$rule['is_automatic'], $rule['type']]);
    check(abs(strtotime($rule['expires_at']) - time() - 3600) < 5, 'for an hour');
    check(in_array('address_blocked medium 1', incidents(), true), implode(', ', incidents()));

    $fail('2001:db8:7:7::1', 10);
    $fail('2001:db8:7:7::2', 10);
    same([403, 401], [$knock('2001:db8:7:7:9::9'), $knock('2001:db8:7:8::1')], 'an IPv6 customer has a whole /64');
    $fail('::ffff:198.18.7.9', 20);
    same([403, 403, 401], [$knock('198.18.7.9'), $knock('::ffff:198.18.7.9'), $knock('198.18.7.10')], 'the same address in the notation of IPv6');

    Db::exec('DELETE FROM rate_limits');
    $fail('203.0.113.5', 20);
    same(401, $knock('203.0.113.5'), 'the network of the owner');
    check(in_array('guessing medium 1', incidents(), true), 'it is an incident all the same');

    foreach (['127.0.0.1', '::ffff:127.0.0.1'] as $server) {
        $fail($server, 20);
        same(401, $knock($server), 'the server itself');
    }

    policy(['block_address' => false]);
    $fail('198.18.7.8', 21);
    same(401, $knock('198.18.7.8'));
    policy(['attempts' => 5, 'block_address' => true]);
});

test('a proxy that is known passes the address of the visitor on, and is never blocked', static function () use ($add): void {
    putenv('TRUSTED_PROXIES=192.0.2.50');
    Config::load(Config::root());
    same(['range'], array_keys($add('block', '192.0.2.0/24')['error']['fields']));
    $add('block', '198.51.100.60');
    $through = static fn (string $ip, string $visitor): int => (new Browser($ip))->send('GET', '/admin/me', null, ['x-forwarded-for' => $visitor])['status'];
    same([403, 401, 401], [$through('192.0.2.50', '198.51.100.60'), $through('192.0.2.50', '198.51.100.61'), $through('198.51.100.61', '198.51.100.60')], 'only the proxy is believed');
    putenv('TRUSTED_PROXIES=');
    Config::load(Config::root());
});

test('a frontend known by the secret passes the address on, and is not blocked when it cannot', static function () use ($knock): void {
    Db::exec('DELETE FROM address_rules');
    Db::exec('DELETE FROM rate_limits');
    FileCache::flush('security');
    Config::override(['app.proxy_secret' => str_repeat('s3', 20)]);
    policy(['attempts' => 20]);
    $fail = static function (array $headers): void {
        for ($i = 1; $i <= 20; $i++) {
            (new Browser('192.0.2.90'))->send('POST', '/admin/login', ['email' => "guess-$i@safe.test", 'password' => 'wrong'], $headers + ['x-gimt-proxy' => Config::str('app.proxy_secret')]);
        }
    };
    $fail(['x-forwarded-for' => '198.18.9.9']);
    same([403, 401], [$knock('198.18.9.9'), $knock('192.0.2.90')], 'the visitor, not the server between');
    $fail([]);
    same(401, $knock('192.0.2.90'), 'everybody comes through it');
    policy(['attempts' => 5]);
    Config::override(['app.proxy_secret' => '']);
});

test('two people at once cannot shut themselves out together', static function () use ($root, $add): void {
    Db::exec('DELETE FROM address_rules');
    FileCache::flush('security');
    $rules = $add('allow', '203.0.113.5')['data']['rules'];
    foreach (range(1, 2) as $round) {
        $results = atOnce([
            ['cookies' => $root->cookies, 'request' => ['PUT', '/admin/security/addresses/allow-only', ['on' => true]]],
            ['cookies' => $root->cookies, 'request' => ['DELETE', "/admin/security/addresses/{$rules[0]['id']}"]],
        ]);
        same([1, 1], [count(array_keys(array_column($results, 'status'), 200, true)), count(array_keys(array_column($results, 'status'), 409, true))]);
        FileCache::flush('security');
        same(200, $root->send('PUT', '/admin/security/addresses/allow-only', ['on' => false])['status']);
        $rules = $root->send('GET', '/admin/security/addresses')['data']['rules'] ?: $add('allow', '203.0.113.5')['data']['rules'];
    }
});

test('the console opens everything again', static function () use ($root, $add, $knock): void {
    $run = static function (string ...$arguments): array {
        $process = proc_open([PHP_BINARY, dirname(__DIR__) . '/bin/console.php', ...$arguments], [1 => ['pipe', 'w'], 2 => ['redirect', 1]], $pipes);
        $output = stream_get_contents($pipes[1]);
        return [proc_close($process), $output];
    };
    $member = member();
    giveApp($member['id']);
    $root->send('PUT', '/admin/security/addresses/allow-only', ['on' => true]);
    $root->send('POST', '/admin/security/emergency/lockdown', ['on' => true, 'password' => PASSWORD]);
    for ($i = 0; $i < 6; $i++) {
        login(new Browser('203.0.113.5'), $member, 'wrong');
    }
    same([403, 429], [$knock('198.51.100.1'), login(new Browser('203.0.113.5'), $member)['status']]);
    same(0, $run('security:open')[0]);
    FileCache::flush('security');
    same([401, 'code', 0, 0], [$knock('198.51.100.1'), login(new Browser('198.51.100.1'), $member)['data']['step'] ?? null, Db::value('SELECT COUNT(*) FROM address_rules'), Db::value('SELECT COUNT(*) FROM sign_in_locks')]);

    same([1, 1], [$run('security:reset-two-factor')[0], $run('security:reset-two-factor', 'nobody@safe.test')[0]]);
    [$exit, $output] = $run('security:reset-two-factor', strtoupper($member['email']));
    same(0, $exit, $output);
    signedIn($member);
    same(['security.open', 'staff.two_factor_reset'], Db::column('SELECT action FROM audit_logs WHERE user_id IS NULL ORDER BY id'));

    putenv('ADMIN_PASSWORD=short pass');
    same(1, $run('create-admin', '--name=Olivia Owner', '--email=owner@safe.test')[0], 'the rules for passwords count here too');
    putenv('ADMIN_PASSWORD=a long enough password');
    same([0, 0], [$run('create-admin', '--name=Olivia Owner', '--email=owner@safe.test')[0], $run('create-admin', '--name=New One', '--email=new@safe.test')[0]]);
    putenv('ADMIN_PASSWORD');
    same([200, 200], [login(new Browser(), ['email' => 'new@safe.test'], 'a long enough password')['status'], login(new Browser(), ['email' => 'owner@safe.test'], 'a long enough password')['status']]);

    Db::exec("INSERT INTO sign_ins (email, result, created_at) VALUES ('old@safe.test', 'failed', NOW() - INTERVAL 181 DAY)");
    same(0, $run('cleanup')[0]);
    same([0, true], [Db::value("SELECT COUNT(*) FROM sign_ins WHERE email = 'old@safe.test'"), Db::value('SELECT COUNT(*) FROM sign_ins') > 0]);
});
