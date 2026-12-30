<?php
declare(strict_types=1);

require_once __DIR__ . '/admin_ops_fixtures.php';

use Gimt\Core\Config;
use Gimt\Core\Db;

/** Starts a PHP program that listens on a free port and stops it when the test file is done. Returns the port. */
function startStub(callable $command, array $environment = []): int
{
    $socket = stream_socket_server('tcp://127.0.0.1:0');
    $port = (int) substr(strrchr(stream_socket_get_name($socket, false), ':'), 1);
    fclose($socket);
    $output = Config::storage("stub-$port.out");
    $process = proc_open([PHP_BINARY, ...$command($port)], [1 => ['file', $output, 'w'], 2 => ['file', $output, 'a']], $pipes, null, $environment + getenv());
    register_shutdown_function(static function () use ($process): void {
        proc_terminate($process);
        proc_close($process);
    });
    for ($i = 0; $i < 50 && !($probe = @fsockopen('127.0.0.1', $port, $code, $text, 0.1)); $i++) {
        usleep(100_000);
    }
    fclose($probe);
    return $port;
}

/** Everything the shop has written down: logs, audit, tables that are not meant to hold keys. */
function writtenDown(): string
{
    $text = implode('', array_map(file_get_contents(...), glob(Config::storage('logs/*.log'))));
    foreach (['audit_logs', 'notifications', 'whatsapp_outbox', 'integrations', 'payment_webhooks', 'email_outbox'] as $table) {
        $text .= json_encode(Db::all("SELECT * FROM $table"));
    }
    return $text;
}

/**
 * Compiles answers of the API as constants typed with their interfaces in admin.ts: tsc reports missing, extra and wrongly typed fields.
 * @param list<array{0: string, 1: array, 2?: string}> $answers type, answer and, where it is not the usual one, the type of meta; a type that ends in "[]" is a list that must not be empty
 */
function matchesTypes(array $answers): void
{
    $frontend = strtr(dirname(__DIR__, 2), '\\', '/') . '/frontend';
    $code = "import type { PageMeta } from '$frontend/src/types/api';\nimport type * as A from '$frontend/src/types/admin';\n";
    foreach ($answers as $n => $entry) {
        [$type, $answer] = $entry;
        check($answer['status'] < 300, "$type: {$answer['status']} " . json_encode($answer['error']));
        check(!str_ends_with($type, '[]') || $answer['data'] !== [], "$type has rows to compare");
        $meta = $entry[2] ?? (str_contains($answer['response']->content(), '"per_page"') ? 'PageMeta' : 'Record<string, never>');
        $code .= "export const r$n: { data: A.$type; meta: $meta } = {$answer['response']->content()};\n";
    }
    $file = Config::storage('contract.ts');
    file_put_contents($file, $code);
    exec('node ' . escapeshellarg("$frontend/node_modules/typescript/bin/tsc") . ' --noEmit --strict --skipLibCheck --types "" --module esnext --moduleResolution bundler ' . escapeshellarg($file) . ' 2>&1', $output, $exit);
    check($exit === 0, "tsc:\n" . implode("\n", array_slice($output, 0, 30)));
}
