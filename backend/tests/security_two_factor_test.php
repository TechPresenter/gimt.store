<?php
declare(strict_types=1);

require_once __DIR__ . '/security_sign_in_fixtures.php';

use Gimt\Core\Db;
use Gimt\Security\Totp;
use Gimt\Security\TwoFactor;
use Gimt\Support\Auth;

const RFC_SECRET = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ'; // "12345678901234567890", RFC 6238 appendix B

$owner = member('super_admin', ['email' => 'owner@safe.test']);
/** The second step. */
$enter = static fn (Browser $browser, array $step, string $code, bool $trust = false): array => $browser->send('POST', '/admin/login/code', ['ticket' => $step['data']['ticket'], 'code' => $code, 'trust_device' => $trust], ['user-agent' => CHROME]);

test('codes are those of RFC 6238', static function (): void {
    foreach ([59 => '287082', 1111111109 => '081804', 1111111111 => '050471', 1234567890 => '005924', 2000000000 => '279037', 20000000000 => '353130'] as $time => $code) {
        same($code, Totp::code(RFC_SECRET, Totp::step($time)));
    }
    same(RFC_SECRET, Totp::encode('12345678901234567890'));
    same(1, preg_match('/^[A-Z2-7]{32}$/', Totp::newSecret()));
    $now = Totp::step(time());
    same([null, $now - 1, $now, $now + 1, null], array_map(static fn (int $step): ?int => Totp::match(RFC_SECRET, Totp::code(RFC_SECRET, $step), null), range($now - 2, $now + 2)), 'one step before and after');
    same(null, Totp::match(RFC_SECRET, Totp::code(RFC_SECRET, $now), $now), 'used before');
    same('otpauth://totp/GIMT%20%20Store:a%40b.in?secret=ABC&issuer=GIMT%20%20Store&algorithm=SHA1&digits=6&period=30', Totp::uri('ABC', 'GIMT: Store', 'a@b.in'));
});

test('an app is set up with password and first code; both are never seen again', static function (): void {
    $member = member();
    $browser = signedIn($member);
    $other = signedIn($member);
    same(['password'], array_keys($browser->send('POST', '/admin/profile/two-factor/start', ['password' => 'wrong'])['error']['fields']));
    $setup = $browser->send('POST', '/admin/profile/two-factor/start', ['password' => PASSWORD])['data'];
    same(1, preg_match('/^([A-Z2-7]{4} ){7}[A-Z2-7]{4}$/', $setup['secret']));
    $secret = str_replace(' ', '', $setup['secret']);
    check(str_contains($setup['uri'], "secret=$secret&"), 'the QR code has the same secret');
    check(!str_contains(json_encode(Db::all('SELECT * FROM staff_security')) . writtenDown(), $secret), 'the secret is stored readable');
    same(200, login(new Browser(), $member)['status'], 'not needed before it is confirmed');
    same(false, $browser->send('GET', '/admin/profile')['data']['two_factor']['on']);

    same(['code'], array_keys($browser->send('POST', '/admin/profile/two-factor/confirm', ['code' => wrongCode($secret)])['error']['fields']));
    $done = $browser->send('POST', '/admin/profile/two-factor/confirm', ['code' => Totp::code($secret, Totp::step(time()))]);
    same([200, 10], [$done['status'], count(array_unique($done['data']['codes']))]);
    same(1, preg_match('/^[A-Z2-7]{5}-[A-Z2-7]{5}$/', $done['data']['codes'][0]));
    same([401, 200], [$other->send('GET', '/admin/me')['status'], $browser->send('GET', '/admin/me')['status']], 'other devices are signed out');
    $state = $browser->send('GET', '/admin/profile')['data']['two_factor'];
    same([true, 10, false], [$state['on'], $state['recovery_codes_left'], $state['required']]);
    foreach ($done['data']['codes'] as $code) {
        check(!str_contains(json_encode(Db::all('SELECT * FROM staff_security')) . writtenDown(), str_replace('-', '', $code)), 'a recovery code is stored readable');
    }
    same(409, $browser->send('POST', '/admin/profile/two-factor/confirm', ['code' => '123456'])['status'], 'nothing is waiting any more');

    $step = login(new Browser(), $member);
    same([200, 'code', ['app', 'recovery'], 30, null], [$step['status'], $step['data']['step'], $step['data']['methods'], $step['data']['trust_days'], $step['data']['user'] ?? null]);
});

test('password alone opens nothing, a code works once and only in the same browser', static function () use ($enter): void {
    $member = member();
    $secret = giveApp($member['id']);
    $browser = new Browser();
    $step = login($browser, $member);
    check(!isset($browser->cookies['gimt_admin']), 'no session before the code');
    same(401, $browser->send('GET', '/admin/me')['status']);
    $code = appCode($member['id'], $secret);
    same(['ticket'], array_keys($enter(new Browser(), $step, $code)['error']['fields']), 'a stolen ticket');
    same(['code'], array_keys($enter($browser, $step, wrongCode($secret))['error']['fields']));
    same(['failed: Wrong code'], lastSignIns());
    $done = $enter($browser, $step, substr($code, 0, 3) . ' ' . substr($code, 3));
    same([200, $member['email'], true], [$done['status'], $done['data']['user']['email'], $done['data']['security']['two_factor']]);
    same(['ok', 'app'], [lastSignIns()[0], Db::value('SELECT second_step FROM sign_ins ORDER BY id DESC LIMIT 1')]);
    same(['ticket'], array_keys($enter($browser, $step, $code)['error']['fields']), 'the ticket is used up');

    $again = new Browser();
    same(['code'], array_keys($enter($again, login($again, $member), $code)['error']['fields']), 'the same code a second time');
});

test('a ticket ends after ten minutes, five wrong codes or a new password', static function () use ($enter): void {
    $member = member();
    $secret = giveApp($member['id']);
    policy(['attempts' => 20]);
    $browser = new Browser();
    $step = login($browser, $member);
    for ($i = 1; $i <= 4; $i++) {
        same(['code'], array_keys($enter($browser, $step, wrongCode($secret))['error']['fields']));
    }
    same(['ticket'], array_keys($enter($browser, $step, wrongCode($secret))['error']['fields']));
    same(['ticket'], array_keys($enter($browser, $step, appCode($member['id'], $secret))['error']['fields']));

    $step = login($browser, $member);
    Db::exec('UPDATE sign_in_tickets SET expires_at = NOW() - INTERVAL 1 SECOND');
    same(['ticket'], array_keys($enter($browser, $step, appCode($member['id'], $secret))['error']['fields']));

    $step = login($browser, $member);
    Auth::setPassword($member['id'], 'a brand new password');
    same(['ticket'], array_keys($enter($browser, $step, appCode($member['id'], $secret))['error']['fields']));
    policy(['attempts' => 5]);
});

test('wrong codes lock the account like wrong passwords', static function () use ($enter): void {
    policy(['attempts' => 3]);
    $member = member();
    $secret = giveApp($member['id']);
    $browser = new Browser('198.51.100.40');
    $step = login($browser, $member);
    for ($i = 1; $i <= 3; $i++) {
        same(422, $enter($browser, $step, wrongCode($secret))['status']);
        login($browser, $member); // the right password in between does not start the count again
    }
    same([429, 429], [$enter($browser, $step, appCode($member['id'], $secret))['status'], login($browser, $member)['status']]);
    policy(['attempts' => 5]);
});

test('somebody who knows the password cannot try codes from many networks', static function () use ($enter): void {
    $member = member();
    $secret = giveApp($member['id']);
    for ($i = 1; $i <= 20; $i++) {
        $browser = new Browser("198.18.40.$i");
        same(422, $enter($browser, login($browser, $member), wrongCode($secret))['status']);
    }
    $browser = new Browser('198.18.41.1');
    same(429, $enter($browser, login($browser, $member), appCode($member['id'], $secret))['status']);
    same(['blocked: Too many wrong codes'], lastSignIns());
    same('high', Db::value("SELECT severity FROM security_incidents WHERE kind = 'guessing' AND topic = ?", ["code:{$member['email']}"]));
});

test('a new password gives no new tries for codes', static function () use ($enter): void {
    $try = static function (array $member, string $secret, callable $address) use ($enter): array {
        [$password, $guesses] = [PASSWORD, 0];
        for ($round = 1; $round <= 6; $round++) {
            for ($i = 1; $i <= 5; $i++) {
                $browser = new Browser($address($round));
                $guesses += $enter($browser, login($browser, $member, $password), wrongCode($secret))['status'] === 422 ? 1 : 0;
            }
            // Whoever knows the password can do this in the shop, without a second step.
            $shop = new Browser($address($round));
            $shop->send('POST', '/auth/login', ['email' => $member['email'], 'password' => $password]);
            same(200, $shop->send('POST', '/account/password', ['current_password' => $password, 'password' => $next = "another password $round"])['status']);
            $password = $next;
        }
        return [$guesses, $password];
    };
    $member = member();
    signedIn($member, '192.0.2.40');
    $secret = giveApp($member['id']);
    [$guesses, $password] = $try($member, $secret, static fn (int $round): string => "198.18.42.$round");
    same(20, $guesses, 'from other networks');
    $home = new Browser('192.0.2.40');
    same(200, $enter($home, login($home, $member, $password), appCode($member['id'], $secret))['status'], 'where the person works, strangers do not count');
    $stranger = new Browser('198.18.42.9');
    same(429, $enter($stranger, login($stranger, $member, $password), appCode($member['id'], $secret))['status'], 'and the count goes on for the stranger');

    $other = member();
    signedIn($other, '192.0.2.41');
    same(20, $try($other, giveApp($other['id']), static fn (): string => '192.0.2.41')[0], 'from the network of the person');
});

test('a recovery code works once', static function () use ($enter): void {
    $member = member();
    giveApp($member['id']);
    $codes = TwoFactor::renewCodes($member['id']);
    $use = static function (string $code) use ($member, $enter): array {
        $browser = new Browser();
        return $enter($browser, login($browser, $member), $code);
    };
    same([200, 422, 200], [$use(strtolower($codes[3]))['status'], $use($codes[3])['status'], $use($codes[0])['status']]);
    same(['ok', 'recovery'], [lastSignIns()[0], Db::value('SELECT second_step FROM sign_ins ORDER BY id DESC LIMIT 1')]);
    same(8, count(json_decode(Db::value('SELECT recovery_codes FROM staff_security WHERE user_id = ?', [$member['id']]))));

    $other = member();
    giveApp($other['id']);
    TwoFactor::renewCodes($other['id']);
    $browser = new Browser();
    same(422, $enter($browser, login($browser, $other), $codes[1])['status'], 'the code of somebody else');
});

test('a trusted computer skips the code for some days', static function () use ($enter): void {
    $member = member();
    $secret = giveApp($member['id']);
    $browser = new Browser();
    $enter($browser, login($browser, $member), appCode($member['id'], $secret), true);
    $direct = login($browser, $member);
    same([200, $member['email'], 'trusted'], [$direct['status'], $direct['data']['user']['email'] ?? null, Db::value('SELECT second_step FROM sign_ins ORDER BY id DESC LIMIT 1')]);
    $list = $browser->send('GET', '/admin/profile')['data']['trusted_devices'];
    same([1, 'Chrome on Windows', '203.0.113.5'], [count($list), $list[0]['device'], $list[0]['ip']]);

    $isAsked = static fn (): bool => isset(login($browser, $member)['data']['step']);
    $colleague = member();
    giveApp($colleague['id']);
    same('code', login($browser, $colleague)['data']['step'], 'trust is for one person');
    policy(['trust_days' => 0]);
    same(true, $isAsked(), 'the policy switches it off');
    policy(['trust_days' => 30]);
    same(false, $isAsked());
    Db::exec('UPDATE trusted_devices SET created_at = NOW() - INTERVAL 31 DAY');
    same(true, $isAsked(), 'fewer days count for older ones too');
    Db::exec('UPDATE trusted_devices SET created_at = NOW()');
    same(200, login($browser, $member)['status']);
    same([], $browser->send('DELETE', "/admin/profile/trusted-devices/{$list[0]['id']}")['data']['trusted_devices']);
    same(true, $isAsked());

    $enter($browser, login($browser, $member), appCode($member['id'], $secret), true);
    same(false, $isAsked());
    Auth::setPassword($member['id'], 'a brand new password');
    same('code', login($browser, $member, 'a brand new password')['data']['step'], 'a new password ends it');
});

test('new recovery codes, a new phone and switching off', static function (): void {
    $member = member();
    $browser = signedIn($member);
    same(409, $browser->send('POST', '/admin/profile/two-factor/recovery-codes', ['password' => PASSWORD])['status'], 'nothing to recover yet');
    $secret = giveApp($member['id']);
    $first = $browser->send('POST', '/admin/profile/two-factor/recovery-codes', ['password' => PASSWORD])['data']['codes'];
    $second = $browser->send('POST', '/admin/profile/two-factor/recovery-codes', ['password' => PASSWORD])['data']['codes'];
    same([null, 'recovery'], [TwoFactor::check($member['id'], $first[0]), TwoFactor::check($member['id'], $second[0])]);

    $new = str_replace(' ', '', $browser->send('POST', '/admin/profile/two-factor/start', ['password' => PASSWORD])['data']['secret']);
    same('app', TwoFactor::check($member['id'], appCode($member['id'], $secret)), 'the old phone works until the new one is confirmed');
    same(200, $browser->send('POST', '/admin/profile/two-factor/confirm', ['code' => Totp::code($new, Totp::step(time()))])['status']);
    same([null, 'app'], [TwoFactor::check($member['id'], appCode($member['id'], $secret)), TwoFactor::check($member['id'], appCode($member['id'], $new))]);

    $off = static fn (string $password, string $code): array => $browser->send('POST', '/admin/profile/two-factor/off', ['password' => $password, 'code' => $code]);
    same(['password'], array_keys($off('wrong', '123456')['error']['fields']));
    same(['code'], array_keys($off(PASSWORD, wrongCode($new))['error']['fields']));
    policy(['two_factor_roles' => ['manager']]);
    same(409, $off(PASSWORD, appCode($member['id'], $new))['status'], 'the role has to use it');
    policy(['two_factor_roles' => []]);
    same(false, $off(PASSWORD, appCode($member['id'], $new))['data']['two_factor']['on']);
    same(null, login(new Browser(), $member)['data']['step'] ?? null);
});

test('a role that has to use it is led to its profile first', static function (): void {
    policy(['two_factor_roles' => ['support']]);
    $browser = signedIn($member = member('support'));
    same('two_factor', $browser->send('GET', '/admin/me')['data']['security']['must']);
    $refused = $browser->send('GET', '/admin/customers');
    same([403, 'setup_required'], [$refused['status'], $refused['error']['code']]);
    $secret = str_replace(' ', '', $browser->send('POST', '/admin/profile/two-factor/start', ['password' => PASSWORD])['data']['secret']);
    same(200, $browser->send('POST', '/admin/profile/two-factor/confirm', ['code' => Totp::code($secret, Totp::step(time()))])['status']);
    same([null, 200], [$browser->send('GET', '/admin/me')['data']['security']['must'], $browser->send('GET', '/admin/customers')['status']]);
    policy(['two_factor_roles' => []]);
    same($member['id'], userOf($browser));
});

test('codes by e-mail', static function () use ($owner, $enter): void {
    $member = member('manager', ['email' => 'priya@safe.test']);
    policy(['email_codes' => true]);
    same(null, login(new Browser(), $member)['data']['step'] ?? null, 'without a mail server the switch does nothing');

    policy(['email_codes' => false]);
    [$behave, $heard] = mailServer($owner);
    policy(['email_codes' => true]);

    $browser = new Browser();
    $step = login($browser, $member);
    same(['email'], $step['data']['methods']);
    $send = static fn (Browser $browser, array $step): array => $browser->send('POST', '/admin/login/email-code', ['ticket' => $step['data']['ticket']]);
    same(422, $send(new Browser(), $step)['status'], 'another browser');
    $behave(['refuse_recipient' => true]);
    same(409, $send($browser, $step)['status'], 'a mail that cannot be sent');
    $behave([]);
    same(['sent_to' => 'p•••@safe.test'], $send($browser, $step)['data']);
    same(429, $send($browser, $step)['status'], 'not twice in a minute');
    preg_match('/Subject: (\d{6}) is your code/', $heard(), $m);
    check(isset($m[1]), 'the code is in the mail');
    check(!str_contains(writtenDown() . json_encode(Db::all('SELECT * FROM sign_in_tickets')), $m[1]), 'the code is written down');
    same(['code'], array_keys($enter($browser, $step, $m[1] === '000000' ? '000001' : '000000')['error']['fields']));
    same(200, $enter($browser, $step, $m[1])['status']);
    same('email', Db::value('SELECT second_step FROM sign_ins ORDER BY id DESC LIMIT 1'));

    $second = new Browser();
    same(['code'], array_keys($enter($second, login($second, $member), $m[1])['error']['fields']), 'the code belongs to its ticket');
    giveApp($member['id']);
    same(['app', 'email'], login(new Browser(), $member)['data']['methods'], 'a spare way beside the app');
    policy(['email_codes' => false]);
    same(409, $send($second, login($second, $member))['status']);
});

test('one code opens one session, also for requests at the same moment', static function (): void {
    $member = member();
    $secret = giveApp($member['id']);
    $codes = TwoFactor::renewCodes($member['id']);
    foreach (['app', 'recovery'] as $kind) {
        $jobs = array_map(static function () use ($member): array {
            $browser = new Browser();
            return [login($browser, $member)['data']['ticket'], $browser->cookies];
        }, range(1, 4));
        $code = $kind === 'app' ? appCode($member['id'], $secret) : $codes[0];
        $results = atOnce(array_map(static fn (array $job): array => ['cookies' => $job[1], 'request' => ['POST', '/admin/login/code', ['ticket' => $job[0], 'code' => $code]]], $jobs));
        same([1, 3], [count(array_keys(array_column($results, 'status'), 200, true)), count(array_keys(array_column($results, 'status'), 422, true))], $kind);
        Db::exec('DELETE FROM rate_limits');
        Db::exec('DELETE FROM sign_in_locks');
    }
});
