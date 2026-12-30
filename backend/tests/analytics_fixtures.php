<?php
declare(strict_types=1);

require_once __DIR__ . '/integrations_fixtures.php';

use Gimt\Core\Db;
use Gimt\Core\FileCache;

const PHONE = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36';
const COMPUTER = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36';

/** Bytes that go into an MMDB file as they are. */
final readonly class RawValue
{
    public function __construct(public string $bytes)
    {
    }
}

/** 22 letters and digits, always the same for the same name. */
function visitId(string $name): string
{
    return substr(strtr(base64_encode(hash('sha256', $name, true)), ['+' => 'a', '/' => 'b', '=' => 'c']), 0, 22);
}

/** A VisitBatch: page $view of visit $visit. $values replaces parts of it, "view" field by field. */
function batch(string $visit, string $view, array $values = []): array
{
    $page = ($values['view'] ?? []) + ['id' => visitId($view), 'path' => "/$view", 'title' => ucfirst($view), 'kind' => 'other', 'is_missing' => false];
    return ['view' => $page] + $values + ['visit' => visitId($visit), 'visitor' => visitId("visitor of $visit"), 'is_returning' => false, 'seconds' => 0, 'scroll' => 0];
}

/** Arrival of a phone in India. */
function arrival(array $values = []): array
{
    return $values + ['referrer' => '', 'tags' => [], 'screen' => 412, 'language' => 'hi-IN', 'timezone' => 'Asia/Kolkata'];
}

/** Sends a batch like a browser; the answer is always 204 without a body. */
function visit(array $batch, string $agent = PHONE, string $ip = '203.0.113.5'): void
{
    $answer = (new Browser($ip))->send('POST', '/visits', $batch, ['user-agent' => $agent]);
    same([204, ''], [$answer['status'], $answer['response']->content()]);
}

function visitRow(string $visit): ?array
{
    return Db::one('SELECT * FROM visit_sessions WHERE token = ?', [visitId($visit)]);
}

/** Goal of a batch. */
function goal(string $name, string $id, array $values = []): array
{
    return ['id' => visitId($id), 'name' => $name] + $values;
}

/**
 * An MMDB file. Records hang on networks; the one with more bits wins. Strings that occur again become pointers.
 *
 * @param array<string, mixed> $records "203.0.113.0/24" or "2001:db8::/32" => record
 * @param array $about replaces metadata; "padding" = bytes in front of the records, for pointers of every size
 */
function mmdb(array $records, array $about = []): string
{
    $about += ['record_size' => 28, 'ip_version' => 6, 'database_type' => 'DBIP-City-Lite', 'build_epoch' => 1_764_547_200, 'padding' => 0];
    $data = str_repeat("\0", $about['padding']);
    $nodes = [[null, null]];
    uksort($records, static fn (string $a, string $b): int => (int) substr(strrchr($a, '/'), 1) + (str_contains($a, ':') ? 0 : 96) <=> (int) substr(strrchr($b, '/'), 1) + (str_contains($b, ':') ? 0 : 96));
    $strings = [];
    foreach ($records as $network => $record) {
        [$address, $length] = explode('/', $network);
        $bytes = inet_pton($address);
        if (strlen($bytes) === 4 && $about['ip_version'] === 6) {
            [$bytes, $length] = [str_repeat("\0", 12) . $bytes, $length + 96];
        }
        $offset = strlen($data);
        $data .= mmdbValue($record, $offset, $strings);
        for ($node = $bit = 0; $bit < $length; $bit++) {
            $side = ord($bytes[$bit >> 3]) >> (7 - $bit % 8) & 1;
            if ($bit === $length - 1) {
                $nodes[$node][$side] = [$offset];
            } else {
                if (!is_int($nodes[$node][$side])) {
                    $nodes[] = [$nodes[$node][$side], $nodes[$node][$side]];
                    $nodes[$node][$side] = count($nodes) - 1;
                }
                $node = $nodes[$node][$side];
            }
        }
    }
    $count = count($nodes);
    $tree = '';
    foreach ($nodes as $sides) {
        [$left, $right] = array_map(static fn (mixed $side): int => is_array($side) ? $count + 16 + $side[0] : $side ?? $count, $sides);
        $tree .= match ($about['record_size']) {
            24 => substr(pack('N', $left), 1) . substr(pack('N', $right), 1),
            28 => substr(pack('N', $left), 1) . chr($left >> 24 << 4 | $right >> 24) . substr(pack('N', $right), 1),
            32 => pack('NN', $left, $right),
        };
    }
    unset($about['padding']);
    $none = [];
    return $tree . str_repeat("\0", 16) . $data . "\xAB\xCD\xEFMaxMind.com" . mmdbValue($about + ['node_count' => $count, 'binary_format_major_version' => 2, 'binary_format_minor_version' => 0, 'languages' => ['en'], 'description' => ['en' => 'Made by a test']], 0, $none);
}

/** @param array<string, int> $strings where each string stands already */
function mmdbValue(mixed $value, int $at, array &$strings): string
{
    if ($value instanceof RawValue) {
        return $value->bytes;
    }
    if (is_string($value) && isset($strings[$value])) {
        $offset = $strings[$value];
        return match (true) {
            $offset < 2048 => chr(0x20 | $offset >> 8) . chr($offset & 0xFF),
            $offset < 526_336 => chr(0x28 | $offset - 2048 >> 16) . pack('n', $offset - 2048 & 0xFFFF),
            default => chr(0x30 | $offset - 526_336 >> 24) . substr(pack('N', $offset - 526_336), 1),
        };
    }
    if (is_string($value)) {
        $strings[$value] = $at;
        return mmdbControl(2, strlen($value)) . $value;
    }
    if (is_int($value)) {
        $bytes = ltrim(pack('N', $value), "\0");
        return mmdbControl(6, strlen($bytes)) . $bytes;
    }
    if (!is_array($value)) {
        return is_bool($value) ? mmdbControl(14, (int) $value) : mmdbControl(3, 8) . pack('E', $value);
    }
    $bytes = mmdbControl(array_is_list($value) ? 11 : 7, count($value));
    foreach ($value as $key => $part) {
        if (!array_is_list($value)) {
            $bytes .= mmdbValue($key, $at + strlen($bytes), $strings);
        }
        $bytes .= mmdbValue($part, $at + strlen($bytes), $strings);
    }
    return $bytes;
}

function mmdbControl(int $type, int $size): string
{
    [$short, $more] = match (true) {
        $size < 29 => [$size, ''],
        $size < 285 => [29, chr($size - 29)],
        $size < 65_821 => [30, pack('n', $size - 285)],
        default => [31, substr(pack('N', $size - 65_821), 1)],
    };
    return $type > 7 ? chr($short) . chr($type - 7) . $more : chr($type << 5 | $short) . $more;
}

/** A record of "DB-IP City Lite". */
function place(string $country, string $region = '', string $city = ''): array
{
    return ['city' => ['names' => ['en' => $city]], 'continent' => ['code' => 'AS'], 'country' => ['iso_code' => $country, 'names' => ['en' => $country]], 'location' => ['latitude' => 25.6, 'longitude' => 85.1], 'subdivisions' => [['names' => ['en' => $region]]]];
}

/**
 * Writes a visit of an earlier day, as the collector would have.
 *
 * @param string $start "2026-03-02 10:00:00"
 * @param list<array> $pages columns of visit_views; "goals" = list of [name, values of visit_events]
 * @param array $values columns of visit_sessions
 */
function pastVisit(string $name, string $start, array $pages, array $values = []): int
{
    $steps = ['view_item' => 1, 'add_to_cart' => 2, 'begin_checkout' => 3, 'purchase' => 4];
    $goals = array_merge(...array_map(static fn (array $page): array => $page['goals'] ?? [], $pages));
    $sold = array_filter($goals, static fn (array $goal): bool => $goal[0] === 'purchase');
    $day = substr($start, 0, 10);
    $id = Db::insert('visit_sessions', $values + [
        'token' => visitId($name), 'visitor' => visitId("visitor of $name"), 'day' => $day, 'started_at' => $start, 'last_at' => $start, 'has_arrival' => 1, 'channel' => 'direct', 'source' => '', 'country' => 'IN',
        'device' => 'phone', 'browser' => 'Chrome', 'os' => 'Android', 'landing' => $pages[0]['path'], 'exit_path' => end($pages)['path'], 'views' => count($pages), 'seconds' => array_sum(array_column($pages, 'seconds')),
        'events' => count(array_filter($goals, static fn (array $goal): bool => $goal[0] !== 'view_item')), 'step' => max([0, ...array_map(static fn (array $goal): int => $steps[$goal[0]] ?? 0, $goals)]),
        'orders' => count($sold), 'revenue' => array_sum(array_column(array_column($sold, 1), 'value')),
    ]);
    foreach ($pages as $n => $page) {
        $page += ['kind' => 'other'];
        $earlier = array_slice($pages, 0, $n);
        $view = Db::insert('visit_views', array_diff_key($page, ['goals' => 1]) + ['is_first' => !in_array($page['path'], array_column($earlier, 'path'), true), 'is_first_of_kind' => !in_array($page['kind'], array_column($earlier, 'kind'), true),
            'session_id' => $id, 'token' => visitId("$name page $n"), 'day' => $day, 'at' => date('Y-m-d H:i:s', strtotime($start) + $n * 60), 'title' => "Title of {$page['path']}"]);
        foreach ($page['goals'] ?? [] as $g => [$goal, $more]) {
            Db::insert('visit_events', $more + ['session_id' => $id, 'view_id' => $view, 'token' => visitId("$name goal $n $g"), 'day' => $day, 'at' => $start, 'name' => $goal]);
        }
    }
    return $id;
}

function clearVisits(): void
{
    foreach (['visit_sessions', 'visit_clicks', 'visit_days'] as $table) {
        Db::exec("DELETE FROM $table");
    }
    FileCache::flush('visits');
}
