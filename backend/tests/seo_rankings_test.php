<?php
declare(strict_types=1);

require_once __DIR__ . '/seo_fixtures.php';

use Gimt\Core\Db;
use Gimt\Seo\Job;
use Gimt\Seo\Jobs;
use Gimt\Support\Integrations;

$owner = signIn('super_admin');
$fields = static fn (array $answer): array => (array) ($answer['error']['fields'] ?? []);
$day = static fn (int $ago): string => (new DateTimeImmutable("-$ago days", new DateTimeZone('America/Los_Angeles')))->format('Y-m-d');
$words = static fn (string $query = ''): array => array_column($owner->send('GET', "/admin/seo/rankings?per_page=100&$query")['data'], null, 'phrase');

test('words can be entered before Google is connected, as text or copied from a table', static function () use ($owner, $fields, $words): void {
    $overview = $owner->send('GET', '/admin/seo/rankings/overview')['data'];
    same([false, 0, 200, null, []], [$overview['is_connected'], $overview['words'], $overview['limit'], $overview['until'], $overview['series']]);
    $answer = $owner->send('POST', '/admin/seo/rankings', ['text' => "NCERT  Books\nupsc polity, /exam/upsc\n\n\"ncert books\"\nclass 10 maths\t/category/school-books\tSchool\nbad page, /admin/x\nother shop, https://evil.example/x\n" . str_repeat('x', 191), 'tag' => 'Start']);
    same([201, 3, 1], [$answer['status'], $answer['data']['added'], $answer['data']['known']]);
    same([6, 7, 8], array_column($answer['data']['refused'], 'line'));
    $list = $words();
    same([['ncert books', null, 'Start'], ['upsc polity', '/exam/upsc', 'Start'], ['class 10 maths', '/category/school-books', 'School']], array_values(array_map(static fn (array $row): array => [$row['phrase'], $row['wanted_page'], $row['tag']], array_reverse($owner->send('GET', '/admin/seo/rankings?sort=newest')['data']))));
    same([true, null, null, 0, 30], [$list['ncert books']['is_waiting'], $list['ncert books']['position'], $list['ncert books']['change_7d'], $list['ncert books']['clicks'], count($list['ncert books']['history'])]);
    same([409, 409], [$owner->send('GET', '/admin/seo/rankings/suggestions')['status'], $owner->send('POST', '/admin/seo/sync/rankings')['status']], 'nothing pretends to work without Search Console');
    same(422, $owner->send('POST', '/admin/seo/rankings', ['text' => ' '])['status']);
    same([['tag' => 'School', 'words' => 1], ['tag' => 'Start', 'words' => 2]], $owner->send('GET', '/admin/seo/rankings/overview')['data']['tags']);
});

test('a word can be changed, tagged with others and removed; the list has an end', static function () use ($owner, $fields, $words): void {
    $id = $words()['ncert books']['id'];
    same([200, '/shop', 'Start'], [($a = $owner->send('PATCH', "/admin/seo/rankings/$id", ['wanted_page' => 'http://localhost:3100/shop/']))['status'], $a['data']['wanted_page'], $a['data']['tag']]);
    check(isset($fields($owner->send('PATCH', "/admin/seo/rankings/$id", ['wanted_page' => 'https://evil.example/']))['wanted_page']), 'a page of another website');
    same([null, 'New'], [($a = $owner->send('PATCH', "/admin/seo/rankings/$id", ['wanted_page' => '', 'tag' => 'New'])['data'])['wanted_page'], $a['tag']]);
    same(2, $owner->send('POST', '/admin/seo/rankings/bulk', ['ids' => [$id, $words()['upsc polity']['id'], 999999], 'action' => 'tag', 'tag' => 'Exam'])['data']['changed']);
    same(['ncert books', 'upsc polity'], array_keys($words('tag=exam&sort=phrase')));
    $many = $owner->send('POST', '/admin/seo/rankings', ['text' => implode("\n", array_map(static fn (int $i): string => "word $i", range(1, 210)))])['data'];
    same([197, 13, 200], [$many['added'], count($many['refused']), $many['words']]);
    same(197, $owner->send('POST', '/admin/seo/rankings/bulk', ['ids' => array_column(array_filter(array_merge($words(), $words('page=2')), static fn (array $r): bool => str_starts_with($r['phrase'], 'word ')), 'id'), 'action' => 'delete'])['data']['changed']);
    same([404, 200, 404], [$owner->send('DELETE', '/admin/seo/rankings/999999')['status'], $owner->send('DELETE', '/admin/seo/rankings/' . $words()['class 10 maths']['id'])['status'], $owner->send('GET', '/admin/seo/rankings/999999')['status']]);
    $owner->send('POST', '/admin/seo/rankings', ['text' => "c++ (books)\nnever found"]);
});

$google = new GoogleStub();
// Days 0 to 2 are not finished. "ncert books" climbs from 12 to 8 and moves to another page; "upsc polity" falls out.
$rows = [];
foreach (range(0, 95) as $ago) {
    $rows[] = ['date' => $day($ago), 'query' => 'ncert books', 'page' => 'https://www.gimt.example/' . ($ago < 10 ? 'category/ncert' : 'shop'), 'clicks' => 2, 'impressions' => 20, 'position' => $ago < 10 ? 8.0 : 12.0];
    $rows[] = ['date' => $day($ago), 'query' => 'ncert books', 'page' => 'https://www.gimt.example/product/x', 'clicks' => 0, 'impressions' => 5, 'position' => $ago < 10 ? 8.0 : 12.0];
    if ($ago > 12) {
        $rows[] = ['date' => $day($ago), 'query' => 'upsc polity', 'page' => 'https://www.gimt.example/exam/upsc', 'clicks' => 1, 'impressions' => 10, 'position' => 2.0];
    }
    $rows[] = ['date' => $day($ago), 'query' => 'c++ (books)', 'page' => 'https://www.gimt.example/shop', 'clicks' => 0, 'impressions' => 3, 'position' => 30.0];
    $rows[] = ['date' => $day($ago), 'query' => 'cxx (books)', 'page' => 'https://www.gimt.example/shop', 'clicks' => 9, 'impressions' => 900, 'position' => 1.0];
}

test('the first run fills 90 days, and places, changes and warnings are worked out from finished days', static function () use ($google, $rows, $day, $words, $owner): void {
    $google->knows('search', ['first_open' => $day(2), 'rows' => $rows]);
    $answer = $owner->send('POST', '/admin/seo/sync/rankings');
    same([200, null], [$answer['status'], $answer['data']['message']]);
    same([$day(3), 90], [Db::value('SELECT MAX(day) FROM seo_search_days WHERE is_final = 1'), Db::value("SELECT COUNT(*) FROM seo_keyword_days d JOIN seo_keywords k ON k.id = d.keyword_id WHERE k.phrase = 'ncert books' AND day <= ?", [$day(3)])]);
    same([4, $day(3)], [Db::value('SELECT COUNT(*) FROM seo_keywords WHERE filled_until = ?', [$day(3)]), $owner->send('GET', '/admin/seo/rankings/overview')['data']['until']]);
    $list = $words();
    $row = $list['ncert books'];
    same([8.0, 4.0, 4.0, 8.0], [(float) $row['position'], (float) $row['change_7d'], (float) $row['change_28d'], (float) $row['best']['position']], 'an average of seven finished days');
    same([56, 700, 8.0], [$row['clicks'], $row['impressions'], (float) $row['ctr']], '28 days');
    same(['/category/ncert', '/shop', 'page_changed'], [$row['page'], $row['page_before'], $row['warning']]);
    same([8.0, 12.0], [(float) end($row['history']), (float) $row['history'][0]]);
    same([null, false, null], [$list['upsc polity']['position'], $list['upsc polity']['is_waiting'], $list['upsc polity']['change_7d']], 'not shown for more than a week');
    same([30.0, 0], [(float) $list['c++ (books)']['position'], $list['c++ (books)']['clicks']], 'signs in the word are taken literally');
    same(null, $list['never found']['position']);
    same(['ncert books', 'c++ (books)'], array_slice(array_keys($list), 0, 2), 'best place first');
    same([['ncert books'], ['c++ (books)', 'ncert books'], ['never found', 'upsc polity'], ['ncert books'], ['ncert books'], []], array_map(static fn (string $state): array => array_keys($words("sort=phrase&state=$state")), ['top10', 'top100', 'not_found', 'near', 'warning', 'worse']));
    $id = $row['id'];
    same('other_page', $owner->send('PATCH', "/admin/seo/rankings/$id", ['wanted_page' => '/shop'])['data']['warning']);
    $detail = $owner->send('GET', "/admin/seo/rankings/$id?days=30")['data'];
    same([30, ['/shop', '/category/ncert'], $day(3)], [count($detail['days']), array_column($detail['pages'], 'page'), end($detail['days'])['day']]);
});

test('the summary counts places and shows how visible the shop was', static function () use ($owner): void {
    $overview = $owner->send('GET', '/admin/seo/rankings/overview?days=30')['data'];
    same([4, 0, 1, 1, 2, 2], array_values(array_diff_key($overview['totals'], ['average' => 1, 'visibility' => 1])), 'words, top 3, 10, 20, 100, not found');
    same([19.0, 16.3], [(float) $overview['totals']['average'], (float) $overview['totals']['visibility']]);
    same([30, 1, 1], [count($overview['series']), $overview['series'][0]['top3'], $overview['month_before']['top3']], 'upsc polity was second then');
    check($overview['series'][0]['visibility'] > $overview['series'][29]['visibility'], 'less visible than before');
});

test('open days are fetched again, finished ones only once, and an interrupted run goes on', static function () use ($google, $rows, $day, $words): void {
    $before = count($google->asked('searchAnalytics'));
    Jobs::run(5, 'rankings');
    same($before, count($google->asked('searchAnalytics')), 'nothing to do before the time is up');

    // A day later: day 2 is finished now, with other numbers than yesterday.
    $changed = array_map(static fn (array $row): array => $row['date'] === $day(2) && $row['query'] === 'ncert books' ? ['clicks' => 50] + $row : $row, $rows);
    $google->knows('search', ['first_open' => $day(1), 'rows' => $changed]);
    Job::find('rankings')->wake();
    Jobs::run(5, 'rankings');
    $asked = array_slice($google->asked('searchAnalytics'), $before);
    same([$day(2), $day(2), 'all'], [$asked[0]['startDate'], $asked[1]['startDate'], $asked[1]['dataState']]);
    same([100, $day(2)], [Db::value("SELECT clicks FROM seo_keyword_days d JOIN seo_keywords k ON k.id = d.keyword_id WHERE phrase = 'ncert books' AND day = ?", [$day(2)]), Db::value('SELECT MIN(filled_until) FROM seo_keywords')]);

    $google->mode('quota');
    Job::find('rankings')->wake();
    Jobs::run(5, 'rankings');
    $job = Job::find('rankings');
    check($job->isPaused() && str_contains($job->describe()['message'], 'no more requests'), (string) $job->describe()['message']);
    $google->mode('');
    same(0, Jobs::run(5, 'rankings'), 'it waits');
    Job::find('rankings')->wake();
    check(Jobs::run(5, 'rankings') > 0 && !Job::find('rankings')->isPaused(), 'and goes on');
    same($day(2), Db::value('SELECT MAX(day) FROM seo_search_days WHERE is_final = 1'));
});

test('suggestions leave out followed words and put the promising ones first', static function () use ($owner): void {
    $answer = $owner->send('GET', '/admin/seo/rankings/suggestions');
    same([200, [['tet guide', false]]], [$answer['status'], array_map(static fn (array $r): array => [$r['phrase'], $r['is_near']], $answer['data'])], json_encode($answer['data']));
    $owner->send('POST', '/admin/seo/rankings/bulk', ['ids' => Db::column("SELECT id FROM seo_keywords WHERE phrase = 'upsc polity'"), 'action' => 'delete']);
    same([['upsc polity', true], ['tet guide', false]], array_map(static fn (array $r): array => [$r['phrase'], $r['is_near']], $owner->send('GET', '/admin/seo/rankings/suggestions')['data']));
    same(0, Db::value('SELECT COUNT(*) FROM seo_keyword_days d LEFT JOIN seo_keywords k ON k.id = d.keyword_id WHERE k.id IS NULL'), 'the history goes with the word');
});

test('the list is downloaded, and another website starts with its own numbers', static function () use ($owner, $google): void {
    $rows = csvRows($owner, '/admin/seo/rankings?format=csv');
    same([3, 'ncert books', '8'], [count($rows), $rows[0]['Search word'], $rows[0]['Place']]);
    Integrations::save('google', ['site' => 'https://www.gimt.example/'] + Integrations::row('google')['config']);
    $google->knows('search', ['first_open' => null, 'rows' => []]);
    Job::find('rankings')->wake();
    Jobs::run(5, 'rankings');
    same([0, null], [Db::value('SELECT COUNT(*) FROM seo_search_days'), $owner->send('GET', '/admin/seo/rankings/overview')['data']['until']]);
    check(Db::value('SELECT COUNT(*) FROM seo_keyword_days') > 0, 'the same website by its other name keeps its history');
    Integrations::save('google', ['site' => 'https://other.example/'] + Integrations::row('google')['config']);
    Job::find('rankings')->wake();
    Jobs::run(5, 'rankings');
    same(0, Db::value('SELECT COUNT(*) FROM seo_keyword_days'), 'places of another website are no history of this one');
});

test('words in Hindi, long addresses and two people at once are no problem', static function () use ($owner, $fields): void {
    $long = '/exam/' . str_repeat('a', 300);
    $answer = $owner->send('POST', '/admin/seo/rankings', ['text' => "\u{A0}\"पाठ\"\u{A0}\nहिंदी पाठ, /shop\nlong\t$long"]);
    same([201, 2, [3]], [$answer['status'], $answer['data']['added'] ?? null, array_column($answer['data']['refused'] ?? [], 'line')]);
    same(['हिंदी पाठ', 'पाठ'], Db::column('SELECT phrase FROM seo_keywords ORDER BY id DESC LIMIT 2'));
    $id = Db::value("SELECT id FROM seo_keywords WHERE phrase = 'पाठ'");
    check(isset($fields($owner->send('PATCH', "/admin/seo/rankings/$id", ['wanted_page' => $long]))['wanted_page']), 'an address that is too long');
    $answers = sendTwiceAtOnce($owner, ['POST', '/admin/seo/rankings', ['text' => 'same word']], 'seo_keywords');
    same([[201, 201], 1, 1], [array_column($answers, 'status'), array_sum(array_column(array_column($answers, 'data'), 'added')), array_sum(array_column(array_column($answers, 'data'), 'known'))], json_encode($answers));
});
