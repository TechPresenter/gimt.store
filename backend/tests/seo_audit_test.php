<?php
declare(strict_types=1);

require_once __DIR__ . '/integrations_fixtures.php';

use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Seo\Audit\Audit;
use Gimt\Seo\Audit\Fetcher;
use Gimt\Seo\Audit\JsonLdCheck;
use Gimt\Seo\Audit\PageReader;
use Gimt\Seo\Audit\Problems;
use Gimt\Seo\Audit\Rules;
use Gimt\Seo\SeoSettings;
use Gimt\Seo\StructuredData;
use Gimt\Support\Settings;

$log = Config::storage('stub-site.log');
$port = startStub(static fn (int $port): array => ['-S', "127.0.0.1:$port", __DIR__ . '/seo_site_stub.php'], ['STUB_LOG' => $log]);
$crawl = static function (string $origin): void {
    putenv("SEO_CRAWL_ORIGIN=$origin");
    Config::load(Config::root());
};
$crawl("http://127.0.0.1:$port");

$codes = static fn (string $html, array $answer = []): array => array_column(Rules::check(PageReader::read($html, '/x'), $answer + ['path' => '/x', 'ms' => 100, 'bytes' => 1000]), 0);
$found = static fn (int $audit, string $path): array => Db::column('SELECT i.code FROM seo_audit_issues i JOIN seo_audit_pages p ON p.id = i.page_id WHERE i.audit_id = ? AND p.path = ? ORDER BY i.code', [$audit, $path]);

test('rules on one page: what is missing, and nothing on a good page', static function () use ($codes): void {
    $text = '<p>' . str_repeat('Good books for all. ', 30) . '</p>';
    $good = '<html lang="en"><head><meta name="viewport" content="x"><title>Indian Polity by M. Laxmikanth | GIMT.Store</title><meta name="description" content="' . str_repeat('A useful book. ', 8) . '">'
        . '<link rel="canonical" href="http://localhost:3100/x"><meta property="og:title" content="t"><meta property="og:image" content="i"></head><body><main><h1>A</h1><h2>B</h2>' . $text . '<img src="/a.jpg" alt="" width="1" height="1"></main></body></html>';
    same([], $codes($good));
    same(['slowish', 'slow'], [$codes($good, ['ms' => 900])[0], $codes($good, ['ms' => 2500])[0]]);
    same(['too_big'], $codes($good, ['bytes' => 3_000_000]));
    same(['title_missing', 'description_missing', 'canonical_missing', 'h1_missing', 'thin_content', 'image_alt', 'image_unsized', 'og_missing', 'insecure_content', 'viewport_missing', 'lang_missing'], $codes('<body><img src="http://x.example/a.jpg"><p>Hi</p></body>'));
    $long = preg_replace(['#<title>.*?</title>#', '#name="description" content="[^"]*"#'], ['<title>' . str_repeat('Wide Words ', 12) . '</title>', 'name="description" content="' . str_repeat('Many words here. ', 20) . '"'], $good);
    same(['title_long', 'description_long'], $codes($long));
    same([], $codes($long, ['path' => '/x?page=2']), 'said once, for the first page');
    same(['canonical_broken'], $codes(str_replace('http://localhost:3100/x', 'https://elsewhere.example/', $good)));
    same(['heading_order'], $codes(str_replace('h2>', 'h4>', $good)));
    same([], $codes(str_replace('<title>', '<meta name="robots" content="noindex"><title>', $good) . '<h1>2</h1>'), 'hidden pages are left alone');
});

test('links in the menu are not links in the text; other websites and scripts are left out', static function (): void {
    $facts = PageReader::read('<header><a href="/menu">m</a><h2>Not a heading of the page</h2></header><main><a href="/text?utm=1">t</a><a href="sub?page=3">s</a><a href="mailto:a@b.in">x</a><a href="//other.example/y">o</a><a href="#top">#</a></main>', '/dir/x');
    same([['/text', '/dir/sub?page=3'], ['/menu'], []], [$facts['links'], $facts['menu'], $facts['headings']]);
});

test('structured data is checked against the fields Google needs', static function (): void {
    $check = static fn (array $node): array => array_column(array_filter(JsonLdCheck::page([json_encode(['@context' => 'https://schema.org'] + $node)])['findings'], static fn (array $f): bool => $f['level'] === 'missing'), 'text');
    same([], $check(['@type' => 'Product', 'name' => 'B', 'image' => 'i', 'offers' => ['@type' => 'Offer', 'price' => '99.00', 'priceCurrency' => 'INR']]));
    same(2, count($check(['@type' => 'Product', 'name' => 'B', 'image' => 'i', 'offers' => ['@type' => 'Offer', 'price' => '₹99', 'priceCurrency' => 'Rs']])));
    same(1, count($check(['@type' => 'Product', 'name' => 'B', 'image' => 'i'])));
    same(1, count($check(['@type' => 'BreadcrumbList', 'itemListElement' => [['position' => 1, 'name' => 'Home', 'item' => '/']]])));
    same('missing', JsonLdCheck::page(['{broken'])['findings'][0]['level']);
});

test('the structured data of the shop itself has no missing field', static function (): void {
    Db::insert('shipping_methods', ['code' => 'std', 'name' => 'Standard', 'base_charge' => 49, 'base_weight_grams' => 1000, 'per_500g_charge' => 20, 'free_above' => 499, 'eta_min_days' => 3, 'eta_max_days' => 6, 'is_active' => 1]);
    Settings::update(['address' => ['line1' => '1 Main Road', 'city' => 'Hisar', 'state' => 'Haryana', 'pincode' => '125001']]);
    $settings = SeoSettings::get('structured');
    $settings['local'] = ['is_active' => true, 'latitude' => 29.1, 'longitude' => 75.7, 'hours' => [['days' => ['Monday'], 'opens' => '09:00', 'closes' => '18:00']]] + $settings['local'];
    $data = StructuredData::all($settings);
    foreach (['organization', 'website', 'policies', 'local_business'] as $name) {
        same([], array_filter(JsonLdCheck::page([json_encode($data[$name])])['findings'], static fn (array $f): bool => $f['level'] === 'missing'), $name);
    }
});

test('only addresses of this shop are ever requested', static function (): void {
    same([null, null, null, null, '/a/b', '/a?page=2', '/', null], array_map(static fn (string $url): ?string => Fetcher::path($url), [
        'https://evil.example/x', 'http://localhost:8095/api', '//evil.example', 'file:///etc/passwd', '/a/./c/../b/', '/a?page=2&sort=x', 'http://localhost:3100', 'http://localhost:3100.evil.example/',
    ]));
    foreach (['http://localhost@evil.example/', 'http://evil.example#localhost:3100'] as $trick) {
        same(null, Fetcher::path($trick), $trick);
    }
});

test('a check reads the whole shop, survives loops and finds every mistake', static function () use ($log, $found): void {
    SeoSettings::save('audit', ['weekly' => false, 'max_pages' => 25, 'delay_ms' => 1]);
    $id = Audit::start(null);
    throws('conflict', static fn () => Audit::start(null));
    Audit::work($id, 0.05); // interrupted after a moment …
    $early = Db::value('SELECT pages_done FROM seo_audits WHERE id = ?', [$id]);
    for ($i = 0; $i < 40 && Audit::running() !== null; $i++) {
        Audit::work($id, 2); // … and continued by somebody else
    }
    $audit = Db::one('SELECT * FROM seo_audits WHERE id = ?', [$id]);
    same(['finished', 25], [$audit['status'], $audit['pages_done']], "started with $early pages; the endless calendar ends at the limit");

    $requests = file($log, FILE_IGNORE_NEW_LINES);
    $pages = array_filter($requests, static fn (string $line): bool => str_starts_with($line, 'GET ') && !preg_match('#GET /(robots|sitemap|crash|flaky)#', $line));
    same(count($pages), count(array_unique($pages)), 'no page is read twice');
    same([], preg_grep('#/private|file\.zip|sort=#', $requests), 'closed, foreign and repeated addresses are left alone');
    same([], preg_grep('#GimtSeoAudit#', $requests, PREG_GREP_INVERT), 'the robot gives its name');

    same(['broken_link', 'image_alt', 'image_heavy', 'image_unsized', 'link_to_redirect'], array_values(array_unique($found($id, '/'))));
    same(['heading_order', 'title_duplicate'], $found($id, '/category'));
    same(['jsonld_advice', 'jsonld_error', 'title_duplicate'], $found($id, '/good'));
    same(['page_missing'], $found($id, '/gone'));
    same(['page_error'], $found($id, '/crash'));
    same([], array_intersect(['page_error'], $found($id, '/flaky')), 'an error that is gone at the second try is not reported');
    same(['/missing'], Db::column("SELECT detail FROM seo_audit_issues WHERE audit_id = ? AND code = 'broken_link'", [$id]), 'only the missing page counts as a dead link');
    same(['redirect_chain'], $found($id, '/old'));
    same(['redirect_loop'], $found($id, '/loop-a'));
    same(['redirect_in_sitemap'], $found($id, '/moved'));
    same(['noindex_in_sitemap'], $found($id, '/hidden'));
    same(['blocked_by_robots'], $found($id, '/private/x'));
    check(in_array('h1_multiple', $found($id, '/orphan'), true), 'two headings');
    check($audit['score'] > 0 && $audit['score'] < 100 && $audit['high'] > 0, "score {$audit['score']}");
    same([200, null], array_values(Db::one("SELECT status, score FROM seo_audit_pages WHERE audit_id = ? AND path = '/book/sample'", [$id])), 'a file only has to open');
    foreach (Db::column('SELECT DISTINCT code FROM seo_audit_issues') as $code) {
        check(isset(Problems::ALL[$code]), "$code is explained");
    }
});

test('the next check says what is new and what is fixed', static function () use ($found): void {
    $first = Db::value('SELECT MAX(id) FROM seo_audits');
    Db::exec("DELETE FROM seo_audit_issues WHERE audit_id = ? AND code = 'title_duplicate'", [$first]);
    Db::insert('seo_audit_issues', ['audit_id' => $first, 'page_id' => Db::value("SELECT id FROM seo_audit_pages WHERE audit_id = ? AND path = '/good'", [$first]), 'code' => 'slow']);
    $id = Audit::start(null, 200);
    Db::update('seo_audits', ['max_pages' => 25], ['id' => $id]);
    while (Audit::running() !== null) {
        Audit::work($id, 5);
    }
    $problems = json_decode(Db::value('SELECT problems FROM seo_audits WHERE id = ?', [$id]), true);
    same(['count' => 2, 'new' => 2, 'fixed' => 0], $problems['title_duplicate']);
    same(1, $problems['slow']['fixed']);
    same(0, $problems['redirect_loop']['new']);
});

test('two workers never share a check, a stopped check stays stopped, a dead shop ends it', static function () use ($crawl): void {
    $id = Audit::start(null);
    Db::exec('UPDATE seo_audits SET claimed_until = NOW() + INTERVAL 60 SECOND WHERE id = ?', [$id]);
    Audit::work($id, 1);
    same('queued', Db::value('SELECT status FROM seo_audits WHERE id = ?', [$id]));
    Db::update('seo_audits', ['claimed_until' => null], ['id' => $id]);
    Audit::work($id, 0.2);
    Audit::stop($id);
    Audit::work($id, 1);
    same('stopped', Db::value('SELECT status FROM seo_audits WHERE id = ?', [$id]));

    $crawl('http://127.0.0.1:9');
    $id = Audit::start(null);
    Db::update('seo_audits', ['failures' => 4], ['id' => $id]);
    Audit::work($id, 30);
    $audit = Db::one('SELECT status, message FROM seo_audits WHERE id = ?', [$id]);
    check($audit['status'] === 'failed' && str_contains($audit['message'], 'did not answer'), json_encode($audit));
});
