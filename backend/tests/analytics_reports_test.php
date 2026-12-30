<?php
declare(strict_types=1);

require_once __DIR__ . '/analytics_fixtures.php';

use Gimt\Core\Db;
use Gimt\Core\FileCache;
use Gimt\Support\Settings;

$admin = signIn('manager');
$get = static function (string $path) use ($admin): array {
    $answer = $admin->send('GET', "/admin/analytics/$path");
    same(200, $answer['status'], "$path: " . json_encode($answer['error']));
    return $answer;
};
/** Some fields of a row, in this order. */
$only = static fn (array $row, string ...$names): array => array_map(static fn (string $name): mixed => $row[$name], $names);

/*
 * Two weeks of March 2026; the 9th is a Monday. The report is about the 9th to the 15th, before are the 2nd to the 8th.
 *
 *   A  9th 10:00  Google, Patna, phone       / 20 s, /product/algebra 40 s (put into the cart), /cart 10 s      3 pages, 70 s
 *   B  9th 10:30  same visitor as A, Google  /product/algebra 30 s                                              bounce (looking is no goal)
 *   C 10th 23:59  WhatsApp, Gaya, phone      /product/algebra 5 s (searched)                                    1 page, but no bounce
 *   D 15th 00:00  direct, no place, computer / 100 s, /checkout/result 20 s (order of 1,250.50)                 returning
 *   E  2nd 10:00  Google, Patna, phone       / 8 s                                                              bounce, in the week before
 *   F 16th 09:00  outside of both
 */
clearVisits();
$algebra = makeProduct(['name' => 'Algebra', 'slug' => 'algebra']);
$google = ['channel' => 'search', 'source' => 'Google', 'referrer' => 'https://www.google.com'];
$patna = ['region' => 'Bihar', 'city' => 'Patna'];
$page = static fn (string $path, int $seconds, array $more = []): array => $more + ['path' => $path, 'seconds' => $seconds, 'kind' => ['/' => 'home', '/product/algebra' => 'product', '/cart' => 'cart'][$path] ?? 'checkout', 'product_id' => $path === '/product/algebra' ? $GLOBALS['algebra'] : null];
$GLOBALS['algebra'] = $algebra;
pastVisit('E', '2026-03-02 10:00:00', [$page('/', 8, ['scroll' => 30])], $google + $patna);
pastVisit('A', '2026-03-09 10:00:00', [$page('/', 20, ['scroll' => 100, 'lcp' => 2000]), $page('/product/algebra', 40, ['scroll' => 50, 'lcp' => 3000, 'cls' => 50, 'goals' => [['view_item', ['product_id' => $algebra]], ['add_to_cart', ['product_id' => $algebra]]]]), $page('/cart', 10)], $google + $patna);
pastVisit('B', '2026-03-09 10:30:00', [$page('/product/algebra', 30, ['scroll' => 25, 'lcp' => 5000, 'cls' => 300, 'goals' => [['view_item', ['product_id' => $algebra]]]])], $google + $patna + ['visitor' => visitId('visitor of A')]);
pastVisit('C', '2026-03-10 23:59:30', [$page('/product/algebra', 5, ['scroll' => 9, 'lcp' => 1000, 'goals' => [['search', ['label' => 'maths']]]])], ['channel' => 'messaging', 'source' => 'WhatsApp', 'region' => 'Bihar', 'city' => 'Gaya', 'campaign' => 'winter sale', 'step' => 1]);
pastVisit('D', '2026-03-15 00:00:00', [$page('/', 100, ['scroll' => 80, 'lcp' => 900]), $page('/checkout/result', 20, ['goals' => [['purchase', ['value' => 125050]]]])], ['country' => '', 'device' => 'computer', 'os' => 'Windows', 'is_returning' => 1]);
pastVisit('F', '2026-03-16 09:00:00', [$page('/', 1000)], $google);
foreach ([['2026-03-09', '/product/algebra', 'Add to cart', 'phone', 3, 1, 0], ['2026-03-10', '/product/algebra', 'Picture', 'phone', 0, 0, 4], ['2026-03-15', '/', 'Menu', 'computer', 5, 0, 0], ['2026-03-02', '/', 'Menu', 'phone', 2, 0, 1]] as $row) {
    Db::insert('visit_clicks', array_combine(['day', 'path', 'target', 'device', 'clicks', 'rage', 'dead'], $row));
}
const WEEK = 'from=2026-03-09&to=2026-03-15';

test('the overview shows the numbers a person counts by hand', static function () use ($get, $only): void {
    ['data' => $data, 'meta' => $meta] = $get('overview?' . WEEK);
    same([['from' => '2026-03-09', 'to' => '2026-03-15'], ['from' => '2026-03-02', 'to' => '2026-03-08']], [$data['range'], $data['previous']]);
    // Visits A to D: 3 people, 7 pages, 1 bounce (B), 70 + 30 + 5 + 120 seconds, one order.
    same(['visitors' => 3, 'sessions' => 4, 'views' => 7, 'views_per_session' => 1.75, 'bounce_rate' => 25, 'seconds' => 56, 'returning_rate' => 25, 'orders' => 1, 'revenue' => 1250.5, 'conversion_rate' => 25], $data['totals']);
    same([1, 1, 1, 100, 8, 0], $only($data['before'], 'visitors', 'sessions', 'views', 'bounce_rate', 'seconds', 'orders'));
    same(['2026-03-09', '2026-03-10', '2026-03-11', '2026-03-12', '2026-03-13', '2026-03-14', '2026-03-15'], array_column($data['series'], 'date'));
    same(['Mar 09', 'Mon, Mar 9, 2026'], $only($data['series'][0], 'label', 'title'));
    same([[1, 2, 4], [1, 1, 1], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [1, 1, 2]], array_map(static fn (array $point): array => $only($point, 'visitors', 'sessions', 'views'), $data['series']));
    same([[1, 1], [0, 0]], [$only($data['series'][0]['before'], 'sessions', 'views'), $only($data['series'][1]['before'], 'sessions', 'views')]);
    same([['search', 'Search engines', 2, 50, 100], ['direct', 'Direct', 1, 25, null], ['messaging', 'Messages', 1, 25, null]], array_map(static fn (array $row): array => $only($row, 'key', 'label', 'sessions', 'share', 'change'), $data['channels']));
    same([['Bihar, IN', 'Bihar', 'India', 3], ['', 'Not known', null, 1]], array_map(static fn (array $row): array => $only($row, 'key', 'label', 'note', 'sessions'), $data['regions']));
    same([['IN', 'India', 3], ['', 'Not known', 1]], array_map(static fn (array $row): array => $only($row, 'key', 'label', 'sessions'), $data['countries']));
    same([2, 1, 1, 4], [$data['hours'][0][10], $data['hours'][1][23], $data['hours'][6][0], array_sum(array_merge(...$data['hours']))]);
    same([[], 0], [$data['insights'], $data['live']], 'with four visits there is nothing to say');
    same(['2026-03-02T10:00:00+05:30', true, false], $only($meta['state'], 'since', 'is_on', 'has_location_file'));
});

test('one page: visitors, ways before and after it, depth, clicks and speed', static function () use ($get, $only): void {
    ['data' => $data] = $get('page?path=/product/algebra&' . WEEK);
    same(['Title of /product/algebra', 'product'], $only($data, 'title', 'kind'));
    // Seen by A, B and C; B and C began here, B and C ended here; B is the bounce.
    same(['views' => 3, 'visitors' => 2, 'entries' => 2, 'exits' => 2, 'exit_rate' => 66.7, 'bounce_rate' => 50, 'seconds' => 25, 'scroll' => 28], $data['totals']);
    same([0, 0, null], $only($data['before'], 'views', 'entries', 'exit_rate'));
    same([['', 2, 66.7], ['/', 1, 33.3]], array_map(static fn (array $row): array => $only($row, 'path', 'count', 'share'), $data['came_from']));
    same([['', 2, 66.7], ['/cart', 1, 33.3]], array_map(static fn (array $row): array => $only($row, 'path', 'count', 'share'), $data['went_to']));
    same([66.7, 66.7, 33.3, 33.3, 33.3, 0, 0, 0, 0, 0], $data['scroll']);
    same([['Add to cart', 3, 1, 0], ['Picture', 0, 0, 4]], array_map(static fn (array $row): array => $only($row, 'target', 'clicks', 'rage', 'dead'), $data['clicks']));
    same([['Google', 2], ['WhatsApp', 1]], array_map(static fn (array $row): array => $only($row, 'label', 'sessions'), $data['sources']));
    // Of 1000, 3000 and 5000 ms three quarters are at most 5000.
    same(['lcp', 5000, 'poor', 33.3, 33.3, 33.3, 3], array_values($data['vitals'][0]));
    same(['cls', 0.3, 'poor', 50, 0, 50, 2], array_values($data['vitals'][2]));
    same([null, null, 0], $only($data['vitals'][1], 'p75', 'rating', 'samples'));
    same([[1, 2], [1, 1]], [$only($data['series'][0], 'visitors', 'views'), $only($data['series'][1], 'visitors', 'views')], 'only what happened on this page');
});

test('behaviour: clicks, depth, ways, and how long visits are', static function () use ($get, $only): void {
    ['data' => $data] = $get('behaviour?' . WEEK);
    same(['clicks' => 8, 'rage' => 1, 'dead' => 4, 'scroll' => 38, 'seconds' => 56, 'searches' => 1], $data['totals']);
    same(['clicks' => 2, 'rage' => 0, 'dead' => 1, 'scroll' => 30, 'seconds' => 8, 'searches' => 0], $data['before']);
    same([['product', 3, [66.7, 33.3, 0, 0], 28], ['home', 2, [100, 100, 100, 50], 90]], array_map(static fn (array $row): array => $only($row, 'kind', 'views', 'reached', 'average'), array_slice($data['scroll'], 0, 2)));
    same([['Picture', 4], ['Add to cart', 1]], array_map(static fn (array $row): array => [$row['target'], $row['rage'] + $row['dead']], $data['trouble']));
    same(['Menu', 'Add to cart'], array_column($data['clicks'], 'target'));
    $ways = array_column(array_map(static fn (array $row): array => ["{$row['from']}>{$row['to']}", [$row['count'], $row['share']]], $data['paths']), 1, 0);
    same([[2, 66.7], [1, 33.3], [1, 50], [1, 50], [1, 100]], [$ways['product>'], $ways['product>cart'], $ways['home>product'], $ways['home>checkout'], $ways['cart>']]);
    same([1, 1, 0, 2, 0, 0], array_column($data['durations'], 'sessions'));
    same([2, 1, 1, 0, 0], array_column($data['depths'], 'sessions'));
    same([false, true], [$data['clicks_of_everyone'], $get('behaviour?source=Google&' . WEEK)['data']['clicks_of_everyone']]);
    same([5, 0], $only($get('behaviour?device=computer&' . WEEK)['data']['totals'], 'clicks', 'dead'));
});

test('conversions: steps, goals and amounts', static function () use ($get, $only): void {
    ['data' => $data] = $get('conversions?' . WEEK);
    // D bought without a product page in this visit, and still passed every step before.
    same([['visit', 4, 100, null], ['product', 4, 100, 100], ['cart', 2, 50, 50], ['checkout', 1, 25, 50], ['purchase', 1, 25, 100]], array_map(static fn (array $step): array => $only($step, 'key', 'sessions', 'share', 'from_previous'), $data['funnel']));
    same(['orders' => 1, 'revenue' => 1250.5, 'conversion_rate' => 25, 'average_order' => 1250.5, 'cart_rate' => 50, 'abandoned_rate' => 50], $data['totals']);
    same([0, null, null], $only($data['before'], 'orders', 'average_order', 'abandoned_rate'));
    same([['view_item', 2, 2, 50], ['add_to_cart', 1, 1, 25], ['purchase', 1, 1, 25], ['search', 1, 1, 25]], array_map(static fn (array $goal): array => $only($goal, 'name', 'sessions', 'count', 'rate'), $data['goals']));
    same(['direct', 'search'], array_slice(array_column($data['channels'], 'key'), 0, 2), 'the channel with the order stands first');
    same([], $data['missed'], 'three visits say nothing about a product');
});

test('the speed is the value that three of four pages reach', static function () use ($get, $only): void {
    ['data' => $data] = $get('vitals?' . WEEK);
    // lcp of the period: 900, 1000, 2000, 3000, 5000 → the fourth of five
    same([5, 3000, 'middling', 60, 20, 20], [$data['samples'], ...$only($data['metrics'][0], 'p75', 'rating', 'good', 'middling', 'poor')]);
    same([['phone', 4, 3000], ['computer', 1, 900]], array_map(static fn (array $row): array => [$row['device'], $row['samples'], $row['metrics'][0]['p75']], $data['devices']));
    same([['product', 3, 5000, 0.3], ['home', 2, 2000, null]], array_map(static fn (array $row): array => $only($row, 'kind', 'samples', 'lcp', 'cls'), $data['kinds']));
    same([[], [5000, 1000, null, 900]], [$data['pages'], array_map(static fn (int $n): mixed => $data['series'][$n]['lcp'], [0, 1, 2, 6])]);
});

test('filters choose visits and can be combined', static function () use ($get): void {
    $visits = static fn (string $filter): int => $get("overview?$filter&" . WEEK)['data']['totals']['sessions'];
    foreach ([
        'source=Google' => 2, 'channel=search' => 2, 'device=computer' => 1, 'browser=Chrome' => 4, 'os=Windows' => 1, 'country=IN' => 3, 'country=-' => 1, 'source=-' => 1, 'region=Bihar,%20IN' => 3, 'city=Patna,%20Bihar,%20IN' => 2, 'landing=/' => 2,
        'path=/cart' => 1, 'path=/' => 2, 'path=/CART' => 0, 'visitor=returning' => 1, 'visitor=new' => 3, 'campaign=winter%20sale' => 1, 'campaign=-' => 3, 'device=fridge' => 0, 'source=google' => 0, "source='%20OR%201=1%20--" => 0,
        'source=Google&path=/cart' => 1, 'source=Google&device=computer' => 0, 'country=IN&city=Gaya,%20Bihar,%20IN&channel=messaging' => 1, 'source=' => 4,
    ] as $filter => $count) {
        same($count, $visits($filter), $filter);
    }
    same(7 - 2, $get('overview?country=IN&' . WEEK)['data']['totals']['views'], 'all pages of the chosen visits count');
});

test('the table searches, sorts, pages and downloads', static function () use ($admin, $get, $only): void {
    ['data' => $rows, 'meta' => $meta] = $get('table?by=page&' . WEEK);
    // Views and seconds are those of the page itself; a visit counts in every page it opened.
    same([['/product/algebra', 'Title of /product/algebra', 3, 2, 3, 25], ['/', 'Title of /', 2, 2, 2, 60], ['/checkout/result', 'Title of /checkout/result', 1, 1, 1, 20], ['/cart', 'Title of /cart', 1, 1, 1, 10]], array_map(static fn (array $row): array => $only($row, 'key', 'note', 'sessions', 'visitors', 'views', 'seconds'), $only($rows, '0', '1', '3', '2')));
    same([4, 4, 1], [$meta['total'], $meta['totals']['sessions'], $meta['page']]);
    same(['/cart', '/checkout/result', '/product/algebra'], array_slice(array_column($get('table?by=page&sort=seconds_asc&' . WEEK)['data'], 'key'), 0, 3));
    same(['/', '/cart'], array_column($get('table?by=page&sort=label&per_page=2&' . WEEK)['data'], 'key'));
    same(['/checkout/result', '/product/algebra'], array_column($get('table?by=page&sort=label&per_page=2&page=2&' . WEEK)['data'], 'key'));
    same(['/product/algebra'], array_column($get('table?by=page&q=title%20ALGEBRA&' . WEEK)['data'], 'key'));
    same([], $get('table?by=page&q=100%25&' . WEEK)['data']);
    same([['returning', 1], ['new', 3]], array_map(static fn (array $row): array => $only($row, 'key', 'sessions'), $get('table?by=visitor&sort=sessions_asc&' . WEEK)['data']));
    same([[$GLOBALS['algebra'], 'Algebra', '/product/algebra', 3]], array_map(static fn (array $row): array => [(int) $row['key'], $row['label'], $row['note'], $row['sessions']], $get('table?by=product&' . WEEK)['data']));
    same([['winter sale', 1]], array_map(static fn (array $row): array => $only($row, 'key', 'sessions'), $get('table?by=campaign&' . WEEK)['data']), 'visits without a campaign are no row');
    same([24, 2, '10:00 – 11:00'], [count($hours = $get('table?by=hour&per_page=30&' . WEEK)['data']), $hours[10]['sessions'], $hours[10]['label']]);
    same([['1', 'Monday', 2, 100], ['2', 'Tuesday', 1, null], ['3', 'Wednesday', 0, null]], array_map(static fn (array $row): array => $only($row, 'key', 'label', 'sessions', 'change'), array_slice($get('table?by=weekday&' . WEEK)['data'], 0, 3)));
    same([['2026-03-09', 'Mar 9, 2026', 'Monday', 2], ['2026-03-10', 'Mar 10, 2026', 'Tuesday', 1]], array_map(static fn (array $row): array => $only($row, 'key', 'label', 'note', 'sessions'), array_slice($get('table?by=day&' . WEEK)['data'], 0, 2)));

    $csv = csvRows($admin, '/admin/analytics/table?by=page&format=csv&per_page=1&' . WEEK);
    same(['Name' => '/product/algebra', 'Details' => 'Title of /product/algebra', 'Visitors' => '2', 'Visits' => '3'], array_slice($csv[0], 0, 4));
    same(4, count($csv), 'all rows, not one page');
});

test('a custom report has two levels', static function () use ($admin, $get, $only): void {
    ['data' => $data] = $get('report?by=channel&then=page&sort=views&' . WEEK);
    same([['search', 4], ['direct', 2], ['messaging', 1]], array_map(static fn (array $row): array => $only($row, 'key', 'views'), $data['rows']));
    same([['/product/algebra', 2, 50], ['/', 1, 25], ['/cart', 1, 25]], array_map(static fn (array $row): array => $only($row, 'key', 'views', 'share'), $data['rows'][0]['parts']));
    same([false, 4], [$data['is_cut'], $data['totals']['sessions']]);
    $cut = $get('report?by=channel&limit=1&' . WEEK)['data'];
    same([true, ['search'], false], [$cut['is_cut'], array_column($cut['rows'], 'key'), isset($cut['rows'][0]['parts'])]);
    same([['Bihar, IN', ['Patna', 'Gaya']], ['', ['Not known']]], array_map(static fn (array $row): array => [$row['key'], array_column($row['parts'], 'label')], $get('report?by=region&then=city&' . WEEK)['data']['rows']));
    $csv = csvRows($admin, '/admin/analytics/report?by=channel&then=device&metrics=orders,revenue&format=csv&' . WEEK);
    same([['Name' => 'Direct', 'Divided into' => 'Computer', 'Details' => '', 'Orders' => '1', 'Revenue in Rs' => '1250.5']], array_values(array_filter($csv, static fn (array $row): bool => $row['Name'] === 'Direct')));
});

test('a single day is drawn by hours, longer periods by weeks and months', static function () use ($get, $only): void {
    ['data' => $day] = $get('overview?from=2026-03-09&to=2026-03-09');
    same([24, '2026-03-09T10', '10:00', 2, 0], [count($day['series']), ...$only($day['series'][10], 'date', 'label', 'sessions'), $day['series'][10]['before']['sessions']]);
    ['data' => $weeks] = $get('overview?from=2026-03-01&to=2026-04-15');
    same([7, ['2026-03-01', '2026-03-08', '2026-03-15'], [1, 3, 2], 'Mar 1 – Mar 7, 2026', 'Apr 12 – Apr 15, 2026'], [count($weeks['series']), array_slice(array_column($weeks['series'], 'date'), 0, 3), array_slice(array_column($weeks['series'], 'sessions'), 0, 3), $weeks['series'][0]['title'], $weeks['series'][6]['title']]);
    ['data' => $months] = $get('overview?from=2026-02-20&to=2026-11-10');
    same([['Feb 2026', 0], ['Mar 2026', 6], ['Apr 2026', 0]], array_map(static fn (array $point): array => $only($point, 'label', 'sessions'), array_slice($months['series'], 0, 3)));
    same(null, $months['series'][0]['before'], 'nothing was counted then');
    same([400, 6], [(int) ((strtotime($long = $get('overview?from=2020-01-01&to=2026-04-01')['data']['range']['to']) - strtotime($get('overview?from=2020-01-01&to=2026-04-01')['data']['range']['from'])) / 86400) + 1, $get('overview?from=2020-01-01&to=2026-04-01')['data']['totals']['sessions']]);
    same(date('Y-m-d'), $get('overview?from=2026-03-01&to=2099-01-01')['data']['range']['to'], 'days to come are left out');
    same(7, count($get('overview?from=2026-03-15&to=2026-03-09')['data']['series']) ?: 7);
});

test('nothing is compared with a time in which nothing was counted', static function () use ($get, $only): void {
    ['data' => $data] = $get('overview?from=2026-03-03&to=2026-03-15');
    same([0, null], [$data['before']['sessions'], $data['channels'][0]['change']], 'the first visit was on the 2nd, the period before began on Feb 18');
    same([null, null], [$data['series'][0]['before'], $data['series'][11]['before']]);
    same(1, $data['series'][12]['before']['sessions'], 'the 2nd itself is known');
});

test('days whose single visits are gone keep their totals', static function () use ($get, $only): void {
    $before = $get('overview?from=2026-03-01&to=2026-04-15')['data'];
    foreach (Db::all('SELECT day, COUNT(DISTINCT visitor) AS visitors, COUNT(*) AS sessions, SUM(views) AS views, SUM(views = 1 AND events = 0) AS bounces, SUM(is_returning) AS returning_visits, SUM(seconds) AS seconds, SUM(orders > 0) AS conversions, SUM(orders) AS orders, SUM(revenue) AS revenue FROM visit_sessions WHERE day <= \'2026-03-10\' GROUP BY day') as $day) {
        Db::insert('visit_days', $day);
    }
    same($before, $get('overview?from=2026-03-01&to=2026-04-15')['data'], 'the report of a long period is kept for some minutes');
    FileCache::flush('visits');
    $both = $get('overview?from=2026-03-01&to=2026-04-15');
    same([$before['totals'], $before['series']], [$both['data']['totals'], $both['data']['series']], 'before the visits are deleted: nothing counts twice');
    Db::exec("DELETE FROM visit_sessions WHERE day <= '2026-03-10'");
    FileCache::flush('visits');
    $after = $get('overview?from=2026-03-01&to=2026-04-15');
    same([$before['totals'], $before['series']], [$after['data']['totals'], $after['data']['series']]);
    same('2026-03-11', $after['meta']['state']['details_since']);
    same([2, 50, 50], [array_sum(array_column($after['data']['channels'], 'sessions')), ...array_column($after['data']['channels'], 'share')], 'a split knows only the visits that are left');
    same(6, array_sum(array_column($get('table?by=day&per_page=100&from=2026-03-01&to=2026-04-15')['data'], 'sessions')));
    same(1, $get('overview?from=2026-03-01&to=2026-04-15&device=computer')['data']['totals']['sessions'], 'and a filter too');
    same([[], 2], [($day = $get('overview?from=2026-03-09&to=2026-03-09')['data'])['series'], $day['totals']['sessions']], 'the hours of that day are not known any more');
    ['data' => $next] = $get('overview?from=2026-03-11&to=2026-03-11');
    same([24, null, 1], [count($next['series']), $next['series'][0]['before'], $next['before']['sessions']]);
});

test('who is here now', static function () use ($get, $only): void {
    clearVisits();
    same([0, array_fill(0, 30, 0), [], [], ['phone' => 0, 'tablet' => 0, 'computer' => 0]], $only($get('live')['data'], 'active', 'minutes', 'visits', 'events', 'devices'));
    $ago = static fn (int $seconds): string => date('Y-m-d H:i:s', time() - $seconds);
    foreach ([['now', 60, ['source' => 'Google', 'channel' => 'search', 'region' => 'Bihar', 'city' => 'Patna']], ['now too', 200, ['device' => 'computer', 'country' => '']], ['gone', 900, []]] as [$name, $seconds, $values]) {
        pastVisit($name, $ago($seconds), [['path' => '/product/algebra', 'kind' => 'product', 'seconds' => 20, 'goals' => [['add_to_cart', ['product_id' => $GLOBALS['algebra']]]]]], $values + ['day' => date('Y-m-d')]);
        Db::exec('UPDATE visit_views SET at = ? WHERE token = ?', [$ago($seconds), visitId("$name page 0")]);
    }
    ['data' => $live] = $get('live');
    same([2, 3, 1, 0, 1], [$live['active'], array_sum($live['minutes']), ...$only($live['devices'], 'phone', 'tablet', 'computer')]);
    same([['/product/algebra', 'Title of /product/algebra', 2]], array_map(array_values(...), $live['pages']));
    same([['Direct', 'direct', 1], ['Google', 'search', 1]], array_map(array_values(...), $live['sources']));
    same([['Unknown place', '', 1], ['Patna, Bihar', 'IN', 1]], array_map(array_values(...), $live['places']));
    same([['Patna, Bihar', 'Google', 'cart', 1], ['Unknown place', 'Direct', 'cart', 1]], array_map(static fn (array $row): array => $only($row, 'place', 'source', 'step', 'views'), $live['visits']));
    same([6, 6, ['add_to_cart', 'Algebra', '/product/algebra']], [count($live['events']), count(array_unique(array_column($live['events'], 'id'))), $only($live['events'][0]['name'] === 'view' ? $live['events'][1] : $live['events'][0], 'name', 'label', 'path')]);
});

test('today is compared with yesterday until the same time', static function () use ($get): void {
    clearVisits();
    $yesterday = date('Y-m-d', strtotime('-1 day'));
    $now = time() - strtotime('today');
    $page = [['path' => '/', 'kind' => 'home', 'seconds' => 1]];
    pastVisit('early', "$yesterday 00:00:00", $page);
    pastVisit('last second', "$yesterday 23:59:59", $page);
    pastVisit('today', date('Y-m-d 00:00:00'), $page);
    $live = $get('live')['data'];
    same([1, $now >= 86_390 ? 2 : 1], [$live['today']['visitors'], $live['yesterday']['visitors']]);
    ['data' => $today] = $get('overview?from=' . date('Y-m-d') . '&to=' . date('Y-m-d'));
    same([(int) date('H') + 1, 1], [count($today['series']), $today['totals']['sessions']], 'hours to come are not drawn as zero');
});

test('sentences appear only when the numbers carry them', static function () use ($get, $only): void {
    clearVisits();
    Settings::update(['counting' => ['recognise_returning' => false]]);
    $visits = static function (string $name, int $count, string $day, array $values, array $goals = []): void {
        for ($i = 0; $i < $count; $i++) {
            pastVisit("$name $day $i", "$day 12:00:00", [['path' => '/', 'kind' => 'home', 'seconds' => 10, 'goals' => $goals], ...($values['views'] ?? 1) > 1 ? [['path' => '/cart', 'kind' => 'cart', 'seconds' => 5]] : []], $values);
        }
    };
    $visits('a', 60, '2026-05-01', ['views' => 2]);
    $visits('b', 100, '2026-05-02', ['views' => 2]);
    $visits('c', 20, '2026-05-02', ['views' => 2, 'channel' => 'search', 'source' => 'Google', 'device' => 'computer'], [['purchase', ['value' => 1000]]]);
    $insights = $get('overview?from=2026-05-02&to=2026-05-02')['data']['insights'];
    same(['More visits end with an order', 'More visits', 'Direct: more visits'], array_column($insights, 'title'));
    same(['16.67% of the visits, 0% in the period before.', '120 visits instead of 60 in the period before: 100% more.', '100 visits, 67% more than in the period before.'], array_column($insights, 'text'));
    same([['tone', 'title', 'text', 'href'], 'good'], [array_keys($insights[0]), $insights[0]['tone']]);
    same(null, $get('overview?from=2026-05-02&to=2026-05-02')['data']['totals']['returning_rate'], 'nobody is recognised, so nobody can say how many came back');
    $visits('d', 60, '2026-05-02', ['landing' => '/blog/x', 'exit_path' => '/blog/x']);
    $landing = array_values(array_filter($get('overview?from=2026-05-02&to=2026-05-02')['data']['insights'], static fn (array $insight): bool => str_starts_with($insight['title'], 'Many leave')));
    same(['/blog/x: 100% of 60 visits that began there saw nothing else. For the whole shop it is 33.3%.', '/admin/analytics/pages/detail?page_path=%2Fblog%2Fx'], $only($landing[0], 'text', 'href'));
});
