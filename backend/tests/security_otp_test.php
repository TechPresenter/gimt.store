<?php
declare(strict_types=1);

require_once __DIR__ . '/security_sign_in_fixtures.php';

use Gimt\Core\Db;
use Gimt\Security\TwoFactor;

$owner = member('super_admin');
$ask = static fn (Browser $browser, string $email): array => $browser->send('POST', '/admin/login/otp', ['email' => $email], ['user-agent' => CHROME]);
$enter = static fn (Browser $browser, string $ticket, string $code, bool $trust = false): array => $browser->send('POST', '/admin/login/code', ['ticket' => $ticket, 'code' => $code, 'trust_device' => $trust], ['user-agent' => CHROME]);
$codeIn = static fn (string $mails): ?string => preg_match_all('/Subject: (\d{6}) is your code/', $mails, $m) > 0 ? end($m[1]) : null;
$wrong = static fn (string $code): string => $code === '000000' ? '000001' : '000000';
$option = static fn (): string => (new Browser())->send('GET', '/admin/login/options')['data']['otp'];
$fresh = static function (): void {
    Db::exec('DELETE FROM rate_limits');
    Db::exec('DELETE FROM sign_in_locks');
};

test('without a mail server the password is the only way', static function () use ($owner, $ask, $option): void {
    same('no_mail', $option());
    same(409, $ask(new Browser(), $owner['email'])['status']);
});

[$behave, $heard] = [null, null];
test('a code by e-mail signs in without a password, once and only where it was asked for', static function () use ($owner, $ask, $enter, $codeIn, $wrong, $option, &$behave, &$heard): void {
    [$behave, $heard] = mailServer($owner);
    same('ready', $option());
    $member = member();
    $browser = new Browser();
    $step = $ask($browser, $member['email'])['data'];
    same(['step', 'ticket', 'methods', 'trust_days', 'sent_to'], array_keys($step));
    same([['email'], 0, $member['email']], [$step['methods'], $step['trust_days'], $step['sent_to']]);
    $code = $codeIn($heard());
    check($code !== null && !str_contains(json_encode(Db::all('SELECT * FROM sign_in_tickets')) . json_encode(Db::all('SELECT * FROM email_outbox')), $code), 'sent, and written down nowhere');
    same(['code'], array_keys($enter($browser, $step['ticket'], $wrong($code))['error']['fields']));
    same(['ticket'], array_keys($enter(new Browser(), $step['ticket'], $code)['error']['fields']), 'another browser');
    same(200, ($me = $enter($browser, $step['ticket'], $code))['status']);
    same([$member['id'], 'otp'], [$me['data']['user']['id'], Db::value('SELECT second_step FROM sign_ins ORDER BY id DESC LIMIT 1')]);
    same(200, $browser->send('GET', '/admin/me')['status']);
    same(['ticket'], array_keys($enter($browser, $step['ticket'], $code)['error']['fields']), 'used up');
});

test('nobody can find out which addresses are accounts', static function () use ($ask, $enter, $heard, $behave, $fresh): void {
    $behave([]);
    $answers = [];
    foreach ([member()['email'], 'nobody@safe.test', member('customer')['email'], member('orders', ['status' => 'blocked'])['email']] as $email) {
        $fresh();
        $browser = new Browser('198.51.100.7');
        $said = [$ask($browser, $email)];
        for ($i = 0; $i < 6; $i++) {
            $said[] = $enter($browser, $said[0]['data']['ticket'], '12345x');
        }
        $said[] = $browser->send('POST', '/admin/login/email-code', ['ticket' => $said[0]['data']['ticket']]);
        $answers[] = strtr(json_encode(array_map(static fn (array $answer): array => [$answer['status'], $answer['data'], $answer['error']], $said)), [$said[0]['data']['ticket'] => 'T', $email => 'E']);
    }
    same(1, count(array_unique($answers)), implode("\n", array_unique($answers)));
    same(1, preg_match_all('/Subject: \d{6} is your code/', $heard()), 'only the account gets an e-mail');
});

test('a mail that cannot be sent is not told, and another one can be asked for at once', static function () use ($ask, $enter, $codeIn, $behave, $heard, $fresh): void {
    $fresh();
    $member = member();
    $browser = new Browser();
    $behave(['refuse_recipient' => true]);
    same(200, ($step = $ask($browser, $member['email']))['status']);
    $behave([]);
    $again = static fn (): array => $browser->send('POST', '/admin/login/email-code', ['ticket' => $step['data']['ticket']]);
    same(['sent_to' => $member['email']], $again()['data']);
    same(429, $again()['status'], 'not twice in a minute');
    same(200, $enter($browser, $step['data']['ticket'], $codeIn($heard()))['status']);
});

test('the authenticator app is asked for afterwards, and is not enough alone', static function () use ($ask, $enter, $codeIn, $behave, $heard, $fresh): void {
    $fresh();
    $behave([]);
    $member = member();
    $secret = giveApp($member['id']);
    $recovery = TwoFactor::renewCodes($member['id']);
    $browser = new Browser();
    $first = $ask($browser, $member['email'])['data'];
    same(['email'], $first['methods'], 'does not tell that there is an app');
    same(['code'], array_keys($enter($browser, $first['ticket'], appCode($member['id'], $secret))['error']['fields']), 'the app alone');
    same(['code'], array_keys($enter($browser, $first['ticket'], $recovery[0])['error']['fields']), 'a recovery code alone');
    $code = $codeIn($heard());
    $second = $enter($browser, $first['ticket'], $code)['data'];
    same([['app', 'recovery'], 30], [$second['methods'], $second['trust_days']]);
    check(!isset($browser->cookies['gimt_admin']), 'not signed in yet');
    same(['ticket'], array_keys($enter($browser, $first['ticket'], $code)['error']['fields']), 'the first ticket is over');
    same(['code'], array_keys($enter($browser, $second['ticket'], $code)['error']['fields']), 'the e-mail is not both steps');
    same(409, $browser->send('POST', '/admin/login/email-code', ['ticket' => $second['ticket']])['status']);
    same(200, $enter($browser, $second['ticket'], appCode($member['id'], $secret), true)['status']);
    same('app', Db::value('SELECT second_step FROM sign_ins ORDER BY id DESC LIMIT 1'));

    $behave([]);
    $browser->send('POST', '/admin/logout');
    $fresh();
    $step = $ask($browser, $member['email'])['data'];
    same($member['id'], $enter($browser, $step['ticket'], $codeIn($heard()))['data']['user']['id'], 'a trusted computer skips the app');
});

test('wrong codes lock the account for this network and are counted for all networks together', static function () use ($ask, $enter, $behave, $fresh): void {
    $fresh();
    $behave([]);
    $member = member();
    $statuses = [];
    foreach (range(1, 3) as $network) {
        $browser = new Browser("198.51.$network.9");
        for ($i = 0; $i < 5; $i++) {
            $ticket = $i === 0 ? $ask($browser, $member['email'])['data']['ticket'] : $ticket;
            $statuses[$network][] = $enter($browser, $ticket, 'xxxxxx')['status'];
        }
        same($network < 3 ? 429 : 200, login($browser, $member)['status'], 'locked where there were wrong codes');
    }
    same([[422, 422, 422, 422, 422], [429, 429, 429, 429, 429]], [$statuses[2], $statuses[3]], 'ten in all');
    check(in_array("Somebody is trying to guess the e-mail OTP of {$member['name']}", Db::column("SELECT title FROM security_incidents WHERE state = 'open'"), true), 'and it is an incident');
    $home = signedIn($member, '192.0.2.77');
    $home->send('POST', '/admin/logout');
    same(422, $enter($home, $ask($home, $member['email'])['data']['ticket'], 'xxxxxx')['status'], 'strangers cannot use up the tries of a known network');
});

test('how many e-mails can be asked for has a limit', static function () use ($ask, $fresh): void {
    $fresh();
    foreach (['nobody@safe.test', member()['email']] as $email) {
        $sent = 0;
        for ($i = 0; $i < 24; $i++) {
            $sent += (int) ($ask(new Browser('198.18.' . intdiv($i, 8) . '.1'), $email)['status'] === 200);
        }
        same(20, $sent, $email);
        Db::exec('DELETE FROM rate_limits');
    }
});

test('it can be switched off, and is off while codes by e-mail are the second step', static function () use ($owner, $ask, $enter, $codeIn, $option, $behave, $heard, $fresh): void {
    $fresh();
    $behave([]);
    $browser = new Browser();
    $step = $ask($browser, $owner['email'])['data'];
    foreach ([['otp_login' => false], ['otp_login' => true, 'email_codes' => true]] as $values) {
        policy($values);
        same('off', $option());
        same(409, $ask(new Browser(), $owner['email'])['status']);
        same(409, $browser->send('POST', '/admin/login/email-code', ['ticket' => $step['ticket']])['status']);
        same(422, $enter($browser, $step['ticket'], $codeIn($heard()))['status'], 'a code from before');
        Db::exec('UPDATE sign_in_tickets SET wrong = 0');
    }
    policy(['email_codes' => false]);
    same(200, $enter($browser, $step['ticket'], $codeIn($heard()))['status']);
});
