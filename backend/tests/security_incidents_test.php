<?php
declare(strict_types=1);

require_once __DIR__ . '/admin_ops_fixtures.php';

use Gimt\Core\Db;
use Gimt\Security\Alerts;
use Gimt\Security\Incidents;
use Gimt\Security\Security;

$owner = signIn('super_admin');
$incident = static fn (string $kind): ?array => Db::one('SELECT * FROM security_incidents WHERE kind = ? ORDER BY id DESC LIMIT 1', [$kind]);
$mails = static fn (): int => Db::value("SELECT COUNT(*) FROM email_outbox WHERE subject LIKE '%Security:%'");

test('the same thing again is counted, and rises to the more serious level', static function () use ($incident): void {
    Incidents::report('guessing', '203.0.113.7', 'low', 'Somebody guesses', 'First');
    Incidents::report('guessing', '203.0.113.7', 'high', 'Somebody guesses', 'Second');
    Incidents::report('guessing', '203.0.113.7', 'medium', 'Somebody guesses', 'Third');
    Incidents::report('guessing', '203.0.113.8', 'low', 'Somebody guesses');
    same([3, 'high', 'Third'], array_values(array_intersect_key(Db::one("SELECT times, severity, text FROM security_incidents WHERE topic = '203.0.113.7'"), ['times' => 1, 'severity' => 1, 'text' => 1])));
    same(2, Db::value('SELECT COUNT(*) FROM security_incidents'));
    Incidents::settle('guessing', '203.0.113.7', 'Gone.');
    Incidents::report('guessing', '203.0.113.7', 'low', 'Somebody guesses');
    same(1, $incident('guessing')['times'], 'after it was settled, a new entry begins');
});

test('an incident stays when the transaction around it is taken back', static function () use ($incident): void {
    try {
        Db::tx(static function (): void {
            Incidents::report('account_locked', 'a@b.test', 'medium', 'Account locked');
            same(0, Db::value("SELECT COUNT(*) FROM security_incidents WHERE kind = 'account_locked'"), 'waits for the end');
            throw new RuntimeException('refused');
        });
    } catch (RuntimeException) {
    }
    same(1, $incident('account_locked')['times'] ?? null);
    Db::tx(static fn () => Incidents::report('account_locked', 'a@b.test', 'medium', 'Account locked'));
    same(2, $incident('account_locked')['times']);
});

test('one mail and one bell for an incident within an hour, none below the chosen level', static function () use ($mails): void {
    Db::exec('DELETE FROM email_outbox');
    Db::exec('DELETE FROM notifications');
    Incidents::report('backup_failed', '', 'low', 'Not serious');
    same([0, 0], [$mails(), Db::value('SELECT COUNT(*) FROM notifications')]);
    foreach (range(1, 3) as $n) {
        Incidents::report('backup_failed', 'x', 'medium', 'A backup could not be made', "Try $n");
    }
    same([1, 1], [$mails(), Db::value("SELECT COUNT(*) FROM notifications WHERE type = 'security'")]);
    Db::exec('UPDATE security_incidents SET alerted_at = NOW() - INTERVAL 61 MINUTE');
    Incidents::report('backup_failed', 'x', 'medium', 'A backup could not be made', 'Later');
    same(2, $mails());
    Alerts::save(['from' => 'never', 'emails' => []]);
    Incidents::report('restore', '', 'high', 'Restored');
    same(2, $mails());
    Alerts::save(['from' => 'high', 'emails' => ['guard@shop.test', 'boss@shop.test']]);
    Incidents::report('restore', '2', 'high', 'Restored');
    same(['boss@shop.test', 'guard@shop.test'], Db::column("SELECT to_email FROM email_outbox WHERE subject LIKE '%Restored%' ORDER BY to_email"));
});

test('many different incidents end in one last mail, not in a flood', static function () use ($mails): void {
    Db::exec('DELETE FROM email_outbox');
    Db::exec('DELETE FROM rate_limits');
    Alerts::save(['from' => 'medium', 'emails' => ['guard@shop.test']]);
    foreach (range(1, 30) as $n) {
        Incidents::report('address_blocked', "198.51.100.$n", 'medium', "Address $n blocked");
    }
    same(10, $mails());
    check(str_contains((string) Db::value('SELECT html FROM email_outbox ORDER BY id DESC LIMIT 1'), 'only in the admin panel'), 'the last one says so');
});

test('the panel lists, notes, closes and opens again', static function () use ($owner): void {
    Db::exec('DELETE FROM security_incidents');
    $made = $owner->send('POST', '/admin/security/incidents', ['title' => 'Strange call', 'text' => "Asked for a password.\nTwice.", 'severity' => 'medium'])['data'];
    same(['manual', 'open', 1], [$made['kind'], $made['state'], $made['times']]);
    check($made['reported_by'] !== null, 'the name of the person');
    $url = "/admin/security/incidents/{$made['id']}";
    same('Called the bank', $owner->send('PATCH', $url, ['note' => 'Called the bank'])['data']['note']);
    $done = $owner->send('PATCH', $url, ['state' => 'resolved'])['data'];
    same(['resolved', 'Called the bank', true], [$done['state'], $done['note'], $done['resolved_at'] !== null && $done['resolved_by'] !== null]);
    same([0, 1], [$owner->send('GET', '/admin/security/incidents?state=open')['meta']['total'], $owner->send('GET', '/admin/security/incidents?state=resolved')['meta']['total']]);
    same('open', $owner->send('PATCH', $url, ['state' => 'open'])['data']['state']);

    Incidents::report('check_failed', 'code', 'high', 'Code changed');
    $first = Db::value("SELECT id FROM security_incidents WHERE kind = 'check_failed'");
    $owner->send('PATCH', "/admin/security/incidents/$first", ['state' => 'resolved']);
    Incidents::report('check_failed', 'code', 'high', 'Code changed');
    same(422, $owner->send('PATCH', "/admin/security/incidents/$first", ['state' => 'open'])['status'], 'a second open entry of the same thing');
    same(404, $owner->send('PATCH', '/admin/security/incidents/999999', ['state' => 'open'])['status']);
    same(422, $owner->send('POST', '/admin/security/incidents', ['title' => 'x', 'severity' => 'huge'])['status']);
});

test('alert settings are checked and written down with old and new values', static function () use ($owner): void {
    same(422, $owner->send('PUT', '/admin/security/alerts', ['from' => 'high', 'emails' => ['no address']])['status']);
    same(422, $owner->send('PUT', '/admin/security/alerts', ['from' => 'high', 'emails' => array_map(static fn (int $n): string => "p$n@shop.test", range(1, 11))])['status']);
    same(['from' => 'high', 'emails' => ['a@shop.test'], 'mail_ready' => false], $owner->send('PUT', '/admin/security/alerts', ['from' => 'high', 'emails' => ['a@shop.test', 'a@shop.test']])['data']);
    $changes = $owner->send('GET', '/admin/audit?action=security.alerts')['data'][0]['changes'];
    same([['field' => 'From', 'from' => 'medium', 'to' => 'high'], ['field' => 'Emails', 'from' => 'guard@shop.test', 'to' => 'a@shop.test']], $changes);
});

test('without the tables nothing happens and nothing breaks', static function () use ($owner): void {
    Db::pdo()->exec('RENAME TABLE audit_seals TO audit_seals_away');
    Security::flush();
    try {
        Incidents::report('guessing', 'x', 'high', 'Nobody hears this');
        same(0, Db::value("SELECT COUNT(*) FROM security_incidents WHERE title = 'Nobody hears this'"));
        $answer = $owner->send('GET', '/admin/security/overview');
        same([409, true], [$answer['status'], str_contains($answer['error']['message'], 'migrate')]);
        same(200, $owner->send('GET', '/admin/staff')['status']);
        same('none', $owner->send('GET', '/admin/audit')['meta']['seal']['state']);
        same(200, $owner->send('GET', '/admin/me')['status']);
    } finally {
        Db::pdo()->exec('RENAME TABLE audit_seals_away TO audit_seals');
        Security::flush();
    }
});
