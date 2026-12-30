<?php
declare(strict_types=1);

require_once __DIR__ . '/security_sign_in_fixtures.php';

use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Security\Security;
use Gimt\Support\Auth;

$owner = member('super_admin', ['name' => 'Olivia Owner', 'email' => 'owner@safe.test']);

test('a password is enough at first, and the answer says how long the session lasts', static function () use ($owner): void {
    $browser = new Browser();
    $answer = login($browser, $owner);
    same([200, 'super_admin'], [$answer['status'], $answer['data']['user']['role']]);
    same(['two_factor' => false, 'must' => null, 'idle_seconds' => 7200, 'seconds_left' => 7200], $answer['data']['security']);
    same(['user', 'counts', 'shop_closed', 'security'], array_keys($browser->send('GET', '/admin/me')['data']));
    same(['ok'], lastSignIns());
    check(Db::value('SELECT last_login_at FROM users WHERE id = ?', [$owner['id']]) !== null, 'the time of the sign-in is known');
    $old = $browser->cookies['gimt_admin'];
    login($browser, $owner);
    check($old !== $browser->cookies['gimt_admin'], 'every sign-in makes a new session');
    same(0, Db::value('SELECT COUNT(*) FROM sessions WHERE token_hash = ?', [hash('sha256', $old)]), 'and ends the old one of this browser');
});

test('nobody learns who has an account', static function () use ($owner): void {
    $buyer = member('customer');
    $answers = [];
    foreach ([[$owner, 'wrong password 1'], [['email' => 'nobody@safe.test'], PASSWORD], [$buyer, PASSWORD]] as [$who, $password]) {
        $answers[] = login(new Browser('198.51.100.1'), $who, $password);
    }
    same([401, 401, 401], array_column($answers, 'status'));
    same(1, count(array_unique(array_map(static fn (array $answer): string => json_encode($answer['error']), $answers))));
    same(['failed: Not a staff account', 'failed: No account with this address', 'failed: Wrong password'], lastSignIns(3));
});

test('an account is locked for the network of the wrong passwords, and only there', static function (): void {
    policy(['attempts' => 3, 'lock_minutes' => 10]);
    $member = member();
    $stranger = new Browser('198.51.100.2');
    for ($i = 1; $i <= 3; $i++) {
        same(401, login($stranger, $member, "wrong $i")['status']);
    }
    same(['account_locked medium 1'], incidents());
    $locked = login($stranger, $member);
    same([429, 'rate_limited'], [$locked['status'], $locked['error']['code']], 'also with the right password');
    check(in_array((int) $locked['response']->getHeader('Retry-After'), range(590, 600), true), 'ten minutes');
    same(['blocked: Account locked'], lastSignIns());
    signedIn($member, '198.51.100.3');

    Db::exec('UPDATE sign_in_locks SET until = NOW() - INTERVAL 1 SECOND');
    same(401, login($stranger, $member, 'wrong 4')['status'], 'afterwards there are new tries');
    same(200, login($stranger, $member)['status']);
    foreach ([1, 2] as $i) {
        login($stranger, $member, "wrong $i");
    }
    same(200, login($stranger, $member)['status'], 'a right password starts the count again');

    $nobody = ['email' => 'nobody-2@safe.test'];
    same([401, 401, 401, 429], array_map(static fn (int $i): int => login(new Browser('198.51.100.4'), $nobody, "wrong $i")['status'], range(1, 4)), 'an address without account behaves the same');
    same(['account_locked medium 1'], incidents(), 'but is not worth an incident');
    policy(['attempts' => 5, 'lock_minutes' => 15]);
});

test('guessing from many networks is an incident and never keeps the owner out', static function (): void {
    $member = member();
    $home = signedIn($member, '192.0.2.10');
    for ($i = 1; $i <= 50; $i++) {
        login(new Browser('198.18.' . intdiv($i, 10) . '.' . $i % 10), $member, "wrong $i");
    }
    check(in_array('guessing high 1', incidents(), true), implode(', ', incidents()));
    same(429, login(new Browser('198.51.100.9'), $member)['status'], 'other networks wait');
    $wait = Db::value("SELECT TIMESTAMPDIFF(SECOND, NOW(), until) FROM sign_in_locks WHERE email = ? AND network = ''", [$member['email']]);
    check($wait > 200 && $wait <= 300, "a short pause: $wait");
    signedIn($member, '192.0.2.10');
    $travelling = new Browser('198.51.100.10');
    $travelling->cookies = ['gimt_admin_browser' => $home->cookies['gimt_admin_browser']];
    same(200, login($travelling, $member)['status'], 'a known computer gets in from everywhere');
});

test('a right password does not give wrong ones back', static function (): void {
    $member = member();
    $insider = member();
    $blocked = member('manager', ['status' => 'blocked']);
    $browser = new Browser('198.51.100.12');
    $hits = static fn (): int => (int) Db::value("SELECT hits FROM rate_limits WHERE bucket = ?", [hash('sha256', 'login-ip-admin|198.51.100.12')]);
    login($browser, $member, 'wrong 1');
    login($browser, $member, 'wrong 2');
    same(2, $hits());
    login($browser, $insider);
    login($browser, $blocked);
    giveApp($insider['id']);
    login($browser, $insider);
    same(2, $hits());
});

test('wrong passwords in the shop count as guessing too, but lock nothing there', static function (): void {
    $member = member();
    for ($i = 1; $i <= 50; $i++) {
        (new Browser("198.18.200.$i"))->send('POST', '/auth/login', ['email' => $member['email'], 'password' => "wrong $i"]);
    }
    same(1, Db::value("SELECT COUNT(*) FROM security_incidents WHERE kind = 'guessing' AND topic = ?", [$member['email']]));
    same(429, login(new Browser('198.51.100.11'), $member)['status']);
    same(200, (new Browser('198.51.100.11'))->send('POST', '/auth/login', ['email' => $member['email'], 'password' => PASSWORD])['status']);
});

test('neither the shop nor a cookie tells whose address has an account', static function (): void {
    $people = ['staff' => member(), 'customer' => member('customer'), 'nobody' => ['email' => 'nobody-3@safe.test']];
    foreach (['/auth/login', '/admin/login'] as $n => $where) {
        $answers = [];
        foreach ($people as $who) {
            Db::exec('DELETE FROM sign_in_locks');
            Db::exec('DELETE FROM rate_limits');
            foreach ([1, 2] as $i) {
                (new Browser("198.18.21$n.$i"))->send('POST', $where, ['email' => $who['email'], 'password' => "wrong $i"]);
                Db::exec('UPDATE rate_limits SET hits = 49 WHERE hits = 1'); // as if there had been so many: the second is the fiftieth
            }
            $browser = new Browser('198.51.100.13');
            $answers[] = [login($browser, $who, 'wrong')['status'], array_keys($browser->cookies)];
        }
        same([429, 429, 429], array_column($answers, 0), $where);
        same(1, count(array_unique(array_map(json_encode(...), $answers))), "$where: the cookies differ");
    }
    Db::exec('DELETE FROM rate_limits');
});

test('without activity the session ends, and requests of the panel itself are no activity', static function () use ($owner): void {
    policy(['idle_minutes' => 30]);
    $browser = signedIn($owner);
    $wait = static fn (int $seconds): int => Db::exec("UPDATE sessions SET last_seen_at = NOW() - INTERVAL $seconds SECOND, expires_at = NOW() + INTERVAL 11 HOUR WHERE token_hash = ?", [hash('sha256', $browser->cookies['gimt_admin'])]);
    $left = static fn (array $headers = []): int => $browser->send('GET', '/admin/me', null, $headers)['data']['security']['seconds_left'];
    $wait(1000);
    check(abs($left(['x-gimt-quiet' => '1']) - 800) < 3, 'a quiet request does not renew');
    check(abs($left(['x-gimt-quiet' => '1']) - 800) < 3, 'not even the second one');
    same(1800, $left());
    $wait(1000);
    same(1800, $browser->send('POST', '/admin/session/keep')['data']['seconds_left']);
    $wait(1801);
    same(401, $browser->send('GET', '/admin/me')['status']);
    check(!isset($browser->cookies['gimt_admin']), 'the cookie goes with it');
    policy(['idle_minutes' => 120]);
});

test('only so many devices at once: the oldest is signed out', static function (): void {
    policy(['max_devices' => 2]);
    $member = member();
    $devices = [signedIn($member), signedIn($member), signedIn($member)];
    same([401, 200, 200], array_map(static fn (Browser $browser): int => $browser->send('GET', '/admin/me')['status'], $devices));
    policy(['max_devices' => 0]);
    signedIn($member);
    same(3, Db::value("SELECT COUNT(*) FROM sessions WHERE user_id = ? AND scope = 'admin'", [$member['id']]));
    policy(['max_devices' => 5]);
});

test('whoever has to choose a new password can do that and nothing else', static function (): void {
    $member = member();
    $browser = signedIn($member);
    Db::insert('staff_security', ['user_id' => $member['id'], 'must_change_password' => 1]);
    same('password', $browser->send('GET', '/admin/me')['data']['security']['must']);
    $refused = $browser->send('GET', '/admin/orders');
    same([403, 'setup_required'], [$refused['status'], $refused['error']['code']]);
    same([200, 200], [$browser->send('GET', '/admin/profile')['status'], $browser->send('POST', '/admin/session/keep')['status']]);
    $change = static fn (string $new): array => $browser->send('POST', '/admin/password', ['current_password' => PASSWORD, 'password' => $new]);
    same('Must be at least 12 characters.', $change('short one 1')['error']['fields']['password']);
    same(['password'], array_keys($change(PASSWORD)['error']['fields']), 'the present one is no new one');
    same(200, $change('another good password')['status']);
    same(null, $browser->send('GET', '/admin/me')['data']['security']['must']);
    same(200, $browser->send('GET', '/admin/orders')['status']);

    policy(['password_days' => 90]);
    Db::exec('UPDATE staff_security SET password_changed_at = NOW() - INTERVAL 91 DAY WHERE user_id = ?', [$member['id']]);
    same('password', $browser->send('GET', '/admin/me')['data']['security']['must'], 'a password can become too old');
    policy(['password_days' => 0]);
});

test('old passwords stay old, whichever way staff change them', static function (): void {
    policy(['password_history' => 3]);
    $member = member();
    $reset = static fn (string $password): array => (new Browser())->send('POST', '/auth/reset-password', ['token' => Auth::issueToken($member['id'], 'password_reset', 600), 'password' => $password]);
    same([422, 422], [$reset('short one 1')['status'], $reset(PASSWORD)['status']]);
    same([200, 200], [$reset('second password 2')['status'], $reset('third password 3')['status']]);
    same(422, $reset(PASSWORD)['status'], 'one of the last three');
    same(200, $reset('fourth password 4')['status']);
    same(200, $reset(PASSWORD)['status'], 'three newer ones since');
    policy(['password_history' => 0]);
    same([422, 200], [$reset(PASSWORD)['status'], $reset('fourth password 4')['status']]);
    policy(['password_history' => 5]);

    $token = Auth::issueToken($member['id'], 'password_reset', 600);
    $try = static fn (string $password): int => (new Browser())->send('POST', '/auth/reset-password', ['token' => $token, 'password' => $password])['status'];
    same([422, 200], [$try('short one 1'), $try('fifth password 55')], 'a refused password does not use up the link');

    $buyer = member('customer');
    same(200, (new Browser())->send('POST', '/auth/reset-password', ['token' => Auth::issueToken($buyer['id'], 'password_reset', 600), 'password' => 'short 88'])['status'], 'customers keep their rule');
});

test('a new password opens a locked account and ends sign-ins on the way', static function (): void {
    $member = member();
    $browser = new Browser('198.51.100.20');
    for ($i = 1; $i <= 5; $i++) {
        login($browser, $member, "wrong $i");
    }
    same(429, login($browser, $member)['status']);
    Auth::setPassword($member['id'], 'a brand new password');
    same(200, login($browser, $member, 'a brand new password')['status']);
});

test('blocked people and a lockdown: told only to whoever knows the password', static function () use ($owner): void {
    $blocked = member('manager', ['status' => 'blocked']);
    same([401, 403], [login(new Browser('198.51.100.21'), $blocked, 'wrong')['status'], login(new Browser('198.51.100.21'), $blocked)['status']]);
    same(['blocked: Account blocked'], lastSignIns());

    $root = signedIn($owner);
    $member = member();
    $working = signedIn($member);
    $lock = static fn (array $body): array => $root->send('POST', '/admin/security/emergency/lockdown', $body);
    same(['password'], array_keys($lock(['on' => true, 'password' => 'wrong'])['error']['fields']));
    $state = $lock(['on' => true, 'password' => PASSWORD]);
    same([200, true, 'Olivia Owner', false], [$state['status'], $state['data']['lockdown']['on'], $state['data']['lockdown']['by'], $state['data']['shop_closed']]);
    same(401, $working->send('GET', '/admin/me')['status']);
    same([401, 403], [login($working, $member, 'wrong')['status'], login($working, $member)['status']]);
    same(['blocked: Lockdown'], lastSignIns());
    $working->cookies['gimt_admin'] = startSession($member['id'], Auth::ADMIN);
    same(401, $working->send('GET', '/admin/me')['status'], 'a session that slipped in does not work either');
    check(in_array('lockdown high 1', incidents(), true), 'incident');
    signedIn($owner);
    same(false, $lock(['on' => false])['data']['lockdown']['on']);
    check(!in_array('lockdown high 1', incidents(), true), 'the incident is over');
    signedIn($member);
});

test('an unknown computer is reported to the person, the first one ever is not', static function (): void {
    $member = member();
    $mails = static fn (): int => Db::value('SELECT COUNT(*) FROM email_outbox WHERE to_email = ?', [$member['email']]);
    $browser = signedIn($member);
    same(0, $mails());
    signedIn($member);
    same(1, $mails());
    $html = Db::value('SELECT html FROM email_outbox WHERE to_email = ?', [$member['email']]);
    check(str_contains($html, 'Chrome on Windows') && str_contains($html, '203.0.113.5'), 'computer and address are in the mail');
    login($browser, $member);
    same(1, $mails(), 'a known computer');
    $browser->send('PATCH', '/admin/profile', ['notify' => ['new_device' => false]]);
    signedIn($member);
    same(1, $mails(), 'switched off');
});

test('many tries at once are not more tries', static function (): void {
    policy(['attempts' => 3]);
    $member = member();
    $results = atOnce(array_map(static fn (int $i): array => ['cookies' => [], 'request' => ['POST', '/admin/login', ['email' => $member['email'], 'password' => "wrong $i"]]], range(1, 6)));
    $answers = array_count_values(array_column($results, 'status'));
    // Three count; the lock of the third may already hold for one that was counted before it, so there can be fewer, never more.
    check(($answers[401] ?? 0) >= 1 && $answers[401] <= 3 && $answers[401] + ($answers[429] ?? 0) === 6, json_encode($answers));
    policy(['attempts' => 5]);
});

test('without the tables everything works as before', static function () use ($owner): void {
    $member = member('orders');
    Db::exec('RENAME TABLE sign_in_locks TO sign_in_locks_away');
    try {
        Security::flush();
        same(false, Security::ready());
        $browser = new Browser('198.51.100.30');
        $me = login($browser, $member);
        same([200, false], [$me['status'], isset($me['data']['security'])]);
        same([200, 409, 409], [$browser->send('GET', '/admin/orders')['status'], $browser->send('GET', '/admin/profile')['status'], $browser->send('POST', '/admin/login/code', ['ticket' => 'x', 'code' => '1'])['status']]);
        for ($i = 0; $i < 8; $i++) {
            login(new Browser('198.51.100.31'), $member, "wrong $i");
        }
        same([429, 200], [login(new Browser('198.51.100.31'), $member)['status'], login(new Browser('198.51.100.32'), $member)['status']]);
        same(200, $browser->send('POST', '/admin/password', ['current_password' => PASSWORD, 'password' => 'only 8 8'])['status']);
        $root = new Browser();
        login($root, $owner);
        same(200, $root->send('PUT', "/admin/staff/{$member['id']}", ['status' => 'blocked'])['status']);
        same(401, $browser->send('GET', '/admin/me')['status']);
    } finally {
        Db::exec('RENAME TABLE sign_in_locks_away TO sign_in_locks');
        Security::flush();
    }
    same(true, Security::ready());
    try {
        Auth::login(new Request('POST', '/'), Auth::ADMIN, $owner['email'], PASSWORD);
        check(false, 'the old way in must be closed');
    } catch (LogicException) {
    }
});
