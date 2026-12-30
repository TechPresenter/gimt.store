<?php
declare(strict_types=1);

/**
 * php tests/run.php            all tests/*Test.php and tests/*_test.php
 * php tests/run.php Auth       files whose name contains "Auth"
 * php tests/run.php path/to/MyTest.php
 *
 * Uses its own database (gimtstore_test_core, or DB_NAME) and temporary storage and media folders.
 * The database is emptied for every file, so its name must contain "test". Several files run in
 * TEST_JOBS (default 3) processes at a time, each with its own database: gimtstore_test_core_1, _2, …
 */
$database = getenv('DB_NAME') ?: 'gimtstore_test_core';
if (!str_contains($database, 'test')) {
    exit("Refusing to run on database \"$database\": the name must contain \"test\".\n");
}
$filter = $argv[1] ?? '';
$files = is_file($filter) ? [$filter] : array_values(array_filter(
    preg_grep('/_?test\.php$/i', glob(__DIR__ . '/*.php')),
    static fn (string $file): bool => $filter === '' || stripos(basename($file), $filter) !== false,
));
if (count($files) > 1) {
    exit(runAll($files, $database));
}

$workspace = sys_get_temp_dir() . '/gimt-tests-' . $database;
foreach (['DB_NAME' => $database, 'APP_ENV' => 'local', 'APP_URL' => 'http://localhost:3100', 'APP_KEY' => str_repeat('ab', 32), 'STORAGE_DIR' => "$workspace/storage", 'MEDIA_DIR' => "$workspace/media",
    'MAIL_DRIVER' => 'log', 'SEARCH_DRIVER' => 'mysql', 'CASHFREE_APP_ID' => '', 'CASHFREE_SECRET_KEY' => '', 'PROXY_SECRET' => '', 'WEBHOOK_URL' => '', 'SHARED_HOSTING' => ''] as $key => $value) {
    putenv("$key=$value");
}

if (!is_dir("$workspace/storage")) {
    mkdir("$workspace/storage", 0775, true);
}
register_shutdown_function(static function () use ($workspace): void {
    $entries = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($workspace, FilesystemIterator::SKIP_DOTS), RecursiveIteratorIterator::CHILD_FIRST);
    foreach ($entries as $entry) {
        $entry->isDir() ? @rmdir($entry->getPathname()) : @unlink($entry->getPathname());
    }
    @rmdir($workspace);
});

require dirname(__DIR__) . '/src/bootstrap.php';
require __DIR__ . '/support.php';

$server = Gimt\Core\Db::connect('');
if (!$server->query('SHOW DATABASES LIKE ' . $server->quote($database))->fetchColumn()) {
    $server->exec("CREATE DATABASE `$database` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
}
prepareTables();

$started = microtime(true);
foreach ($files as $file) {
    echo basename($file, '.php'), "\n";
    require $file;
}
printf("\n%d passed, %d failed, %.1f s\n", TestRun::$passed, TestRun::$failed, microtime(true) - $started);
exit(TestRun::$failed === 0 && TestRun::$passed > 0 ? 0 : 1);

/** Runs each file in its own process and prints its output when it is done. Returns the exit code. */
function runAll(array $files, string $database): int
{
    // The slowest known files first, so that they do not run alone at the end.
    usort($files, static fn (string $a, string $b): int => preg_match('/concurrency|access|taxonomy|demo/', $b) <=> preg_match('/concurrency|access|taxonomy|demo/', $a));
    $started = microtime(true);
    $free = range(1, max(1, (int) (getenv('TEST_JOBS') ?: 3)));
    $jobs = [];
    $passed = $failed = 0;
    $broken = [];
    while ($files !== [] || $jobs !== []) {
        while ($files !== [] && $free !== []) {
            $slot = array_shift($free);
            $file = array_shift($files);
            $output = tmpfile();
            $process = proc_open([PHP_BINARY, __FILE__, $file], [['file', PHP_OS_FAMILY === 'Windows' ? 'NUL' : '/dev/null', 'r'], $output, $output], $pipes, null, ['DB_NAME' => "{$database}_$slot"] + getenv());
            $jobs[] = [$slot, $file, $process, $output];
        }
        foreach ($jobs as $key => [$slot, $file, $process, $output]) {
            $status = proc_get_status($process);
            if ($status['running']) {
                continue;
            }
            rewind($output);
            $text = trim((string) stream_get_contents($output));
            echo $text, "\n\n";
            $counts = preg_match('/(\d+) passed, (\d+) failed, [\d.]+ s$/', $text, $m) === 1 ? [(int) $m[1], (int) $m[2]] : [0, 0];
            $passed += $counts[0];
            $failed += $counts[1];
            if ($status['exitcode'] !== 0) {
                $broken[] = basename($file);
            }
            proc_close($process);
            unset($jobs[$key]);
            $free[] = $slot;
        }
        usleep(50_000);
    }
    printf("ALL: %d passed, %d failed, %.0f s%s\n", $passed, $failed, microtime(true) - $started, $broken === [] ? '' : ' - look at ' . implode(', ', $broken));
    return $broken === [] ? 0 : 1;
}
