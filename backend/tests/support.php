<?php
declare(strict_types=1);

use Gimt\Console\Migrator;
use Gimt\Core\ApiException;
use Gimt\Core\App;
use Gimt\Core\Config;
use Gimt\Core\Cookies;
use Gimt\Core\Db;
use Gimt\Core\Later;
use Gimt\Core\FileCache;
use Gimt\Core\Request;

final class TestRun
{
    public static int $passed = 0;
    public static int $failed = 0;
}

/**
 * Empties every table. Tables are rebuilt only when their SQL has changed: dropping and creating all of them
 * on each run is slow and has crashed a shared MariaDB.
 */
function prepareTables(): void
{
    $files = [Config::root('database/schema.sql'), ...glob(Config::root('database/modules/*.sql'))];
    $schema = hash('sha256', implode('', array_map('file_get_contents', $files)));
    $tables = Db::column("SELECT table_name FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'");
    if (!in_array('test_schema', $tables, true) || Db::value('SELECT hash FROM test_schema') !== $schema) {
        Migrator::run(fresh: true);
        Db::pdo()->exec('CREATE TABLE test_schema (hash CHAR(64) PRIMARY KEY)');
        Db::insert('test_schema', ['hash' => $schema]);
        return;
    }
    Db::pdo()->exec('SET FOREIGN_KEY_CHECKS = 0');
    foreach (array_diff($tables, ['test_schema']) as $table) {
        Db::pdo()->exec("DELETE FROM `$table`");
    }
    Db::pdo()->exec('SET FOREIGN_KEY_CHECKS = 1');
    FileCache::flush();
}

/** Runs one test and prints its result. */
function test(string $name, callable $body): void
{
    try {
        $body();
        TestRun::$passed++;
        echo "  ok    $name\n";
    } catch (Throwable $e) {
        TestRun::$failed++;
        echo "  FAIL  $name\n        {$e->getMessage()}\n        ", basename($e->getFile()), ':', $e->getLine(), "\n";
    }
}

function same(mixed $expected, mixed $actual, string $what = ''): void
{
    if ($expected !== $actual) {
        $show = static fn (mixed $v): string => mb_strimwidth(var_export($v, true), 0, 600, '…');
        throw new RuntimeException(($what === '' ? '' : "$what: ") . 'expected ' . $show($expected) . ', got ' . $show($actual));
    }
}

function check(bool $condition, string $what): void
{
    if (!$condition) {
        throw new RuntimeException($what);
    }
}

/** The body must throw ApiException with this code; returns it. */
function throws(string $code, callable $body): ApiException
{
    try {
        $body();
    } catch (ApiException $e) {
        same($code, $e->errorCode, 'error code');
        return $e;
    }
    throw new RuntimeException("expected $code, nothing was thrown");
}

/** A browser: keeps cookies and sends requests through the whole app without a web server. */
final class Browser
{
    /** @var array<string, string> */
    public array $cookies = [];
    /** Browsers send the cookies of the panel only to the addresses of the panel. */
    private const OF_THE_PANEL = ['gimt_admin', 'gimt_admin_browser', 'gimt_admin_device'];

    public function __construct(private readonly string $ip = '203.0.113.5')
    {
    }

    /** @return array{status: int, data: mixed, meta: mixed, error: mixed, response: Gimt\Core\Response} */
    public function send(string $method, string $path, ?array $body = null, array $headers = []): array
    {
        parse_str((string) parse_url($path, PHP_URL_QUERY), $query);
        $request = new Request(
            $method,
            (str_starts_with($path, '/feeds/') ? '' : '/api/v1') . strtok($path, '?'),
            $query,
            null,
            array_change_key_case($headers + ['x-gimt-client' => 'web', 'user-agent' => 'tests']),
            str_starts_with($path, '/admin') ? $this->cookies : array_diff_key($this->cookies, array_flip(self::OF_THE_PANEL)),
            [],
            $body === null ? '' : json_encode($body, JSON_THROW_ON_ERROR),
            $this->ip,
        );
        Cookies::clear();
        $response = App::handle($request);
        Later::run();
        foreach (['gimt_session', 'gimt_cart', ...self::OF_THE_PANEL] as $name) {
            $value = Cookies::queued($name);
            if ($value === '') {
                unset($this->cookies[$name]);
            } elseif ($value !== null) {
                $this->cookies[$name] = $value;
            }
        }
        $json = json_decode($response->content(), true) ?? [];
        return ['status' => $response->status, 'data' => $json['data'] ?? null, 'meta' => $json['meta'] ?? null, 'error' => $json['error'] ?? null, 'response' => $response];
    }
}

/** A product in a throw-away category; returns its id. */
function makeProduct(array $values = []): int
{
    static $n = 0;
    $n++;
    $category = Db::value("SELECT id FROM categories WHERE slug = 'test-category'") ?? Db::insert('categories', ['name' => 'Test category', 'slug' => 'test-category']);
    return Db::insert('products', $values + [
        'sku' => "TEST-$n", 'name' => "Test product $n", 'slug' => "test-product-$n", 'category_id' => $category, 'mrp' => '100.00', 'price' => '80.00', 'stock_qty' => 10, 'low_stock_threshold' => 3,
    ]);
}
