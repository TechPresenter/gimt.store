<?php
declare(strict_types=1);

require_once __DIR__ . '/integrations_fixtures.php';

use Gimt\Core\Config;
use Gimt\Core\Crypto;
use Gimt\Core\Db;
use Gimt\Security\Backups;
use Gimt\Security\Checks;
use Gimt\Security\CodeBaseline;
use Gimt\Security\VirusScan;
use Gimt\Support\Auth;
use Gimt\Support\Uploads;

const OWN_PASSWORD = 'Correct horse 42';
$owner = signIn('super_admin', values: ['password_hash' => Auth::hash(OWN_PASSWORD), 'last_login_at' => date('Y-m-d H:i:s')]);
/** @return array{string, string} state and text of one check, after all have run */
$result = static function (string $name) use ($owner): array {
    $check = array_column($owner->send('POST', '/admin/security/checks')['data']['checks']['items'], null, 'key')[$name];
    return [$check['state'], $check['text']];
};
$incidents = static fn (string $topic): array => Db::column("SELECT state FROM security_incidents WHERE kind = 'check_failed' AND topic = ? ORDER BY id", [$topic]);

test('before the first run the list is empty, afterwards every check has a result', static function () use ($owner): void {
    same(['ran_at' => null, 'items' => []], $owner->send('GET', '/admin/security/overview')['data']['checks']);
    $checks = $owner->send('POST', '/admin/security/checks')['data']['checks'];
    same(count((new ReflectionClassConstant(Checks::class, 'ALL'))->getValue()), count($checks['items']));
    check($checks['ran_at'] !== null, 'the time');
    foreach ($checks['items'] as $item) {
        check(!str_contains($item['text'], 'could not be done'), $item['key']);
        check(mb_strlen($item['text']) > 20 && $item['title'] !== '', $item['key']);
    }
    $states = array_column($checks['items'], 'state', 'key');
    same(['failed', 'failed', 'ok', 'ok', 'ok', 'ok', 'look'], [$states['two_factor'], $states['backup'], $states['public'], $states['uploads'], $states['app_key'], $states['php'], $states['production']]);
    same(false, Checks::runDaily(), 'once a day is enough');
});

test('people: second step, forgotten and demo accounts', static function () use ($owner, $result): void {
    Db::insert('staff_security', ['user_id' => userOf($owner), 'totp_since' => date('Y-m-d H:i:s')]);
    same('ok', $result('two_factor')[0]);
    signIn('support', values: ['name' => 'Old Hand', 'created_at' => '2025-01-01 00:00:00', 'last_login_at' => '2025-02-01 00:00:00', 'is_demo' => 1]);
    [$state, $text] = $result('two_factor');
    check($state === 'look' && str_contains($text, 'Old Hand'), $text);
    [$state, $text] = $result('staff');
    check($state === 'look' && str_contains($text, 'Old Hand'), $text);
    same('look', $result('demo')[0], 'on a test computer');
    Config::override(['app.url' => 'https://shop.example']);
    same('failed', $result('demo')[0], 'on a public server');
    Config::override(['app.url' => 'http://localhost:3100']);
    Db::exec("UPDATE users SET status = 'blocked' WHERE name = 'Old Hand'");
    same(['ok', 'ok'], [$result('staff')[0], $result('demo')[0]]);
});

test('server code: accepted with the password, then every difference shows', static function () use ($owner, $result, $incidents): void {
    same('look', $result('code')[0]);
    same(422, $owner->send('POST', '/admin/security/checks/accept-code', ['password' => 'wrong'])['status']);
    $items = array_column($owner->send('POST', '/admin/security/checks/accept-code', ['password' => OWN_PASSWORD])['data']['checks']['items'], null, 'key');
    same('ok', $items['code']['state'], $items['code']['text']);

    $accepted = json_decode(Db::value("SELECT accepted FROM security_checks WHERE name = 'code'"), true);
    $files = json_decode($accepted['files'], true);
    check(isset($files['public/index.php'], $files['src/Security/Checks.php'], $files['bin/console.php'], $files['routes/core.php'], $files['config/config.php']) && !isset($files['.env']), 'what is covered');
    $store = static function (array $files, bool $isSigned) use ($accepted): void {
        $list = json_encode($files, JSON_UNESCAPED_SLASHES);
        $seal = $isSigned ? hash_hmac('sha256', $accepted['at'] . $list, Crypto::derive('code-baseline')) : $accepted['seal'];
        Db::update('security_checks', ['accepted' => json_encode(['at' => $accepted['at'], 'files' => $list, 'seal' => $seal])], ['name' => 'code']);
    };
    // Another content, a file that is new since then, and one that is gone.
    $other = ['src/Core/App.php' => 'x', 'src/Gone.php' => 'x'] + $files;
    unset($other['bin/console.php']);
    $store($other, true);
    same(['bin/console.php', 'src/Core/App.php', 'src/Gone.php'], CodeBaseline::compare()['changed']);
    [$state, $text] = $result('code');
    check($state === 'failed' && str_contains($text, '3 files are different'), $text);
    same(['open'], $incidents('code'));
    $store($files, false);
    $store(['src/Core/App.php' => 'x'] + $files, false);
    check(CodeBaseline::compare()['is_forged'], 'a list without the right seal');
    $store($files, true);
    same('ok', $result('code')[0]);
    same(['resolved'], $incidents('code'), 'a check that is right again closes its incident');
});

test('a web root elsewhere is looked at like the usual one', static function () use ($result): void {
    [$usual, $web] = [Config::str('paths.public'), Config::storage('public_html')];
    mkdir("$web/media", 0775, true);
    foreach (['index.php', '.htaccess', 'robots.txt', 'media/.htaccess'] as $name) {
        copy("$usual/$name", "$web/$name");
    }
    $files = (new ReflectionMethod(CodeBaseline::class, 'files'))->invoke(null);
    Config::override(['paths.public' => $web]);
    unset($files['public/router.php']); // stays at home, see tools/package-backend.mjs
    same($files, (new ReflectionMethod(CodeBaseline::class, 'files'))->invoke(null), 'the same names');
    same('ok', $result('public')[0]);
    file_put_contents("$web/backup.sql", 'x');
    [$state, $text] = $result('public');
    check($state === 'failed' && str_contains($text, 'backup.sql'), $text);
    Config::override(['paths.public' => $usual]);
    same('ok', $result('public')[0]);
});

test('a secret of the frontend that could be guessed is a failure on a public server', static function () use ($result): void {
    Config::override(['app.env' => 'production', 'app.url' => 'https://shop.example', 'app.proxy_secret' => str_repeat('s', 32)]);
    same('ok', $result('production')[0]);
    Config::override(['app.proxy_secret' => 'short']);
    [$state, $text] = $result('production');
    Config::override(['app.env' => 'local', 'app.url' => 'http://localhost:3100', 'app.proxy_secret' => '']);
    check($state === 'failed' && str_contains($text, 'PROXY_SECRET') && !str_contains($text, 'short.'), $text);
});

test('uploads: programs and pictures that carry scripts are found', static function () use ($result): void {
    foreach (['shell.php' => '<?php', 'pages/.htaccess' => 'AddType', 'photo.jpg.phtml' => 'x', 'logo.svg' => '<svg><script>alert(1)</script></svg>'] as $name => $content) {
        $path = Config::media($name);
        is_dir(dirname($path)) || mkdir(dirname($path), 0775, true);
        file_put_contents($path, $content);
        [$state, $text] = $result('uploads');
        check($state === 'failed' && str_contains($text, basename($name)), "$name: $text");
        unlink($path);
    }
    file_put_contents(Config::media('good.svg'), '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0"/></svg>');
    file_put_contents(Config::media('.htaccess'), 'x');
    same('ok', $result('uploads')[0]);
});

test('backup and cron: old ones are a failure, and cron is looked at every time', static function () use ($owner, $result): void {
    $id = Backups::make('person');
    same('ok', $result('backup')[0]);
    Db::exec('UPDATE backups SET created_at = NOW() - INTERVAL 3 DAY');
    same('failed', $result('backup')[0]);
    Backups::saveSchedule(0, 5);
    same('look', $result('backup')[0]);
    unlink(Backups::path(Db::one('SELECT * FROM backups WHERE id = ?', [$id])));
    check(str_contains($result('backup')[1], 'gone'), 'the file is missing');
    Backups::saveSchedule(1, 5);

    $cron = static fn (): string => array_column($owner->send('GET', '/admin/security/overview')['data']['checks']['items'], 'state', 'key')['cron'];
    same([null, 'failed'], [Checks::cronAt(), $cron()]);
    $file = Config::storage('cache/cron-' . Config::str('db.name') . '.lock');
    touch($file);
    same('ok', $cron());
    touch($file, time() - 3600);
    same('failed', $cron());
    unlink($file);
});

test('the overview counts sign-ins of the last days, refused tries of a closed account not as failed ones', static function () use ($owner): void {
    foreach (['ok' => '1 HOUR', 'failed' => '2 HOUR', 'blocked' => '3 DAY'] as $kind => $ago) {
        Db::exec("INSERT INTO sign_ins (email, result, created_at) VALUES ('x@ops.test', '$kind', NOW() - INTERVAL $ago)");
    }
    Db::insert('address_rules', ['type' => 'block', 'address' => '1.1.1.1', 'first_ip' => 'x', 'last_ip' => 'x']);
    Db::insert('address_rules', ['type' => 'block', 'address' => '1.1.1.2', 'first_ip' => 'x', 'last_ip' => 'x', 'expires_at' => '2025-01-01 00:00:00']);
    $data = $owner->send('GET', '/admin/security/overview')['data'];
    same([1, 1, 14, date('Y-m-d')], [$data['failed_24h'], $data['blocked_addresses'], count($data['days']), $data['days'][13]['date']]);
    same([1, 1], [array_sum(array_column($data['days'], 'signed_in')), array_sum(array_column($data['days'], 'failed'))]);
});

test('the virus scanner refuses infected files, and all files while it does not answer', static function () use ($owner): void {
    $log = Config::storage('scanned.txt');
    $upload = static function (string $content): array {
        $path = tempnam(Config::storage(), 'up');
        file_put_contents($path, $content);
        return ['name' => 'list.csv', 'type' => 'text/csv', 'tmp_name' => $path, 'error' => UPLOAD_ERR_OK, 'size' => strlen($content)];
    };
    $refused = static fn (string $content): string => throws('validation_failed', static fn () => Uploads::checked($upload($content), 5))->fields['file'];
    $state = static fn (): string => array_column($owner->send('GET', '/admin/security/connections')['data'], 'state', 'key')['virus_scanner'];

    Uploads::checked($upload('EICAR'), 5);
    same('off', $state(), 'without CLAMAV everything is as before');
    $port = startStub(static fn (int $port): array => [__DIR__ . '/security_scanner_stub.php', (string) $port, $log]);
    Config::override(['clamav.address' => "tcp://127.0.0.1:$port"]);
    same('on', $state());
    foreach ([1, 65_536, 65_537, 150_000] as $size) {
        Uploads::checked($upload(str_repeat('a', $size)), 5);
    }
    same(['1', '65536', '65537', '150000'], file($log, FILE_IGNORE_NEW_LINES));
    check(str_contains($refused(str_repeat('b', 100_000) . 'EICAR'), 'virus'), 'infected');
    same('Win.Test.EICAR_HDB-1', Db::value("SELECT topic FROM security_incidents WHERE kind = 'virus'"));
    check(str_contains($refused(str_repeat('c', 4_000_000)), 'larger than the virus scanner allows'), 'over the limit of clamd');
    Config::override(['clamav.address' => 'tcp://127.0.0.1:1']);
    check(str_contains($refused('clean'), 'does not answer'), 'no way around it');
    same(['problem', 1], [$state(), Db::value("SELECT COUNT(*) FROM security_incidents WHERE kind = 'scanner_failed'")]);
    check(VirusScan::problem() !== null, 'and it says why');
    Config::override(['clamav.address' => '']);
});

test('connections say what works, Cloudflare from the visit itself', static function () use ($owner): void {
    $states = static fn (array $headers = []): array => array_column($owner->send('GET', '/admin/security/connections', null, $headers)['data'], 'state', 'key');
    same(['email' => 'off', 'whatsapp' => 'off', 'https' => 'off', 'cloudflare' => 'off', 'virus_scanner' => 'off'], $states());
    same('on', $states(['cf-ray' => '8a-DEL', 'cf-connecting-ip' => '203.0.113.5'])['cloudflare']);
    same('problem', $states(['cf-ray' => '8a-DEL', 'cf-connecting-ip' => '198.51.100.7'])['cloudflare']);
    Config::override(['mail.driver' => 'smtp', 'smtp.host' => 'mail.shop.test', 'app.url' => 'https://shop.example']);
    Gimt\Support\Integrations::flush();
    same(['on', 'on'], [$states()['email'], $states()['https']]);
});
