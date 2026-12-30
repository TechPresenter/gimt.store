<?php
declare(strict_types=1);

require_once __DIR__ . '/seo_fixtures.php';

use Gimt\Core\App;
use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Core\FileCache;
use Gimt\Core\Request;
use Gimt\Seo\Backlinks\Checker;
use Gimt\Seo\Backlinks\Links;
use Gimt\Seo\Backlinks\VisitLinks;
use Gimt\Seo\Backlinks\Web;
use Gimt\Seo\Job;
use Gimt\Seo\Jobs;
use Gimt\Support\Integrations;

$owner = signIn('super_admin');
$manager = signIn('manager');
setEnvironment(['APP_URL' => 'https://www.gimt.example']);
$upload = static function (string $content, array $form = [], bool $isTest = true) use ($manager): array {
    file_put_contents($file = Config::storage('links.csv'), $content);
    $upload = ['name' => 'links.csv', 'type' => 'text/csv', 'tmp_name' => $file, 'error' => UPLOAD_ERR_OK, 'size' => strlen($content)];
    $response = App::handle(new Request('POST', '/api/v1/admin/seo/backlinks/import', $isTest ? ['dry_run' => '1'] : [], $form, ['x-gimt-client' => 'web'], $manager->cookies, ['file' => $upload]));
    return ['status' => $response->status] + json_decode($response->content(), true);
};
$zip = static function (array $files): string {
    $data = $list = '';
    foreach ($files as $name => $text) {
        $packed = gzdeflate($text);
        $head = pack('vvvvvVVVvv', 20, 0, 8, 0, 0, crc32($text), strlen($packed), strlen($text), strlen($name), 0);
        $list .= "PK\x01\x02" . pack('v', 20) . $head . pack('vvvVV', 0, 0, 0, 0, strlen($data)) . $name;
        $data .= "PK\x03\x04$head$name$packed";
    }
    return $data . $list . "PK\x05\x06" . pack('vvvvVVv', 0, 0, count($files), count($files), strlen($list), strlen($data), 0);
};
$link = static fn (string $url): ?array => Db::one('SELECT * FROM seo_backlinks WHERE url = ? AND is_removed = 0', [$url]);

test('a link is entered by hand, and wrong addresses are explained', static function () use ($owner, $link): void {
    $answer = $owner->send('POST', '/admin/seo/backlinks', ['url' => 'https://www.Blog.example/post?id=1#top', 'target' => 'https://gimt.example/shop/']);
    $row = $answer['data'];
    same([201, 'https://www.blog.example/post?id=1', 'blog.example', '/shop', 'waiting', 'hand', null], [$answer['status'], $row['url'], $row['domain'], $row['target'], $row['state'], $row['source'], $row['kind']]);
    same([200, 1], [$owner->send('POST', '/admin/seo/backlinks', ['url' => 'https://www.blog.example/post?id=1'])['status'], Db::value('SELECT COUNT(*) FROM seo_backlinks')], 'known already');
    foreach (['http://127.0.0.1/x', 'http://localhost/x', 'https://a:b@blog.example/', 'https://www.gimt.example/shop', 'blog', 'http://blog.example:3306/'] as $url) {
        check(isset($owner->send('POST', '/admin/seo/backlinks', ['url' => $url])['error']['fields']['url']), $url);
    }
    check(isset($owner->send('POST', '/admin/seo/backlinks', ['url' => 'https://blog.example/2', 'target' => 'https://evil.example/x'])['error']['fields']['target']), 'another shop');
});

test('a link that staff removed stays away until somebody enters it again', static function () use ($owner, $upload, $link): void {
    $id = $link('https://www.blog.example/post?id=1')['id'];
    same(200, $owner->send('DELETE', "/admin/seo/backlinks/$id")['status']);
    same([0, 404], [$owner->send('GET', '/admin/seo/backlinks')['meta']['total'], $owner->send('DELETE', "/admin/seo/backlinks/$id")['status']]);
    $answer = $upload("Source url,Target url\nhttps://www.blog.example/post?id=1,https://www.gimt.example/shop\n", [], false)['data'];
    same([0, 0, 1], [$answer['added'], $answer['known'], $answer['removed']]);
    same(null, $link('https://www.blog.example/post?id=1'));
    same([201, $id], [($a = $owner->send('POST', '/admin/seo/backlinks', ['url' => 'https://www.blog.example/post?id=1', 'target' => '/shop']))['status'], $a['data']['id']]);
});

test('exports of different tools are recognised, checked and only then saved', static function () use ($owner, $upload, $zip, $link): void {
    $csv = "\xEF\xBB\xBFLinking page,Last crawled\r\nhttps://news.example/a,2026-11-02\r\nhttps://news.example/b,2026-11-03\r\nhttp://10.0.0.1/x,2026-11-03\r\nhttps://www.gimt.example/own,2026-11-03\r\n\r\nhttps://news.example/a,2026-10-01\r\n";
    $test = $upload($csv, ['source' => 'google'])['data'];
    same([true, ['Linking page', 'Last crawled'], ['url' => 'Linking page', 'target' => null, 'anchor' => null, 'seen' => 'Last crawled'], null, 5, 2, 2], [$test['is_test'], $test['headers'], $test['columns'], $test['problem'], $test['rows'], $test['added'], $test['refused_count']]);
    same([[4, 'http://10.0.0.1/x'], [5, 'https://www.gimt.example/own']], array_map(static fn (array $r): array => [$r['line'], $r['text']], $test['refused']));
    same(['Linking page' => 'https://news.example/a', 'Last crawled' => '2026-11-02'], $test['sample'][0]);
    same(null, $link('https://news.example/a'), 'a test saves nothing');
    same([2, 0], [($a = $upload($csv, ['source' => 'google'], false)['data'])['added'], $a['known']]);
    same(['google', '', '2026-11-02 00:00:00'], [($row = $link('https://news.example/a'))['source'], $row['target'], $row['first_seen_at']]);
    same([0, 2], [($a = $upload($csv, [], false)['data'])['added'], $a['known']], 'the second time');

    // The page of the shop is learned from another list; the row without it is replaced.
    $a = $upload("Source url;Anchor text;Target url\nhttps://news.example/a;Buy books;https://gimt.example/shop\nhttps://news.example/a;Exam;https://gimt.example/exam/upsc\n", ['source' => 'bing'], false)['data'];
    same([2, ['/exam/upsc', '/shop']], [$a['added'], Db::column("SELECT target FROM seo_backlinks WHERE url = 'https://news.example/a' ORDER BY target")]);

    // Columns with unknown names are found by their content; a list without a header works as well.
    $strange = $upload("Seite,Ziel,Text\nhttps://de.example/1,https://www.gimt.example/shop,Bücher\nhttps://de.example/2,https://www.gimt.example/,Laden\n")['data'];
    same([['url' => 'Seite', 'target' => 'Ziel', 'anchor' => null, 'seen' => null], 2], [$strange['columns'], $strange['added']]);
    $chosen = $upload("Seite,Ziel,Text\nhttps://de.example/1,https://www.gimt.example/shop,Bücher\n", ['columns' => ['url' => 'Seite', 'anchor' => 'Text']], false)['data'];
    same([1, 'Bücher', ''], [$chosen['added'], ($row = $link('https://de.example/1'))['anchor'], $row['target']]);
    same(2, $upload("https://plain.example/1\nhttps://plain.example/2\n")['data']['added']);

    $both = $upload($zip(['Links/Latest links.csv' => "Linking page,Last crawled\nhttps://zip.example/1,2026-12-01\n", 'readme.txt' => 'no', 'more.csv' => "Linking page\nhttps://zip.example/2\n"]), [], false);
    same([200, 2], [$both['status'], $both['data']['added']], json_encode($both));

    // What cannot be used is explained.
    $summary = $upload("Site,Linking pages,Target pages\nnews.example,20,3\n");
    check($summary['status'] === 200 && str_contains($summary['data']['problem'], 'Latest links'), json_encode($summary));
    $unknown = $upload("A,B\n1,2\n");
    check(str_contains($unknown['data']['problem'], 'Choose the column'), json_encode($unknown));
    same([422, true], [($u = $upload("A,B\n1,2\n", [], false))['status'], isset($u['error']['fields']['columns.url'])]);
    $bad = $zip(['a.csv' => "Linking page\nhttps://zip.example/3\n"]);
    $large = substr_replace($zip(['a.csv' => str_repeat('x', 100_000)]), pack('V', 50), strpos($zip(['a.csv' => str_repeat('x', 100_000)]), "PK\x01\x02") + 24, 4); // claims to be small
    foreach ([substr($bad, 0, -30), substr_replace($bad, 'xxxx', 40, 4), $zip(['a.txt' => 'x']), "PK\x03\x04", $large, "\n\n"] as $i => $broken) {
        same(422, $upload($broken)['status'], "broken file $i");
    }
    same(422, $upload("Linking page\n" . implode("\n", array_map(static fn (int $n): string => "https://many.example/$n", range(1, 20_060))))['status'], 'too many lines');
});

test('many links are saved in reasonable time', static function () use ($upload, $owner): void {
    $started = microtime(true);
    $a = $upload("Source url,Anchor text,Target url\n" . implode("\n", array_map(static fn (int $n): string => 'https://site' . $n % 900 . ".example/page/$n,Word " . $n % 50 . ',https://gimt.example/shop', range(1, 20_000))), [], false)['data'];
    same([20_000, 20_000], [$a['rows'], $a['added']]);
    check(($seconds = microtime(true) - $started) < 20, "import took $seconds s");
    $started = microtime(true);
    $data = $owner->send('GET', '/admin/seo/backlinks/overview')['data'];
    check($data['links'] > 20_000 && ($seconds = microtime(true) - $started) < 1.5, "overview took $seconds s");
    Db::exec("DELETE FROM seo_backlinks WHERE url LIKE 'https://site%'");
});

// From here on: other websites on a port of this computer, and the shop itself on the same one.
$file = Config::storage('web.json');
$port = startStub(static fn (int $port): array => [__DIR__ . '/seo_web_stub.php', (string) $port, $file]);
setEnvironment(['SEO_CRAWL_ORIGIN' => "http://127.0.0.1:$port"]);
$web = new Web(static fn (string $host): array => $host === 'dead.example' ? [] : ['93.184.216.34'], static fn () => stream_socket_client("tcp://127.0.0.1:$port", $code, $error, 5));
$pages = static function (array $pages) use ($file): void {
    $shop = ['www.gimt.example/shop' => ['status' => 200], 'www.gimt.example/' => ['status' => 200], 'www.gimt.example/exam/upsc' => ['status' => 200]];
    file_put_contents($file, json_encode($shop + array_map(static fn (string|array $page): array => is_array($page) ? $page : ['status' => 200, 'body' => $page], $pages)));
    FileCache::forget('links:robots');
};
$add = static function (string $url, string $target = '/shop', string $source = 'hand') use ($link): array {
    Links::add([Links::clean(['url' => $url, 'target' => $target])], $source);
    return $link($url);
};
$check = static function (string $url) use ($web, $link): ?array {
    (new Checker($web))->check($link($url));
    return $link($url);
};

test('the checker sees new, changed, lost and returned links', static function () use ($pages, $add, $check): void {
    $a = '<a href="https://www.gimt.example/shop">All books</a>';
    $pages(['live.example/' => $a, 'live.example/ad' => '<a rel="sponsored" href="https://gimt.example/shop">Ad</a>']);
    $add('https://live.example/');
    $add('https://live.example/ad');
    $row = $check('https://live.example/');
    same(['live', 'follow', 'All books', null, 0, 200], [$row['state'], $row['kind'], $row['anchor'], $row['message'], $row['failures'], $row['target_status']]);
    $days = (strtotime($row['next_check_at']) - time()) / 86400;
    check($days > 12.9 && $days < 15.1, "next check in $days days");
    same('sponsored', $check('https://live.example/ad')['kind']);

    $pages(['live.example/' => '<a href="https://www.gimt.example/offers">Offers</a>', 'live.example/ad' => ['status' => 410]]);
    $lost = $check('https://live.example/');
    check($lost['state'] === 'lost' && $lost['lost_at'] !== null && str_contains($lost['message'], '/offers'), json_encode($lost));
    check(str_contains($check('https://live.example/ad')['message'], 'no longer exists'), 'the page is gone');
    $pages(['live.example/' => $a]);
    same(['live', null, null], [($back = $check('https://live.example/'))['state'], $back['lost_at'], $back['message']]);
});

test('a website that does not answer is asked again before anybody is alarmed', static function () use ($pages, $add, $check): void {
    $pages(['shaky.example/' => '<a href="https://gimt.example/shop">x</a>']);
    $add('https://shaky.example/');
    $check('https://shaky.example/');
    $pages(['shaky.example/' => ['status' => 503]]);
    foreach ([['live', 1, 1], ['live', 2, 3], ['unreachable', 3, 14]] as [$state, $failures, $days]) {
        $row = $check('https://shaky.example/');
        same([$state, $failures], [$row['state'], $row['failures']]);
        check(abs((strtotime($row['next_check_at']) - time()) / 86400 - $days) < 1.1, "next in $days days: {$row['next_check_at']}");
        check(str_contains($row['message'], '503'), $row['message']);
    }
    $pages(['shaky.example/' => ['status' => 403]]);
    check(str_contains($check('https://shaky.example/')['message'], 'does not let programs'), '403');
    $add('https://dead.example/');
    check(($row = $check('https://dead.example/'))['state'] === 'unreachable' && str_contains($row['message'], 'No website'), $row['message']);
});

test('robots.txt of the other website counts', static function () use ($pages, $add, $check, $file): void {
    $pages(['closed.example/robots.txt' => ['status' => 200, 'headers' => ['Content-Type' => 'text/plain'], 'body' => "User-agent: *\nDisallow: /private\n"], 'closed.example/private/1' => '<a href="https://gimt.example/shop">x</a>', 'closed.example/open' => '<a href="https://gimt.example/shop">x</a>']);
    @unlink("$file.log");
    $add('https://closed.example/private/1');
    $add('https://closed.example/open');
    $row = $check('https://closed.example/private/1');
    check($row['state'] === 'unreachable' && str_contains($row['message'], 'robots.txt'), json_encode($row));
    same('live', $check('https://closed.example/open')['state']);
    $asked = array_map(static fn (string $line): string => ($r = json_decode($line, true))['host'] . $r['path'], file("$file.log"));
    same(['closed.example/robots.txt', 'www.gimt.example/shop', 'closed.example/open', 'www.gimt.example/shop'], $asked, 'robots.txt is read once, the closed page never');
});

test('the page of the shop is learned from the page with the link', static function () use ($pages, $add, $check, $link): void {
    $pages(['list.example/' => '<a href="https://gimt.example/shop">Books</a> <a href="https://gimt.example/exam/upsc">UPSC</a>', 'none.example/' => 'Nothing here', 'none.example/visit' => 'Nothing here', 'long.example/' => ['status' => 200, 'how' => 'big'], 'pdf.example/' => ['status' => 200, 'headers' => ['Content-Type' => 'application/pdf'], 'body' => 'x']]);
    $add('https://list.example/', '', 'google');
    $check('https://list.example/');
    same([['/exam/upsc', 'live', 'google', 'UPSC'], ['/shop', 'live', 'google', 'Books']], array_map('array_values', Db::all("SELECT target, state, source, anchor FROM seo_backlinks WHERE domain = 'list.example' ORDER BY target")));
    $add('https://none.example/', '', 'google');
    $add('https://none.example/visit', '/shop', 'visits');
    $add('https://long.example/');
    $add('https://pdf.example/');
    same(['lost', 'unreachable', 'unreachable', 'unreachable'], array_map(static fn (string $url): string => $check($url)['state'], ['https://none.example/', 'https://none.example/visit', 'https://long.example/', 'https://pdf.example/']));
    check(str_contains($link('https://none.example/visit')['message'], 'do not tell'), 'why it is not known');
});

test('links to pages that are gone are listed with the page that was meant, until a redirect exists', static function () use ($pages, $add, $check, $owner): void {
    makeProduct(['name' => 'NCERT Science Class 10', 'slug' => 'ncert-science-class-10']);
    $pages(['old.example/' => '<a href="https://gimt.example/product/ncert-science-class-9-10">Science</a>']);
    $add('https://old.example/', '/product/ncert-science-class-9-10');
    same([404, 'live'], [($row = $check('https://old.example/'))['target_status'], $row['state']]);
    $list = $owner->send('GET', '/admin/seo/backlinks?state=missing');
    same([1, true, '/product/ncert-science-class-10'], [$list['meta']['total'], $list['data'][0]['is_missing'], $list['data'][0]['suggestion']['path']]);
    same(1, $owner->send('GET', '/admin/seo/backlinks/overview')['data']['missing']);
    same(201, $owner->send('POST', '/admin/seo/redirects', ['from_path' => $list['data'][0]['target'], 'to_path' => $list['data'][0]['suggestion']['path']])['status']);
    same([0, 0], [$owner->send('GET', '/admin/seo/backlinks?state=missing')['meta']['total'], $owner->send('GET', '/admin/seo/backlinks/overview')['data']['missing']]);
});

test('every minute some links are checked, never two of one website, and nothing on a computer at home', static function () use ($pages, $add, $web, $file): void {
    Db::exec('DELETE FROM seo_backlinks');
    $pages([]);
    foreach (range(1, 3) as $i) {
        $add("https://same.example/$i");
    }
    foreach (range(1, 8) as $i) {
        $add("https://turn$i.example/");
    }
    $turn = static function () use ($web): int {
        $job = Job::claim('links', 60);
        for ($steps = 1; Checker::step($job, $web); $steps++) {
        }
        $job->release();
        return $steps;
    };
    same([5, 5], [$turn(), Db::value('SELECT COUNT(*) FROM seo_backlinks WHERE checked_at IS NOT NULL')]);
    same(1, Db::value("SELECT COUNT(*) FROM seo_backlinks WHERE domain = 'same.example' AND checked_at IS NOT NULL"));
    same(1, $turn(), 'the next ones follow in the next minute');
    same(5, Db::value('SELECT COUNT(*) FROM seo_backlinks WHERE checked_at IS NOT NULL'));
    Job::find('links')->wake();
    $turn();
    same([9, 1], [Db::value('SELECT COUNT(*) FROM seo_backlinks WHERE checked_at IS NOT NULL'), Db::value("SELECT COUNT(*) FROM seo_backlinks WHERE domain = 'same.example' AND checked_at IS NOT NULL")]);
    setEnvironment(['APP_URL' => 'http://localhost:3100']);
    Job::find('links')->wake();
    Db::exec('UPDATE seo_backlinks SET next_check_at = NOW(), checked_at = NULL');
    $turn();
    same(0, Db::value('SELECT COUNT(*) FROM seo_backlinks WHERE checked_at IS NOT NULL'));
    setEnvironment(['APP_URL' => 'https://www.gimt.example']);
});

test('visits from other websites join the list, not more than some each day', static function () use ($link): void {
    $visit = static fn (int $n, string $referrer, string $channel = 'referral'): int => Db::insert('visit_sessions', ['token' => str_pad((string) $n, 22, 'a'), 'visitor' => str_pad((string) $n, 22, 'b'), 'day' => '2026-12-20', 'started_at' => '2026-12-20 10:00:00', 'last_at' => '2026-12-20 10:00:00', 'channel' => $channel, 'source' => 'x', 'referrer' => $referrer, 'device' => 'phone', 'browser' => 'Chrome', 'os' => 'Android', 'landing' => '/shop', 'exit_path' => '/shop']);
    $visit(1, 'https://forum.example/thread/5');
    $visit(2, 'https://forum.example/thread/5');
    $visit(3, 'https://www.google.com/', 'search');
    $visit(4, 'http://192.168.0.5/router');
    $visit(5, 'android-app://com.example/');
    same(1, Jobs::run(5, 'visits') + 1, 'one step is enough');
    same(['visits', '/shop', 'waiting', '2026-12-20 10:00:00'], [($row = $link('https://forum.example/thread/5'))['source'], $row['target'], $row['state'], $row['first_seen_at']]);
    same(1, Db::value("SELECT COUNT(*) FROM seo_backlinks WHERE source = 'visits'"));
    foreach (range(10, 80) as $n) {
        $visit($n, "https://spam$n.example/");
    }
    Job::find('visits')->wake();
    Jobs::run(5, 'visits');
    same(51, Db::value("SELECT COUNT(*) FROM seo_backlinks WHERE source = 'visits'"), 'invented visits cannot flood the list');
});

test('Bing: the key stays secret, the shop is found, and its links are fetched page by page', static function () use ($owner, $manager, $link): void {
    $log = Config::storage('bing.log');
    $port = startStub(static fn (int $port): array => ['-S', "127.0.0.1:$port", __DIR__ . '/seo_bing_stub.php'], ['STUB_LOG' => $log]);
    setEnvironment(['BING_API' => "http://127.0.0.1:$port/webmaster/api.svc/json"]);
    $mode = static fn (string $mode): int|false => file_put_contents("$log.mode", $mode);
    $key = 'abcdef0123456789abcdef0123456789';
    $check = static fn (): array => $owner->send('POST', '/admin/seo/bing/check')['data'];
    same([409, 409], [$owner->send('POST', '/admin/seo/bing/check')['status'], $owner->send('POST', '/admin/seo/sync/bing')['status']]);
    same([403, 422], [$manager->send('PUT', '/admin/seo/bing', ['api_key' => $key])['status'], $owner->send('PUT', '/admin/seo/bing', ['api_key' => 'short'])['status']]);
    $saved = $owner->send('PUT', '/admin/seo/bing', ['api_key' => $key])['data'];
    same([true, '6789', '', null], [$saved['connection']['has_api_key'], $saved['connection']['api_key_ending'], $saved['site'], $saved['found']]);
    same(null, $manager->send('GET', '/admin/seo/bing')['data']['connection']['api_key_ending']);
    foreach (['bad_key' => 'does not accept this key', 'none' => 'not in the Bing account', 'unverified' => 'not verified', 'throttled' => 'no more requests', 'broken' => 'has a problem'] as $case => $words) {
        $mode($case);
        $answer = $check();
        check(!$answer['ok'] && str_contains($answer['message'], $words), "$case: {$answer['message']}");
    }
    $mode('');
    same([true, 'https://www.gimt.example/'], [($a = $check())['ok'], $a['site']]);

    same(200, $owner->send('POST', '/admin/seo/sync/bing')['status']);
    same(['bing', '/shop', 'Word 1'], [($row = $link('https://bing1.example/a'))['source'], $row['target'], $row['anchor']]);
    same(['https://bing1.example/a', 'https://bing2.example/a', 'https://bing3.example/a'], Db::column("SELECT url FROM seo_backlinks WHERE source = 'bing' ORDER BY url"), 'two result pages and two pages of the shop');
    same(4, $owner->send('GET', '/admin/seo/bing')['data']['found'], 'one of them is a page of the shop itself');
    $asked = array_map(static fn (string $line): array => json_decode($line, true), file($log));
    $links = array_values(array_filter($asked, static fn (array $r): bool => $r['method'] === 'GetUrlLinks'));
    same(['"https:\/\/www.gimt.example\/shop"', 'https://www.gimt.example/', '0'], [$links[0]['query']['link'], $links[0]['query']['siteUrl'], $links[0]['query']['page']]);
    same(0, Jobs::run(3, 'bing'), 'once a week');

    $mode('empty');
    $owner->send('POST', '/admin/seo/sync/bing');
    same(0, $owner->send('GET', '/admin/seo/bing')['data']['found'], 'Bing often returns no link data');
    $mode('throttled');
    same(true, str_contains($owner->send('POST', '/admin/seo/sync/bing')['data']['message'], 'no more requests'));
    check(!str_contains(writtenDown(), $key), 'the key is written nowhere');
    $gone = $owner->send('DELETE', '/admin/seo/bing')['data'];
    same([false, null, 404], [$gone['connection']['has_api_key'], Integrations::row('bing'), $owner->send('DELETE', '/admin/seo/bing')['status']]);
});

test('lists are filtered, downloaded and changed together', static function () use ($owner, $link): void {
    Db::exec("DELETE FROM seo_backlinks WHERE source = 'hand'");
    Db::exec("UPDATE seo_backlinks SET state = 'live', kind = 'nofollow' WHERE url = 'https://bing1.example/a'");
    Db::exec("UPDATE seo_backlinks SET state = 'live', kind = 'follow' WHERE url = 'https://bing2.example/a'");
    Db::exec("UPDATE seo_backlinks SET state = 'lost', lost_at = NOW() WHERE url = 'https://bing3.example/a'");
    same([1, 1, 1, 3], array_map(static fn (string $q): int => $owner->send('GET', "/admin/seo/backlinks?$q")['meta']['total'], ['kind=nofollow', 'state=lost', 'domain=bing2.example', 'source=bing']));
    $data = $owner->send('GET', '/admin/seo/backlinks/overview')['data'];
    same([2, 1, 1, 50.0], [$data['live'], $data['lost'], $data['lost_30d'], (float) $data['follow_share']]);
    same([26, 1], [count($data['series']), end($data['series'])['lost']]);
    same(3, count(csvRows($owner, '/admin/seo/backlinks?source=bing&format=csv')));
    $ids = Db::column("SELECT id FROM seo_backlinks WHERE source = 'bing'");
    same(3, $owner->send('POST', '/admin/seo/backlinks/bulk', ['ids' => $ids, 'action' => 'delete'])['data']['changed']);
    same([0, 422, 404], [$owner->send('GET', '/admin/seo/backlinks?source=bing')['meta']['total'], $owner->send('POST', '/admin/seo/backlinks/bulk', ['ids' => $ids, 'action' => 'burn'])['status'], $owner->send('POST', "/admin/seo/backlinks/{$ids[0]}/check")['status']]);
    setEnvironment(['APP_URL' => 'http://localhost:3100']);
    same([409, 409], [$owner->send('POST', '/admin/seo/backlinks/' . $link('https://forum.example/thread/5')['id'] . '/check')['status'], $owner->send('POST', '/admin/seo/sync/links')['status']], 'on a computer at home');
});

setEnvironment(['APP_URL' => 'https://www.gimt.example']);

test('names of columns in any script can be chosen, and files with two bytes for a letter are read', static function () use ($upload): void {
    $a = $upload("नाम,लिंक,दुकान\nx,https://hindi.example/1,https://gimt.example/shop\n", ['columns' => ['url' => 'लिंक', 'target' => 'दुकान']])['data'];
    same([['url' => 'लिंक', 'target' => 'दुकान', 'anchor' => null, 'seen' => null], 1, 0], [$a['columns'], $a['added'], $a['refused_count']]);
    $a = $upload("\xFF\xFE" . mb_convert_encoding("Referring page URL\tTarget URL\tAnchor\r\nhttps://hindi.example/1\thttps://gimt.example/shop\tकिताब\r\n", 'UTF-16LE', 'UTF-8'))['data'];
    same([['Referring page URL', 'Target URL', 'Anchor'], 1, 'किताब'], [$a['headers'], $a['added'], $a['sample'][0]['Anchor']]);
});

test('the day a link was seen first stays when its page of the shop becomes known', static function () use ($link): void {
    Links::add([Links::clean(['url' => 'https://known.example/', 'seen' => '2025-01-05'])], 'google');
    Links::add([Links::clean(['url' => 'https://known.example/', 'target' => '/shop'])], 'bing');
    same(['/shop', '2025-01-05 00:00:00'], [($row = $link('https://known.example/'))['target'], $row['first_seen_at']]);
});

test('a robots.txt made to do harm is not followed', static function () use ($pages, $add, $check): void {
    $text = static fn (string $body): array => ['status' => 200, 'headers' => ['Content-Type' => 'text/plain'], 'body' => $body];
    $names = implode('', array_map(static fn (int $i): string => "User-agent: robot$i\n", range(1, 1500)));
    $path = '/b' . str_repeat('a', 400);
    $pages([
        'names.example/robots.txt' => $text($names . str_repeat("Allow: /\n", 5000)), 'names.example/' => 'x',
        'slow.example/robots.txt' => $text("User-agent: *\n" . str_repeat("Disallow: /*a*a*a*b\n", 4500)), "slow.example$path" => 'x',
        'many.example/robots.txt' => $text(implode('', array_map(static fn (int $i): string => "User-agent: robot$i\nDisallow: /\n\n", range(1, 1500)))), 'many.example/' => '<a href="https://gimt.example/shop">x</a>',
    ]);
    $started = microtime(true);
    foreach (['https://names.example/', "https://slow.example$path"] as $url) {
        $add($url);
        check(($row = $check($url))['state'] === 'unreachable' && str_contains($row['message'], 'too long to follow'), json_encode($row));
    }
    check(microtime(true) - $started < 8, 'it took too long');
    $add('https://many.example/');
    same('live', $check('https://many.example/')['state'], 'a long file with one rule for each robot is an ordinary one');
});

test('a page of the shop that is busy for a moment is not called gone', static function () use ($pages, $add, $check, $owner): void {
    $missing = static fn (): int => $owner->send('GET', '/admin/seo/backlinks?state=missing&domain=busy.example')['meta']['total'];
    $add('https://busy.example/', '/exam/ssc');
    foreach ([503 => 0, 410 => 1] as $status => $expected) {
        $pages(['busy.example/' => '<a href="https://gimt.example/exam/ssc">x</a>', 'www.gimt.example/exam/ssc' => ['status' => $status]]);
        same([$status, $expected], [$check('https://busy.example/')['target_status'], $missing()]);
    }
});

test('two people who save the same link at once are both answered', static function () use ($owner, $link): void {
    $answers = sendTwiceAtOnce($owner, ['POST', '/admin/seo/backlinks', ['url' => 'https://twice.example/', 'target' => '/shop']], 'seo_backlinks');
    $statuses = array_column($answers, 'status');
    sort($statuses);
    same([200, 201], $statuses, json_encode($answers));
    same([$link('https://twice.example/')['id']], array_values(array_unique(array_column(array_column($answers, 'data'), 'id'))));
});

test('deleted links make room on a full list, and only what was added is written down', static function () use ($owner): void {
    $post = static fn (string $url): int => $owner->send('POST', '/admin/seo/backlinks', ['url' => $url])['status'];
    $written = static fn (): int => Db::value("SELECT COUNT(*) FROM audit_logs WHERE action = 'seo_backlink.create'");
    Db::exec('DELETE FROM seo_backlinks');
    Db::exec("INSERT INTO seo_backlinks (url, url_hash, domain, target, source, first_seen_at, last_seen_at) SELECT CONCAT('https://full.example/', seq), SHA1(CONCAT('https://full.example/', seq)), 'full.example', '', 'file', NOW(), NOW() FROM seq_1_to_" . Links::MAX);
    $before = $written();
    same([409, 200, 0], [$post('https://new.example/'), $post('https://full.example/1'), $written() - $before]);
    Db::exec('UPDATE seo_backlinks SET is_removed = 1 WHERE id = (SELECT MIN(id) FROM seo_backlinks)');
    same([201, 1], [$post('https://new.example/'), $written() - $before]);
    Db::exec('DELETE FROM seo_backlinks');
});
