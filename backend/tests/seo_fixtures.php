<?php
declare(strict_types=1);

require_once __DIR__ . '/integrations_fixtures.php';

use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Core\FileCache;
use Gimt\Support\Integrations;

/** Environment for this test and for the processes it starts. @param array<string, string> $values */
function setEnvironment(array $values): void
{
    foreach ($values as $name => $value) {
        putenv("$name=$value");
    }
    Config::load(Config::root());
}

/** Search Console and Chrome report, played by seo_google_stub.php, connected for a shop at https://www.gimt.example. */
final class GoogleStub
{
    public readonly string $log;

    public function __construct()
    {
        // A throw-away key pair, made for this run only.
        $options = ['private_key_bits' => 2048, 'private_key_type' => OPENSSL_KEYTYPE_RSA] + (PHP_OS_FAMILY === 'Windows' ? ['config' => dirname(PHP_BINARY) . '/extras/ssl/openssl.cnf'] : []);
        $pair = openssl_pkey_new($options);
        openssl_pkey_export($pair, $privateKey, null, $options);
        file_put_contents(Config::storage('public.pem'), openssl_pkey_get_details($pair)['key']);
        $this->log = Config::storage('google.log');
        $port = startStub(static fn (int $port): array => ['-S', "127.0.0.1:$port", __DIR__ . '/seo_google_stub.php'], ['STUB_LOG' => $this->log, 'STUB_KEY' => Config::storage('public.pem')]);
        setEnvironment(['GOOGLE_API' => "http://127.0.0.1:$port", 'APP_URL' => 'https://www.gimt.example']);
        Integrations::save('google', ['site' => 'sc-domain:gimt.example', 'client_email' => 'reader@test.iam.gserviceaccount.com', 'project_id' => 'p', 'private_key_id' => 'k'], ['private_key' => $privateKey, 'pagespeed_key' => 'AIzaTestTestTestTestTest1234']);
    }

    /** What Google knows: 'search', 'pages', 'crux', 'history'. */
    public function knows(string $name, array $data): void
    {
        file_put_contents("$this->log.$name", json_encode($data));
    }

    /** An error for every request; '' = none. */
    public function mode(string $mode): void
    {
        file_put_contents("$this->log.mode", $mode);
        FileCache::flush('google');
    }

    /** @return list<array> bodies of the requests to this path */
    public function asked(string $path): array
    {
        $lines = array_map(static fn (string $line): array => json_decode($line, true), is_file($this->log) ? file($this->log) : []);
        return array_values(array_column(array_filter($lines, static fn (array $line): bool => str_contains($line['path'], $path)), 'body'));
    }
}

/**
 * Sends a request twice at the same moment. Every row takes a second to be written, so both have looked what is there
 * before one of them is done.
 *
 * @return list<array{status: int, data: mixed, error: ?string}>
 */
function sendTwiceAtOnce(Browser $browser, array $request, string $table): array
{
    Db::pdo()->exec("CREATE TRIGGER slow_writing BEFORE INSERT ON $table FOR EACH ROW SET @slept = SLEEP(1)");
    $job = base64_encode(json_encode(['at' => microtime(true) + 2.5, 'cookies' => $browser->cookies, 'request' => $request]));
    $running = [];
    foreach ([1, 2] as $_) {
        $process = proc_open([PHP_BINARY, __DIR__ . '/commerce_worker.php', $job], [1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes);
        $running[] = [$process, $pipes];
    }
    $answers = array_map(static function (array $entry): array {
        [$process, $pipes] = $entry;
        [$output, $errors] = [stream_get_contents($pipes[1]), stream_get_contents($pipes[2])];
        proc_close($process);
        return json_decode($output, true) ?? throw new RuntimeException("worker failed: $output $errors");
    }, $running);
    Db::pdo()->exec('DROP TRIGGER slow_writing');
    return $answers;
}
