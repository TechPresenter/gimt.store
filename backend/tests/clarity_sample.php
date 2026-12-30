<?php
declare(strict_types=1);

/**
 * DB_NAME=gimtstore_test_shop php tests/clarity_sample.php [seed]
 *
 * Fills a test database with 60 invented days of Microsoft Clarity, for pictures and tests of the panel. The same seed
 * gives the same numbers. In between, two days were never fetched and three were fetched together, as after a server was
 * off. Replaces what is there.
 *
 * When CLARITY_API points to this computer, an invented token and project ID are saved, too: the panel then looks
 * connected, and its buttons cannot reach Microsoft.
 */
$database = (string) getenv('DB_NAME');
if (!str_starts_with($database, 'gimtstore_test')) {
    fwrite(STDERR, "Refusing to run on database \"$database\": its name must begin with \"gimtstore_test\".\n");
    exit(1);
}
require dirname(__DIR__) . '/src/bootstrap.php';

use Gimt\Clarity\Calls;
use Gimt\Clarity\Numbers;
use Gimt\Clarity\Store;
use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Core\FileCache;
use Gimt\Seed\Dice;
use Gimt\Support\Integrations;
use Gimt\Support\Settings;

$dice = new Dice((int) ($argv[1] ?? 7));

// Percent of the visits with each kind of trouble, and how often it happens in one of them.
const TROUBLE = ['rage' => [3.4, 1.6], 'dead' => [13.0, 2.3], 'quick_back' => [7.5, 1.2], 'excessive_scroll' => [1.8, 1.1], 'script_error' => [2.6, 1.9], 'click_error' => [0.4, 1.2]];
const SPLITS = [
    'device' => ['Mobile' => 78, 'PC' => 18, 'Tablet' => 4],
    'browser' => ['ChromeMobile' => 58, 'Chrome' => 15, 'MobileSafari' => 9, 'SamsungInternet' => 7, 'Edge' => 5, 'Firefox' => 3, 'Other' => 3],
    'os' => ['Android' => 69, 'Windows' => 17, 'iOS' => 9, 'MacOS' => 3, 'Linux' => 2],
    'country' => ['India' => 96, 'Nepal' => 2, 'United Arab Emirates' => 1, 'United States' => 1],
    'source' => ['google' => 47, '' => 28, 'instagram.com' => 11, 'whatsapp' => 8, 'youtube.com' => 4, 'bing' => 2],
];
/** How much more or less trouble than on average. */
const WORSE = ['Mobile' => ['rage' => 1.2, 'dead' => 1.1], 'PC' => ['rage' => 0.4, 'dead' => 0.6], '/cart' => ['rage' => 3.5, 'script_error' => 2.5], '/search' => ['quick_back' => 2.4], '/checkout' => ['dead' => 1.9, 'click_error' => 5]];

$near = static fn (float $value, float $spread): float => $value * (1 + $spread * (2 * $dice->fraction() - 1));
$row = static function (string $name, int $sessions, float $calm = 1) use ($near): array {
    $values = [
        'name' => $name, 'sessions' => $sessions, 'bot_sessions' => (int) round($near(0.06, 0.6) * $sessions), 'visitors' => (int) ceil($near(0.82, 0.05) * $sessions), 'pages_per_session' => round($near(3.1, 0.15), 2),
        'scroll' => round($near(46, 0.25), 2), 'total_time' => round($near(150, 0.2) * $sessions, 2), 'active_time' => round($near(62, 0.2) * $sessions, 2),
    ];
    foreach (TROUBLE as $kind => [$share, $times]) {
        $hit = min($sessions, (int) round($near($share * $calm * (WORSE[$name][$kind] ?? 1), 0.4) / 100 * $sessions));
        $values += [$kind => $hit === 0 ? 0 : max($hit, (int) round($near($times, 0.2) * $hit)), "{$kind}_share" => $sessions === 0 ? 0.0 : round(100 * $hit / $sessions, 2)];
    }
    return $values;
};
$divided = static function (array $weights, int $sessions, float $calm) use ($near, $row): array {
    $rows = [];
    foreach ($weights as $name => $weight) {
        $own = (int) round($near($weight, 0.15) / array_sum($weights) * $sessions);
        if ($own > 0) {
            $rows[] = $row((string) $name, $own, $calm);
        }
    }
    return $rows;
};
$pages = ['/' => 40, '/shop' => 26, '/search' => 14, '/cart' => 17, '/checkout' => 9, '/login' => 8, '/account' => 6, '/account/orders/*' => 5, '/contact' => 2];
foreach (Db::column("SELECT slug FROM products WHERE status = 'active' ORDER BY id LIMIT 45") as $rank => $slug) {
    $pages["/product/$slug"] = 14 / (1 + $rank / 4);
}

$today = Calls::utc(new DateTimeImmutable('today 12:00'));
Db::tx(static function () use ($dice, $near, $row, $divided, $pages, $today): void {
    Db::exec('DELETE FROM clarity_periods');
    Db::exec('DELETE FROM clarity_calls');
    for ($ago = 60; $ago >= 1; $ago--) {
        if (in_array($ago, [24, 23, 22, 21], true)) {
            continue; // the server was off
        }
        $days = $ago === 20 ? 3 : 1; // the first night after it: the last three days in one
        $day = $today->modify("-$ago days");
        $weekday = [1 => 1.0, 1.02, 1.0, 0.97, 0.94, 1.08, 1.2][(int) $day->format('N')];
        $sessions = (int) round($near(150 + 1.6 * (60 - $ago), 0.12) * $weekday * $days);
        $calm = $ago > 30 ? 1.25 : 1.0; // the shop has become better
        $total = $row('', $sessions, $calm);
        $answers = ['total' => [$total], 'page' => array_map(static fn (array $page): array => ['visitors' => null] + $page, $divided($pages, (int) round(2.2 * $sessions), $calm))];
        foreach (SPLITS as $part => $weights) {
            $answers[$part] = $divided($weights, $sessions, $calm);
        }
        $ends = $day->modify('+1 day')->setTime(0, $dice->int(5, 7));
        foreach ($answers as $part => $rows) {
            Store::save($day->format('Y-m-d'), $days, $ends, $part, ['rows' => $rows, 'is_cut' => false]);
        }
    }
    $now = new DateTimeImmutable();
    Store::save(null, 1, $now, 'total', ['rows' => [$row('', 214)], 'is_cut' => false]);
    Calls::finish(Calls::take('latest', 'total', null, $now), 200, true);
});

if (str_starts_with(Config::str('clarity.api'), 'http://127.0.0.1:')) {
    Integrations::save('clarity', [], ['token' => 'an-invented-token-that-clarity-has-never-seen-' . str_repeat('0', 12)]);
    Settings::update(['analytics' => ['clarity_id' => 'sample1234']]);
}
FileCache::flush();
printf("%d periods with %d rows in %s.\n", Db::value('SELECT COUNT(*) FROM clarity_periods'), Db::value('SELECT COUNT(*) FROM clarity_numbers'), $database);
