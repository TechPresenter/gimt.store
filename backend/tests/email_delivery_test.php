<?php
declare(strict_types=1);

require_once __DIR__ . '/email_fixtures.php';
require_once __DIR__ . '/integrations_fixtures.php';

use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Email\Campaigns;
use Gimt\Email\Engine;
use Gimt\Email\People;
use Gimt\Email\Rules;
use Gimt\Support\Integrations;
use Gimt\Support\Mailer;

/** The studio through a real SMTP conversation with a local stand-in for the mail server. */
$folder = Config::storage('smtp-studio');
@mkdir($folder, 0775, true);
$behave = static function (array $behaviour) use ($folder): void {
    file_put_contents("$folder/behaviour.json", json_encode((object) $behaviour));
    file_put_contents("$folder/heard.log", '');
};
/** @return list<string> the messages of DATA, as sent */
$messages = static function () use ($folder): array {
    preg_match_all('/^plain DATA\n(.*?)^plain \.\n/ms', file_get_contents("$folder/heard.log"), $m);
    return array_map(static fn (string $text): string => preg_replace('/^plain ?/m', '', $text), $m[1]);
};
$behave([]);
$port = startStub(static fn (int $port): array => [__DIR__ . '/integrations_smtp_stub.php', (string) $port, $folder]);
shop();
$connect = static fn () => Integrations::save('smtp', ['host' => '127.0.0.1', 'port' => $port, 'encryption' => 'none', 'user' => 'u', 'from' => 'shop@gimt.test', 'from_name' => 'Shop', 'reply_to' => 'help@gimt.test'], ['pass' => 'right']);

test('a campaign mail arrives with text and HTML, reply address and one-click unsubscribe', static function () use ($connect, $behave, $messages): void {
    studio();
    $connect();
    Db::exec('UPDATE users SET marketing_opt_in = 0');
    $user = customer(['name' => 'Gita Sen']);
    $id = Db::insert('email_campaigns', ['name' => 'News', 'design' => letter('Hello {{first_name}} ₹'), 'rules' => Rules::EVERYBODY, 'per_minute' => 60]);
    Campaigns::schedule($id, null);
    Engine::run();
    Mailer::queue('order@mail.test', null, ['subject' => 'Your order', 'html' => '<p>Order</p>']);
    $behave([]);
    same(['sent' => 2, 'failed' => 0], Mailer::sendQueued());
    [$first, $second] = $messages();
    check(str_contains($first, 'Subject: Your order') && !str_contains($first, 'List-Unsubscribe'), 'service mail goes first and has no unsubscribe header');
    [$headers, $body] = explode("\n\n", $second, 2);
    foreach (['Reply-To: help@gimt.test', 'From: "Shop" <shop@gimt.test>', "To: \"Gita Sen\" <{$user['email']}>", 'List-Unsubscribe-Post: List-Unsubscribe=One-Click', 'multipart/alternative'] as $line) {
        check(str_contains($headers, $line), "$line is missing in\n$headers");
    }
    check(preg_match('#^List-Unsubscribe: <http://localhost:3100/api/v1/webhooks/unsubscribe/\d+-[0-9a-f]{32}>$#m', $headers) === 1, $headers);
    preg_match_all('/Content-Type: (text\/\w+).*?\n\n(.*?)\n--/s', $body, $parts);
    same(['text/plain', 'text/html'], $parts[1]);
    [$text, $html] = array_map(base64_decode(...), $parts[2]);
    check(str_contains($text, 'our offers (http://localhost:3100/api/v1/email/c/'), $text);
    check(str_contains($html, 'Preview') && str_contains($html, '/api/v1/email/o/'), 'the HTML part');
    check(Db::value('SELECT sent_at FROM email_sends') !== null, 'counted as delivered');
    // The stored copy cannot be used to unsubscribe somebody.
    check(!preg_match('/unsubscribe\?token=\d+-/', Db::value("SELECT CONCAT(html, text) FROM email_outbox WHERE is_marketing = 1")), 'token removed');
});

test('refused addresses count against the person and never bother the team', static function () use ($connect, $behave): void {
    studio();
    $connect();
    Db::exec('UPDATE users SET marketing_opt_in = 0');
    $user = customer();
    $behave(['refuse_recipient' => true]);
    for ($i = 1; $i <= 3; $i++) {
        $id = Db::insert('email_campaigns', ['name' => "News $i", 'design' => letter(), 'rules' => Rules::EVERYBODY, 'per_minute' => 60]);
        Campaigns::schedule($id, null);
        Engine::run();
        Db::exec("UPDATE email_outbox SET attempts = 5, next_at = NOW() WHERE status = 'queued'");
        same(['sent' => 0, 'failed' => 1], Mailer::sendQueued());
    }
    same([3, 0], [Db::value('SELECT failures FROM email_people WHERE email = ?', [$user['email']]), Db::value('SELECT COUNT(*) FROM notifications')]);
    check(People::refusal($user['email']) !== null, 'no more offers');
    $id = Db::insert('email_campaigns', ['name' => 'News 4', 'design' => letter(), 'rules' => Rules::EVERYBODY, 'per_minute' => 60]);
    throws('validation_failed', static fn () => Campaigns::schedule($id, null));
});

test('while the mail server is down nothing is lost or counted as failed', static function () use ($connect, $behave): void {
    studio();
    $connect();
    Db::exec('UPDATE users SET marketing_opt_in = 0');
    customer();
    Integrations::save('smtp', ['host' => '127.0.0.1', 'port' => 1, 'encryption' => 'none', 'user' => 'u', 'from' => 'shop@gimt.test'], ['pass' => 'right']);
    $id = Db::insert('email_campaigns', ['name' => 'News', 'design' => letter(), 'rules' => Rules::EVERYBODY, 'per_minute' => 60]);
    Campaigns::schedule($id, null);
    Engine::run();
    Mailer::sendQueued();
    same(['queued', 0], array_values(Db::one('SELECT status, attempts FROM email_outbox')));
    $connect();
    $behave([]);
    same(['sent' => 1, 'failed' => 0], Mailer::sendQueued());
    Integrations::remove('smtp');
});
