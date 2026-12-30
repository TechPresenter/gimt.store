<?php
declare(strict_types=1);

require_once __DIR__ . '/integrations_fixtures.php';

use Gimt\Core\App;
use Gimt\Core\Config;
use Gimt\Core\Cookies;
use Gimt\Core\Crypto;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Security\Policy;
use Gimt\Security\Totp;
use Gimt\Support\Auth;

const PASSWORD = 'correct horse 9 battery';
const CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36';

/** A staff account that can sign in with PASSWORD. @return array{id: int, name: string, email: string} */
function member(string $role = 'manager', array $values = []): array
{
    static $n = 0;
    static $hash = null;
    $n++;
    $hash ??= Auth::hash(PASSWORD);
    $member = $values + ['name' => ucfirst($role) . " Person $n", 'email' => "person-$n@safe.test"];
    return ['id' => Db::insert('users', $member + ['password_hash' => $hash, 'role' => $role])] + $member;
}

/** The answer of POST /admin/login. */
function login(Browser $browser, array $member, string $password = PASSWORD): array
{
    return $browser->send('POST', '/admin/login', ['email' => $member['email'], 'password' => $password], ['user-agent' => CHROME]);
}

/** A browser that has signed in, password only. */
function signedIn(array $member, string $ip = '203.0.113.5'): Browser
{
    $browser = new Browser($ip);
    same(200, ($answer = login($browser, $member))['status'], json_encode($answer['error']));
    check(isset($browser->cookies['gimt_admin']), 'no session');
    return $browser;
}

function policy(array $values): void
{
    Policy::save($values);
}

/** Switches the authenticator app on without the panel. @return string its secret */
function giveApp(int $userId): string
{
    $secret = Totp::newSecret();
    Db::exec(
        'INSERT INTO staff_security (user_id, totp_secret, totp_since) VALUES (?, ?, NOW()) ON DUPLICATE KEY UPDATE totp_secret = VALUES(totp_secret), totp_since = NOW(), totp_last_step = NULL',
        [$userId, Crypto::encrypt($secret, "totp:$userId")],
    );
    return $secret;
}

/** A code that was not used yet, whatever the clock says. */
function appCode(int $userId, string $secret): string
{
    Db::exec('UPDATE staff_security SET totp_last_step = NULL WHERE user_id = ?', [$userId]);
    return Totp::code($secret, Totp::step(time()));
}

/** A code that is wrong now and in the next minutes. */
function wrongCode(string $secret): string
{
    $now = Totp::step(time());
    $right = array_map(static fn (int $step): string => Totp::code($secret, $step), range($now - 2, $now + 4));
    for ($n = 0; in_array($code = sprintf('%06d', $n), $right, true); $n++);
    return $code;
}

/** Result and reason of the newest entries in the history of sign-ins. @return list<string> newest first */
function lastSignIns(int $count = 1): array
{
    return array_map(static fn (array $row): string => $row['result'] . ($row['reason'] === null ? '' : ": {$row['reason']}"), Db::all("SELECT result, reason FROM sign_ins ORDER BY id DESC LIMIT $count"));
}

/** Open incidents as "kind severity times". @return list<string> */
function incidents(): array
{
    return array_map(static fn (array $row): string => "{$row['kind']} {$row['severity']} {$row['times']}", Db::all("SELECT kind, severity, times FROM security_incidents WHERE state = 'open' ORDER BY id"));
}

/** A request with a file, as a browser sends a form. */
function upload(Browser $browser, string $path, string $file): array
{
    Cookies::clear();
    $response = App::handle(new Request('POST', "/api/v1$path", [], [], ['x-gimt-client' => 'web', 'user-agent' => 'tests'], $browser->cookies, [
        'file' => ['name' => basename($file), 'type' => '', 'tmp_name' => $file, 'error' => UPLOAD_ERR_OK, 'size' => filesize($file)],
    ], '', '203.0.113.5'));
    $json = json_decode($response->content(), true);
    return ['status' => $response->status, 'data' => $json['data'] ?? null, 'error' => $json['error'] ?? null];
}

/** Sends the requests at the same moment, each from its own process. @param list<array{cookies: array, request: array}> $jobs */
function atOnce(array $jobs): array
{
    $at = microtime(true) + 1.5;
    $running = array_map(static function (array $job) use ($at): array {
        $process = proc_open([PHP_BINARY, __DIR__ . '/commerce_worker.php', base64_encode(json_encode(['at' => $at] + $job))], [1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes);
        return [$process, $pipes];
    }, $jobs);
    return array_map(static function (array $entry): array {
        [$process, $pipes] = $entry;
        [$output, $errors] = [stream_get_contents($pipes[1]), stream_get_contents($pipes[2])];
        proc_close($process);
        return json_decode($output, true) ?? throw new RuntimeException("worker failed: $output $errors");
    }, $running);
}

/** Connects a mail server that only writes down what it is told. @return array{callable(array): mixed, callable(): string} sets how it behaves and forgets what it heard; what it heard */
function mailServer(array $owner): array
{
    $folder = Config::storage('smtp');
    @mkdir($folder, 0775, true);
    file_put_contents("$folder/server.pem", '');
    $behave = static fn (array $behaviour): int => file_put_contents("$folder/behaviour.json", json_encode((object) $behaviour)) + file_put_contents("$folder/heard.log", '');
    $behave([]);
    $port = startStub(static fn (int $port): array => [__DIR__ . '/integrations_smtp_stub.php', (string) $port, $folder]);
    same(200, signedIn($owner)->send('PUT', '/admin/settings/email', ['provider' => 'custom', 'host' => '127.0.0.1', 'port' => $port, 'encryption' => 'none', 'user' => 'shop@safe.test', 'pass' => 'right', 'from' => 'shop@safe.test', 'from_name' => 'Shop', 'reply_to' => 'shop@safe.test', 'is_active' => true])['status']);
    return [$behave, static fn (): string => file_get_contents("$folder/heard.log")];
}
