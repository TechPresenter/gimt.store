<?php
declare(strict_types=1);

use Gimt\Core\Db;
use Gimt\Core\Response;
use Gimt\Core\Request;
use Gimt\Security\SignIn;
use Gimt\Support\Auth;
use Gimt\Support\Hooks;
use Gimt\Support\Permissions;

$person = ['name' => 'Asha Verma', 'email' => 'asha@example.in', 'phone' => '9876543210', 'password' => 'correct horse 9'];
$browser = new Browser();
$linkToken = static function (string $path): string {
    preg_match('#' . preg_quote($path) . '\?token=([\w-]+)#', Db::value('SELECT html FROM email_outbox ORDER BY id DESC LIMIT 1'), $m);
    return $m[1];
};

test('register logs in and stores only hashes', static function () use ($browser, $person): void {
    $events = [];
    Hooks::on('user.login', static function (array $user) use (&$events): void {
        $events[] = $user['email'];
    });
    $r = $browser->send('POST', '/auth/register', $person);
    same([201, 'asha@example.in', false], [$r['status'], $r['data']['user']['email'], $r['data']['user']['email_verified']]);
    same(['asha@example.in'], $events);
    Hooks::clear();
    $token = $browser->cookies['gimt_session'];
    same(hash('sha256', $token), Db::value('SELECT token_hash FROM sessions'));
    check(password_get_info(Db::value('SELECT password_hash FROM users'))['algoName'] !== 'unknown', 'password is not hashed');
    same('Asha Verma', $browser->send('GET', '/auth/me')['data']['user']['name']);
    same(['email'], array_keys($browser->send('POST', '/auth/register', ['email' => 'ASHA@example.in'] + $person)['error']['fields']));
});

test('bad credentials all look the same', static function (): void {
    $b = new Browser('203.0.113.20');
    $wrong = $b->send('POST', '/auth/login', ['email' => 'asha@example.in', 'password' => 'nope nope']);
    $unknown = $b->send('POST', '/auth/login', ['email' => 'nobody@example.in', 'password' => 'nope nope']);
    same([401, $wrong['error']], [$unknown['status'], $unknown['error']]);
    same([], $b->cookies);
});

test('login rotates the session, logout ends it', static function () use ($person): void {
    $b = new Browser('203.0.113.21');
    $login = ['email' => $person['email'], 'password' => $person['password'], 'remember' => true];
    same(200, $b->send('POST', '/auth/login', $login)['status']);
    $first = $b->cookies['gimt_session'];
    $b->send('POST', '/auth/login', $login);
    check($first !== $b->cookies['gimt_session'], 'the token was reused');
    same(null, Db::value('SELECT id FROM sessions WHERE token_hash = ?', [hash('sha256', $first)]));
    same(30 * 86400, Db::value('SELECT TIMESTAMPDIFF(SECOND, last_seen_at, expires_at) FROM sessions ORDER BY id DESC LIMIT 1'));
    $token = $b->cookies['gimt_session'];
    same(['ok' => true], $b->send('POST', '/auth/logout')['data']);
    $b->cookies['gimt_session'] = $token;
    same(null, $b->send('GET', '/auth/me')['data']['user']);
});

test('sessions slide and expire', static function () use ($browser): void {
    Db::exec('UPDATE sessions SET last_seen_at = last_seen_at - INTERVAL 1 HOUR, expires_at = expires_at - INTERVAL 1 HOUR');
    check($browser->send('GET', '/auth/me')['data']['user'] !== null, 'the session ended early');
    same([30 * 86400, 1], array_values(Db::one('SELECT TIMESTAMPDIFF(SECOND, last_seen_at, expires_at) AS a, last_seen_at > NOW() - INTERVAL 5 SECOND AS b FROM sessions ORDER BY id LIMIT 1')));
    Db::exec('UPDATE sessions SET expires_at = NOW() - INTERVAL 1 SECOND');
    same(null, $browser->send('GET', '/auth/me')['data']['user']);
    same([], $browser->cookies);
});

test('an account locks after 8 attempts, but only for the guessing address', static function () use ($person): void {
    $login = static fn (string $ip, string $password): array => (new Browser($ip))->send('POST', '/auth/login', ['email' => $person['email'], 'password' => $password]);
    for ($i = 1; $i <= 8; $i++) {
        same(401, $login('203.0.113.1', 'wrong wrong')['status']);
    }
    $r = $login('203.0.113.1', $person['password']);
    same([429, 'rate_limited'], [$r['status'], $r['error']['code']]);
    check((int) $r['response']->getHeader('Retry-After') > 0, 'Retry-After is missing');
    same(200, $login('203.0.113.99', $person['password'])['status']);
    Db::exec('DELETE FROM rate_limits');
});

test('password reset works once and ends every session', static function () use ($person, $linkToken): void {
    $b = new Browser('203.0.113.30');
    $b->send('POST', '/auth/login', ['email' => $person['email'], 'password' => $person['password']]);
    $known = $b->send('POST', '/auth/forgot-password', ['email' => $person['email']]);
    $token = $linkToken('/reset-password');
    same($known['data'], $b->send('POST', '/auth/forgot-password', ['email' => 'nobody@example.in'])['data']);
    same(422, $b->send('POST', '/auth/reset-password', ['token' => $token, 'password' => 'short'])['status']);
    same(200, $b->send('POST', '/auth/reset-password', ['token' => $token, 'password' => 'brand new pass'])['status']);
    same(422, $b->send('POST', '/auth/reset-password', ['token' => $token, 'password' => 'another pass'])['status']);
    same(null, $b->send('GET', '/auth/me')['data']['user']);
    same(200, $b->send('POST', '/auth/login', ['email' => $person['email'], 'password' => 'brand new pass'])['status']);
});

test('e-mail verification', static function () use ($linkToken): void {
    $b = new Browser('203.0.113.31');
    $b->send('POST', '/auth/register', ['name' => 'Ravi', 'email' => 'ravi@example.in', 'phone' => '9123456780', 'password' => 'ravi pass 1']);
    same(200, $b->send('POST', '/auth/resend-verification')['status']);
    same(200, $b->send('POST', '/auth/verify-email', ['token' => $linkToken('/verify-email')])['status']);
    same(true, $b->send('GET', '/auth/me')['data']['user']['email_verified']);
    same(422, $b->send('POST', '/auth/verify-email', ['token' => 'made-up'])['status']);
});

test('profile and password change', static function (): void {
    [$one, $two] = [new Browser('203.0.113.32'), new Browser('203.0.113.33')];
    foreach ([$one, $two] as $b) {
        $b->send('POST', '/auth/login', ['email' => 'ravi@example.in', 'password' => 'ravi pass 1']);
    }
    $r = $one->send('PATCH', '/account', ['name' => 'Ravi Kumar', 'role' => 'super_admin', 'email' => 'x@y.in']);
    same(['Ravi Kumar', 'ravi@example.in', '9123456780'], [$r['data']['name'], $r['data']['email'], $r['data']['phone']]);
    same('customer', Db::value("SELECT role FROM users WHERE email = 'ravi@example.in'"));
    same(['current_password'], array_keys($one->send('POST', '/account/password', ['current_password' => 'wrong', 'password' => 'ravi pass 2'])['error']['fields']));
    same(200, $one->send('POST', '/account/password', ['current_password' => 'ravi pass 1', 'password' => 'ravi pass 2'])['status']);
    check($one->send('GET', '/auth/me')['data']['user'] !== null, 'the current session ended');
    same(401, $two->send('PATCH', '/account', ['name' => 'Nope'])['status']);
});

test('blocked customers are signed out', static function (): void {
    $b = new Browser('203.0.113.34');
    $b->send('POST', '/auth/login', ['email' => 'ravi@example.in', 'password' => 'ravi pass 2']);
    Db::exec("UPDATE users SET status = 'blocked' WHERE email = 'ravi@example.in'");
    same(401, $b->send('PATCH', '/account', ['name' => 'Ravi'])['status']);
    same([403, 'forbidden'], [($r = $b->send('POST', '/auth/login', ['email' => 'ravi@example.in', 'password' => 'ravi pass 2']))['status'], $r['error']['code']]);
});

test('writes need the client header and a known origin', static function (): void {
    $b = new Browser();
    same(403, $b->send('POST', '/auth/logout', null, ['x-gimt-client' => ''])['status']);
    same(403, $b->send('POST', '/auth/logout', null, ['origin' => 'https://evil.example'])['status']);
    same(403, $b->send('POST', '/auth/logout', null, ['origin' => 'null'])['status']);
    same(200, $b->send('POST', '/auth/logout', null, ['origin' => 'http://localhost:3100'])['status']);
});

test('admin sessions are separate and follow permissions', static function (): void {
    Db::insert('users', ['name' => 'Staff', 'email' => 'staff@example.in', 'password_hash' => Auth::hash('staff pass 1'), 'role' => 'catalog']);
    $open = new Request('POST', '/');
    throws('unauthenticated', static fn () => SignIn::password($open, 'asha@example.in', 'brand new pass'));
    same(null, SignIn::password($open, 'staff@example.in', 'staff pass 1'));
    $token = Gimt\Core\Cookies::queued('gimt_admin');

    $visit = static function (string $method, array $cookies, string|array $resource, ?string $level = null): string {
        $guard = Auth::requireAdmin($resource, $level);
        try {
            return $guard(new Request($method, '/', cookies: $cookies), static fn (Request $r): Response => Response::json($r->admin['email']))->content();
        } catch (Gimt\Core\ApiException $e) {
            return $e->errorCode;
        }
    };
    $allowed = '{"data":"staff@example.in","meta":{}}';
    $admin = ['gimt_admin' => $token];
    same($allowed, $visit('POST', $admin, 'products'));
    same($allowed, $visit('GET', $admin, 'cms'));
    same('forbidden', $visit('POST', $admin, 'cms'));
    same($allowed, $visit('POST', $admin, 'cms', 'view'));
    same('forbidden', $visit('GET', $admin, 'staff'));
    same($allowed, $visit('POST', $admin, ['cms', 'books']));
    same($allowed, $visit('GET', $admin, []));
    same('unauthenticated', $visit('GET', ['gimt_session' => $token], 'products'));
    same('unauthenticated', $visit('GET', [], []));
    same(null, Auth::user(new Request('GET', '/', cookies: ['gimt_session' => $token])));
});

test('role table', static function (): void {
    check(Permissions::can('super_admin', 'staff', 'edit') && !Permissions::can('manager', 'staff', 'view'), 'staff');
    check(Permissions::can('manager', 'settings', 'view') && !Permissions::can('manager', 'settings', 'edit'), 'settings');
    check(!Permissions::can('customer', 'dashboard', 'view') && !Permissions::isStaff('customer'), 'customer');
    same(22, count(Permissions::for('super_admin')));
});
