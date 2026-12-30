<?php
declare(strict_types=1);

use Gimt\Admin\Integrations\MailDns;
use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Support\Integrations;
use Gimt\Support\Mailer;
use Gimt\Support\Settings;
use Gimt\Support\Smtp;

require_once __DIR__ . '/integrations_fixtures.php';

const MAIL_PASSWORD = 'S3cret-Mail-Pass-9876';

$folder = Config::storage('smtp');
@mkdir($folder, 0775, true);
$options = ['config' => dirname(PHP_BINARY) . '/extras/ssl/openssl.cnf', 'private_key_bits' => 2048, 'private_key_type' => OPENSSL_KEYTYPE_RSA, 'digest_alg' => 'sha256'];
$privateKey = openssl_pkey_new($options);
openssl_x509_export(openssl_csr_sign(openssl_csr_new(['commonName' => 'localhost'], $privateKey, $options), null, $privateKey, 2, $options), $certificate);
openssl_pkey_export($privateKey, $keyText, null, $options);
file_put_contents("$folder/server.pem", $certificate . $keyText);
file_put_contents("$folder/ca.pem", $certificate);
$behave = static function (array $behaviour) use ($folder): void {
    file_put_contents("$folder/behaviour.json", json_encode((object) $behaviour));
    file_put_contents("$folder/heard.log", '');
};
$heard = static fn (): string => file_get_contents("$folder/heard.log");
$behave([]);
$port = startStub(static fn (int $port): array => [__DIR__ . '/integrations_smtp_stub.php', (string) $port, $folder]);

$owner = signIn('super_admin');
$form = ['provider' => 'custom', 'host' => '127.0.0.1', 'port' => $port, 'encryption' => 'none', 'user' => 'shop@gimt.test', 'pass' => MAIL_PASSWORD, 'from' => 'shop@gimt.test', 'from_name' => 'Shop', 'reply_to' => 'help@gimt.test', 'is_active' => true];
$check = static fn (array $changes = []): array => $owner->send('POST', '/admin/settings/email/check', $changes + $form);

test('checking logs in with PLAIN and LOGIN and sends nothing', static function () use ($behave, $heard, $check): void {
    foreach (['PLAIN', 'LOGIN'] as $auth) {
        $behave(['auth' => $auth, 'password' => MAIL_PASSWORD]);
        $answer = $check();
        same([200, true], [$answer['status'], $answer['data']['ok'] ?? null], $answer['data']['message'] ?? '');
        check(!str_contains($heard(), 'RCPT') && !str_contains($heard(), 'DATA'), 'something was sent');
    }
});

test('a wrong password, a refused sender and a dead server are explained without the password', static function () use ($behave, $check): void {
    $behave(['password' => 'other', 'repeats_password' => true]);
    $wrong = $check()['data'];
    same(false, $wrong['ok']);
    check(str_contains($wrong['message'], 'user name or password') && !str_contains($wrong['message'], MAIL_PASSWORD), $wrong['message']);
    $behave(['password' => MAIL_PASSWORD, 'refuse_sender' => true]);
    check(str_contains($check()['data']['message'], 'does not accept shop@gimt.test'), 'sender');
    $dead = $check(['port' => 1])['data'];
    check(!$dead['ok'] && str_contains($dead['message'], 'does not answer on port 1'), $dead['message']);
});

test('without STARTTLS nothing is said in plain text', static function () use ($behave, $heard, $check): void {
    $behave(['starttls' => false, 'password' => MAIL_PASSWORD]);
    $answer = $check(['encryption' => 'tls', 'host' => 'localhost'])['data'];
    check(!$answer['ok'] && str_contains($answer['message'], 'offers no STARTTLS'), $answer['message']);
    $behave(['starttls' => true, 'password' => MAIL_PASSWORD]);
    $answer = $check(['encryption' => 'tls', 'host' => 'localhost'])['data'];
    check(!$answer['ok'] && str_contains($answer['message'], 'secure connection'), 'an unknown certificate was accepted: ' . $answer['message']);
    check(!str_contains($heard(), 'AUTH'), 'the password left the shop');
});

test('with STARTTLS the login is encrypted', static function () use ($behave, $heard, $check, $folder): void {
    stream_context_set_default(['ssl' => ['cafile' => "$folder/ca.pem"]]);
    $behave(['starttls' => true, 'password' => MAIL_PASSWORD]);
    $answer = $check(['encryption' => 'tls', 'host' => 'localhost'])['data'];
    same(true, $answer['ok'], $answer['message']);
    check(str_contains($heard(), 'tls AUTH PLAIN') && !str_contains($heard(), 'plain AUTH'), $heard());
});

test('the server is stored encrypted, shown without its password and used for mails', static function () use ($owner, $form, $behave, $heard): void {
    $saved = $owner->send('PUT', '/admin/settings/email', $form);
    same([200, true, '9876', 'panel'], [$saved['status'], $saved['data']['connection']['has_pass'], $saved['data']['connection']['pass_ending'], $saved['data']['connection']['source']]);
    check(!str_contains($saved['response']->content(), MAIL_PASSWORD), 'the password is in the answer');
    $row = Db::one("SELECT * FROM integrations WHERE name = 'smtp'");
    check(!str_contains(json_encode($row), MAIL_PASSWORD) && $row['secrets'] !== null, 'stored in plain text');

    $behave(['password' => MAIL_PASSWORD]);
    Mailer::sendNow('asha@example.in', 'Asha', ['subject' => 'Hello', 'html' => '<body><p>Hi</p></body>']);
    check(str_contains($heard(), 'RCPT TO:<asha@example.in>') && str_contains($heard(), 'MAIL FROM:<shop@gimt.test>'), $heard());
    $mail = Integrations::mailer();
    same(['smtp', 'shop@gimt.test', 'help@gimt.test'], [$mail['driver'], $mail['from'], $mail['reply_to']]);

    // The result of a check is remembered only for what is stored.
    $owner->send('POST', '/admin/settings/email/check', ['pass' => ''] + $form);
    same(true, $owner->send('GET', '/admin/settings/email')['data']['connection']['check']['ok']);
});

test('a blank password keeps the stored one, but never follows to another server', static function () use ($owner, $form): void {
    same(200, $owner->send('PUT', '/admin/settings/email', ['pass' => '', 'from_name' => 'New name'] + $form)['status']);
    same(MAIL_PASSWORD, Integrations::mailer()['pass']);
    foreach (['PUT' => '/admin/settings/email', 'POST' => '/admin/settings/email/check'] as $method => $path) {
        foreach ([['host' => 'evil.example.com', 'encryption' => 'tls'], ['user' => 'other@gimt.test']] as $change) {
            $answer = $owner->send($method, $path, $change + ['pass' => ''] + $form);
            same([422, ['pass']], [$answer['status'], array_keys($answer['error']['fields'])]);
        }
    }
    foreach ([['host' => 'smtp.example.com'], ['host' => 'http://smtp.example.com', 'encryption' => 'tls'], ['port' => 0], ['from' => 'nobody'], ["from_name" => '']] as $bad) {
        same(422, $owner->send('PUT', '/admin/settings/email', $bad + $form)['status'], json_encode($bad));
    }
});

test('switched off or removed, backend/.env applies again', static function () use ($owner, $form): void {
    $owner->send('PUT', '/admin/settings/email', ['is_active' => false] + $form);
    same('log', Integrations::mailer()['driver']);
    same('log', Settings::admin()['integrations']['mail']['driver']);
    $gone = $owner->send('DELETE', '/admin/settings/email')['data'];
    same([false, 0], [$gone['connection']['is_saved'], Db::value("SELECT COUNT(*) FROM integrations WHERE name = 'smtp'")]);
});

test('managers see the server but no hint of the password and change nothing', static function () use ($owner, $form): void {
    $owner->send('PUT', '/admin/settings/email', $form);
    $manager = signIn('manager');
    $seen = $manager->send('GET', '/admin/settings/email');
    same([200, true, null], [$seen['status'], $seen['data']['connection']['has_pass'], $seen['data']['connection']['pass_ending']]);
    foreach ([['PUT', ''], ['DELETE', ''], ['POST', '/check'], ['POST', '/queue/retry']] as [$method, $path]) {
        same(403, $manager->send($method, "/admin/settings/email$path", $form)['status'], "$method $path");
    }
    same(403, signIn('support')->send('GET', '/admin/settings/email')['status']);
});

test('failed mails are listed with their reason and can be sent again', static function () use ($owner): void {
    Db::exec('DELETE FROM email_outbox');
    foreach (['failed', 'failed', 'sent', 'queued'] as $n => $status) {
        Db::insert('email_outbox', ['to_email' => "a$n@example.in", 'subject' => "Mail $n", 'html' => 'SECRET BODY', 'status' => $status, 'attempts' => 6, 'error' => $status === 'failed' ? 'No such user' : null, 'sent_at' => $status === 'sent' ? date('Y-m-d H:i:s') : null]);
    }
    $queue = $owner->send('GET', '/admin/settings/email')['data']['queue'];
    same([1, 1, 2], [$queue['waiting'], $queue['sent_today'], $queue['failed']]);
    $list = $owner->send('GET', '/admin/settings/email/queue?status=failed');
    same([2, 'No such user', false], [$list['meta']['total'], $list['data'][0]['error'], str_contains($list['response']->content(), 'SECRET BODY')]);
    same(1, $owner->send('POST', '/admin/settings/email/queue/retry', ['id' => $list['data'][0]['id']])['data']['queued']);
    same(1, $owner->send('POST', '/admin/settings/email/queue/retry', [])['data']['queued']);
    same(0, $owner->send('POST', '/admin/settings/email/queue/retry', [])['data']['queued']);
});

test('the DNS advice names what is missing', static function () use ($owner): void {
    $zone = ['gimt.test' => ['google-site-verification=x', 'v=spf1 include:_spf.google.com ~all'], 'google._domainkey.gimt.test' => ['v=DKIM1; k=rsa; p=MIGf'], '_dmarc.gimt.test' => ['v=DMARC1; p=none']];
    $states = static fn (string $host, ?string $selector = null, ?array $other = null): array => array_column((new MailDns(static fn (string $name): array => ($other ?? $zone)[$name] ?? []))->check('gimt.test', $host, $selector), null, 'key');
    same(['ok', 'ok', 'ok'], array_values(array_column($states('smtp.gmail.com'), 'state')));
    $hostinger = $states('smtp.hostinger.com');
    same(['warning', 'missing'], [$hostinger['spf']['state'], $hostinger['dkim']['state']]);
    same('v=spf1 include:_spf.google.com include:_spf.mail.hostinger.com ~all', $hostinger['spf']['record']['value']);
    same(['missing', 'v=spf1 include:_spf.google.com ~all', 'missing'], [($none = $states('smtp.gmail.com', null, []))['spf']['state'], $none['spf']['record']['value'], $none['dmarc']['state']]);
    same('warning', $states('smtp.gmail.com', null, ['gimt.test' => ['v=spf1 -all', 'v=spf1 ~all']])['spf']['state']);
    same('ok', $states('mail.other.example', 'google')['dkim']['state']);
    same(422, $owner->send('GET', '/admin/settings/email/dns?domain=' . rawurlencode('a b'))['status']);
});

test('the password is in no log, audit row or table', static function (): void {
    $text = writtenDown();
    foreach ([MAIL_PASSWORD, base64_encode(MAIL_PASSWORD), base64_encode("\0shop@gimt.test\0" . MAIL_PASSWORD)] as $form) {
        check(!str_contains($text, $form), 'found the password');
    }
    check(str_contains($text, 'Saved the mail server 127.0.0.1'), 'the change is not in the audit log');
});
