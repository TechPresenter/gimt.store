<?php
declare(strict_types=1);

require_once __DIR__ . '/integrations_fixtures.php';

use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Support\Settings;

$owner = signIn('super_admin');

/** Runs the sample script in its own process. @return array{int, string} exit code and output */
function sample(string $database, string $api): array
{
    $process = proc_open([PHP_BINARY, __DIR__ . '/clarity_sample.php'], [1 => ['pipe', 'w'], 2 => ['redirect', 1]], $pipes, null, ['DB_NAME' => $database, 'CLARITY_API' => $api] + getenv());
    $output = stream_get_contents($pipes[1]);
    return [proc_close($process), $output];
}

test('the sample fills test databases only, and always in the same way', static function (): void {
    check(str_starts_with(sample('gimtstore_shop', 'http://127.0.0.1:1')[1], 'Refusing to run'), 'the database of a shop is refused');
    makeProduct(['name' => 'Indian Polity', 'slug' => 'polity']);
    $sums = static fn (): array => Db::all('SELECT part, COUNT(*) AS n, SUM(sessions) AS s, SUM(rage) AS r, SUM(total_time) AS t FROM clarity_numbers GROUP BY part');
    [$exit, $output] = sample(Config::str('db.name'), 'https://nowhere.example');
    same([0, true, 0], [$exit, str_contains($output, '57 periods'), Db::value('SELECT COUNT(*) FROM integrations')], $output);
    $first = $sums();
    sample(Config::str('db.name'), 'http://127.0.0.1:1');
    same($first, $sums());
    same(1, Db::value("SELECT COUNT(*) FROM integrations WHERE name = 'clarity'"), 'with a stub it looks connected');
});

test('every answer about Clarity has the shape of its interface in clarity.ts', static function () use ($owner): void {
    putenv('CLARITY_API=http://127.0.0.1:1');
    Config::load(Config::root());
    Settings::flush();
    Gimt\Support\Integrations::flush();
    $frontend = strtr(dirname(__DIR__, 2), '\\', '/') . '/frontend';
    $code = "import type * as C from '$frontend/src/types/clarity';\n";
    $url = '/admin/analytics/clarity';
    $token = str_repeat('invented-', 6);
    foreach ([
        ['GET', $url, 'ClarityReport'], ['GET', "$url?from=2020-01-01&to=2020-01-03", 'ClarityReport'], ['GET', "$url/pages?sort=rage", 'ClarityPage[]', 'C.ClarityPagesMeta'], ['GET', "$url/connection", 'ClarityState'],
        ['PUT', "$url/connection", 'ClarityState', null, ['token' => $token]], ['POST', "$url/check", 'ClarityCheck'], ['GET', "$url/connection", 'ClarityState'], ['DELETE', "$url/connection", 'ClarityState'],
    ] as $n => $row) {
        [$method, $path, $type, $meta, $body] = $row + [3 => null, 4 => null];
        $answer = $owner->send($method, $path, $body);
        check($answer['status'] < 300, "$method $path: {$answer['status']} " . json_encode($answer['error']));
        $code .= "// $method $path\nexport const r$n: { data: C.$type; meta: " . ($meta ?? 'Record<string, never>') . " } = {$answer['response']->content()};\n";
        if ($n === 0) {
            $report = $answer['data'];
            check($report['totals'] !== null && $report['change'] !== null && count($report['blocks']) === 1 && $report['latest'] !== null && $report['insights'] !== [] && $report['links'] !== null && min(array_map(static fn (array $split): int => count($split['rows']), $report['splits'])) > 1, 'the sample fills every part');
            check($report['totals']['seconds'] > 100 && $report['totals']['active_seconds'] < $report['totals']['seconds'], 'times are read as sums');
        }
    }
    // "Fetch now" needs an answer of Clarity; its two parts are the ones above.
    $code .= 'export const fetched: C.ClarityFetched = ' . json_encode(['latest' => $report['latest'], 'state' => $report['state']], JSON_THROW_ON_ERROR) . ";\n";
    $file = Config::storage('clarity-contract.ts');
    file_put_contents($file, $code);
    exec('node ' . escapeshellarg("$frontend/node_modules/typescript/bin/tsc") . ' --noEmit --strict --skipLibCheck --types "" --module esnext --moduleResolution bundler ' . escapeshellarg($file) . ' 2>&1', $output, $exit);
    check($exit === 0, "tsc:\n" . implode("\n", array_slice($output, 0, 30)));
});
