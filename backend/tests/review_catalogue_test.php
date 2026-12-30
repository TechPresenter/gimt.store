<?php
declare(strict_types=1);

use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Store\Catalog\SearchQuery;
use Gimt\Support\CategoryTree;
use Gimt\Support\Search\MeiliSearch;
use Gimt\Support\Search\SearchIndexer;

$at = static fn (int $offset): string => date('Y-m-d H:i:s', time() + $offset);
$category = static fn (string $name, string $slug, ?int $parent = null): int => Db::insert('categories', ['name' => $name, 'slug' => $slug, 'parent_id' => $parent]);
$books = $category('Books & Textbooks', 'rev-books');
$school = $category('School Books', 'rev-school', $books);
$ebooks = $category('E-books & Digital Learning', 'rev-ebooks');
$goods = $category('Stationery', 'rev-goods');
$essentials = $category('Student Essentials', 'rev-essentials');
$lunch = $category('Lunch Boxes', 'rev-lunch', $essentials);
$class = Db::insert('terms', ['type' => 'class', 'name' => 'Class 12', 'slug' => 'class-12']);

$ids = [];
$add = static function (string $name, int $category, int $sold = 0, array $values = []) use (&$ids): int {
    return $ids[$name] = makeProduct(['name' => $name, 'category_id' => $category, 'sold_count' => $sold] + $values);
};
foreach (["Lucent's General Knowledge 2026" => 9000, 'Higher Mathematics' => 800, 'Engineering Mathematics' => 700, 'Mathematics Practice Sets' => 600, 'Vedic Maths Tricks' => 1, 'Hindi Vyakaran' => 500, 'Hindi Grammar and Composition' => 400,
    'सामान्य हिंदी' => 1, 'गणित की किताब' => 1, 'General Knowledge Digest' => 300, 'Manorama GK Yearbook' => 1, 'Taxmann’s Students’ Guide to Income Tax' => 5, 'Indian Polity' => 50, 'Physics Textbook' => 900, 'C++ Primer' => 1, 'Let Us C' => 2, 'Concepts of Physics (H.C. Verma)' => 8000,
    'CA Foundation Accounting' => 1, 'Taxmann CA Inter Audit' => 1, 'NCERT Biology' => 100, 'Kalam: A Biography' => 5000, 'Bio Lab Kit' => 1] as $name => $sold) {
    $add($name, $school, $sold, ['is_book' => 1]);
}
foreach (['Camlin Sketch Pens' => 4000, 'Casio Calculator' => 3000, "Kid's Drawing Set" => 1, 'E-Book Reader Stand' => 20] as $name => $sold) {
    $add($name, $goods, $sold);
}
foreach (['Physics Quick Notes' => 10, 'UPSC Previous Papers' => 30] as $name => $sold) {
    $add($name, $ebooks, $sold, ['type' => 'digital', 'stock_qty' => 0]);
}
SearchIndexer::reindex();
$names = static fn (string $query): array => array_map(static fn (int $id): string => array_search($id, $ids, true), SearchQuery::run($query)->ids);
$visitor = new Browser('203.0.113.80');

test('e-book searches return digital products', static function () use ($names, $visitor): void {
    foreach (['ebooks', 'ebook', 'e-book', 'E-Books', 'e books'] as $query) {
        same(['UPSC Previous Papers', 'Physics Quick Notes', 'E-Book Reader Stand'], $names($query), $query);
    }
    same(['Physics Quick Notes'], $names('physics ebook'));
    same(['Physics Quick Notes'], $names('ebooks for physics'));
    same(['UPSC Previous Papers', 'Physics Quick Notes', 'E-Book Reader Stand'], $names('the ebooks for'));
    same('physics e-books', SearchQuery::run('phisics ebook')->didYouMean);
    same(['E-Book Reader Stand'], $names('e-book reader stand'), 'a thing named after e-books');
    same('Kalam: A Biography', $names('kalam ebook')[0], 'printed only');
    same('UPSC Previous Papers', $visitor->send('GET', '/products?q=ebooks')['data'][0]['name']);
});

test('a name that contains the typed words comes first', static function () use ($names): void {
    foreach (['सामान्य हिंदी' => 'सामान्य हिंदी', 'गणित की किताब' => 'गणित की किताब', 'vedic maths' => 'Vedic Maths Tricks', 'vedic math' => 'Vedic Maths Tricks', 'maths' => 'Vedic Maths Tricks', 'manorama gk' => 'Manorama GK Yearbook', 'bio' => 'Bio Lab Kit'] as $query => $name) {
        same([$name, null], [$names($query)[0] ?? null, SearchQuery::run($query)->didYouMean], $query);
    }
    $hindi = $names('हिंदी');
    same(['सामान्य हिंदी', 'Hindi Vyakaran', 'Hindi Grammar and Composition'], $hindi, 'both languages');
    same(['Vedic Maths Tricks', 'Higher Mathematics'], [$names('maths')[0], array_values(array_intersect($names('maths'), ['Higher Mathematics']))[0]]);
    same(['Bio Lab Kit', 'NCERT Biology', 'Kalam: A Biography'], $names('bio'), 'the subject before other words with these letters');
});

test('compounds and initials are found however they are written', static function () use ($names): void {
    foreach (['labkit' => 'Bio Lab Kit', 'text book' => 'Physics Textbook', 'Text Books' => 'Physics Textbook', 'sketchpen' => 'Camlin Sketch Pens', 'sketchpens' => 'Camlin Sketch Pens', 'hc verma' => 'Concepts of Physics (H.C. Verma)', 'H.C. Verma' => 'Concepts of Physics (H.C. Verma)'] as $query => $name) {
        $result = SearchQuery::run($query);
        same([$name, true], [$names($query)[0] ?? null, $result->isExact()], $query);
    }
});

test('results for some of the words say so, and filters do not count as "nothing found"', static function () use ($names, $visitor): void {
    $partial = static fn (string $query): array => array_intersect_key($visitor->send('GET', "/products?q=$query")['meta'], ['total' => 1, 'partial' => 1]);
    same([['total' => 1, 'partial' => true], ['total' => 0, 'partial' => false], ['total' => 1, 'partial' => false]], [$partial('indian polity rivals'), $partial('qqqq wwww'), $partial('indian polity')]);
    same(['Indian Polity'], $names('indian polity knowledge vyakaran 1999'), 'two words beat the products with one');

    $stored = static fn (): int => Db::value("SELECT last_results FROM search_queries WHERE term = 'indian polity'");
    same(1, $stored());
    foreach (['min_price=99999', 'brand=nope', 'type=digital'] as $filter) {
        same([0, 1], [$visitor->send('GET', "/products?q=indian polity&$filter")['meta']['total'], $stored()], $filter);
    }
});

test('names with an apostrophe match exactly', static function () use ($names, $visitor): void {
    foreach (["Lucent's General Knowledge 2026" => "Lucent's General Knowledge 2026", 'lucent’s general knowledge' => "Lucent's General Knowledge 2026", "Taxmann's Students' Guide" => 'Taxmann’s Students’ Guide to Income Tax', "kid's" => "Kid's Drawing Set"] as $query => $name) {
        same([$name, null], [$names($query)[0] ?? null, SearchQuery::run($query)->didYouMean], $query);
    }
    $visitor->send('GET', '/products?q=' . rawurlencode("Lucent's General Knowledge 2026"));
    same(1, Db::value("SELECT last_results FROM search_queries WHERE term = ?", ["lucent's general knowledge 2026"]));
});

test('short words match whole words first', static function () use ($names): void {
    same(['C++ Primer', 'Let Us C', 'Concepts of Physics (H.C. Verma)'], $names('c++'));
    same(['Let Us C', 'C++ Primer', 'Concepts of Physics (H.C. Verma)'], $names('c'));
    same(['CA Foundation Accounting', 'Taxmann CA Inter Audit', 'Camlin Sketch Pens', 'Casio Calculator'], $names('ca'));
});

test('words of two letters are found on servers that index only longer ones', static function () use ($add, $school): void {
    $names = static fn (string $query): array => array_map(static fn (int $id): string => Db::value('SELECT name FROM products WHERE id = ?', [$id]), SearchQuery::run($query)->ids);
    $add('Science 10', $school, 3, ['is_book' => 1]);
    SearchIndexer::reindex();
    check(str_contains(Db::value("SELECT search_text FROM products WHERE name = 'Manorama GK Yearbook'"), 'gk__'), 'written longer beside the name');
    same(['Manorama GK Yearbook', 'Manorama GK Yearbook'], [$names('gk')[0], $names('manorama gk')[0]]);
    same(['Science 10'], $names('science 10'));
    foreach (Db::column('SELECT short_description FROM products') as $text) {
        check(!str_contains((string) $text, '__'), 'nobody sees it');
    }
});

test('drafts of a class do not empty its suggestions', static function () use ($add, $class, $school, $visitor): void {
    $tag = static fn (int $product): int => Db::insert('product_terms', ['product_id' => $product, 'term_id' => $class]);
    foreach (range(1, 7) as $i) {
        $tag($add("Physics Reader $i", $school, $i, ['is_book' => 1]));
        $tag($add("Class 12 Draft $i", $school, 0, ['is_book' => 1, 'status' => 'draft']));
    }
    same(['Physics Reader 7', 6], [($found = $visitor->send('GET', '/search/suggest?q=class 12')['data']['products'])[0]['name'] ?? null, count($found)]);
});

test('popular searches: one visitor cannot push a text, the results page counts slowly', static function () use ($visitor): void {
    $server = new Browser('127.0.0.1');
    $popular = static fn (): array => (new Browser('203.0.113.81'))->send('GET', '/search/suggest')['data']['popular'];
    foreach (range(1, 4) as $_) {
        $server->send('GET', '/products?q=polity cheaper at rival-shop.example');
        $server->send('GET', '/products?q=polity');
    }
    same(['polity' => 1, 'polity cheaper at rival-shop.example' => 1], Db::pairs("SELECT term, hits FROM search_queries WHERE term LIKE 'polity%' ORDER BY term"));
    Db::exec("UPDATE search_queries SET hits = 50 WHERE term LIKE 'polity%'");
    same([['polity'], ['polity']], [$popular(), $visitor->send('GET', '/search/suggest?q=polity')['data']['popular']], 'only searches whose words all match');
    Db::exec('DELETE FROM rate_limits');
    $server->send('GET', '/products?q=polity');
    $visitor->send('GET', '/products?q=polity');
    $visitor->send('GET', '/products?q=polity');
    (new Browser('127.0.0.1'))->send('GET', '/products?q=polity', headers: ['x-forwarded-for' => '203.0.113.82']);
    same(53, Db::value("SELECT hits FROM search_queries WHERE term = 'polity'"), 'server, visitor, visitor behind the server');
});

test('Meilisearch tells when only some words matched', static function (): void {
    $stub = Config::storage('meili-stub.php');
    file_put_contents($stub, '<?php $q = json_decode(file_get_contents("php://input"), true); header("Content-Type: application/json");
        echo json_encode(["hits" => $q["matchingStrategy"] === "all" && str_contains($q["q"], "rival") ? [] : [["id" => 7]]]);');
    $socket = stream_socket_server('tcp://127.0.0.1:0');
    $address = stream_socket_get_name($socket, false);
    fclose($socket);
    $server = proc_open([PHP_BINARY, '-S', $address, $stub], [1 => ['file', "$stub.log", 'w'], 2 => ['file', "$stub.log", 'a']], $pipes);
    for ($i = 0; $i < 50 && !@stream_socket_client("tcp://$address", $code, $text, 0.1); $i++) {
        usleep(100_000);
    }
    Config::override(['meili.host' => "http://$address"]);
    try {
        [$all, $some] = [(new MeiliSearch())->search('polity'), (new MeiliSearch())->search('polity rival')];
        same([[[7], true], [[7], false]], [[$all->ids, $all->isExact()], [$some->ids, $some->isExact()]]);
    } finally {
        proc_terminate($server);
        proc_close($server);
    }
});

test('automatic replies carry nothing the sender typed', static function (): void {
    Db::exec('DELETE FROM email_outbox');
    $sender = new Browser('203.0.113.83');
    $bait = 'You won! prize-claim.example';
    $common = ['email' => 'victim@example.com', 'phone' => '9876543210', 'city' => 'Rewari', 'state' => 'Haryana'];
    $number = $sender->send('POST', '/bulk-quotes', $common + ['kind' => 'bulk_order', 'institution_name' => $bait, 'institution_type' => 'School', 'contact_name' => $bait, 'requirement' => "Open https://prize-claim.example/now"])['data']['quote_number'];
    same(200, $sender->send('POST', '/contact', $common + ['name' => $bait, 'subject' => $bait, 'message' => $bait])['status']);
    same(200, $sender->send('POST', '/vendors/apply', $common + ['company' => $bait, 'contact_name' => $bait, 'supplies' => $bait])['status']);
    $mails = Db::all("SELECT to_name, subject, html FROM email_outbox WHERE to_email = 'victim@example.com' ORDER BY id");
    same(3, count($mails));
    foreach ($mails as $mail) {
        check(!str_contains(implode(' ', $mail), 'prize-claim'), "\"{$mail['subject']}\" repeats the sender's text");
    }
    check(str_contains($mails[0]['html'], $number), 'the reference number is missing');
    same(3, Db::value("SELECT COUNT(*) FROM email_outbox WHERE to_email <> 'victim@example.com' AND html LIKE '%prize-claim%'"), 'staff still see it');
});

test('a quote is accepted only at the amount the customer saw', static function (): void {
    $school = new Browser('203.0.113.84');
    $school->send('POST', '/auth/register', ['name' => 'Asha Rao', 'email' => 'rev-school@example.com', 'phone' => '9876543210', 'password' => 'long enough']);
    $user = Db::value("SELECT id FROM users WHERE email = 'rev-school@example.com'");
    $quote = static fn (string $number): int => Db::insert('bulk_quotes', ['quote_number' => $number, 'user_id' => $user, 'kind' => 'bulk_order', 'status' => 'quoted', 'institution_name' => 'GIMT School', 'institution_type' => 'School', 'contact_name' => 'Asha',
        'email' => 'rev-school@example.com', 'phone' => '9876543210', 'city' => 'Rewari', 'state' => 'Haryana', 'requirement' => 'Pens', 'quoted_amount' => '15000.00']);
    $quote('BQ9001');
    $answer = static fn (string $number, array $body): array => $school->send('POST', "/account/quotes/$number/respond", $body);
    $stale = $answer('BQ9001', ['accept' => true, 'expected_amount' => 10000]);
    same([409, 'conflict', 'quoted'], [$stale['status'], $stale['error']['code'] ?? null, Db::value("SELECT status FROM bulk_quotes WHERE quote_number = 'BQ9001'")]);
    same([200, 'accepted'], [($now = $answer('BQ9001', ['accept' => true, 'expected_amount' => 15000]))['status'], $now['data']['status'] ?? null]);
    $quote('BQ9002');
    same(200, $answer('BQ9002', ['accept' => false, 'expected_amount' => 1])['status'], 'declining needs no amount');
    $quote('BQ9003');
    same([200, 422], [$answer('BQ9003', ['accept' => true])['status'], $answer('BQ9003', ['accept' => true, 'expected_amount' => 'x'])['status']]);
});

test('home shows no review of a product in a hidden category', static function () use ($add, $lunch, $essentials, $visitor): void {
    $box = $add('Steel Lunch Box', $lunch);
    Db::insert('reviews', ['product_id' => $box, 'author_name' => 'Asha', 'rating' => 5, 'body' => 'Good', 'status' => 'approved', 'is_featured' => 1]);
    $shown = static function () use ($visitor): int {
        CategoryTree::flush();
        return count(array_column($visitor->send('GET', '/home')['data']['sections'], 'data', 'id')['reviews']['reviews']);
    };
    same(1, $shown());
    foreach ([$lunch, $essentials] as $category) {
        Db::update('categories', ['is_active' => 0], ['id' => $category]);
        same(0, $shown());
        Db::update('categories', ['is_active' => 1], ['id' => $category]);
    }
});

test('the Google feed says when a deal ends', static function () use ($add, $goods, $at, $visitor): void {
    $deal = $add('Deal Pen', $goods, 0, ['sku' => 'REV-DEAL', 'image' => 'products/pen.webp', 'mrp' => '200.00', 'price' => '150.00']);
    $daily = $add('Daily Pen', $goods, 0, ['sku' => 'REV-DAILY', 'image' => 'products/pen.webp', 'mrp' => '200.00', 'price' => '150.00']);
    $add('Plain Pen', $goods, 0, ['sku' => 'REV-PLAIN', 'image' => 'products/pen.webp', 'mrp' => '200.00', 'price' => '150.00']);
    [$start, $end, $far] = [$at(-3600), $at(7200), $at(9 * 86400)];
    Db::insert('deals', ['product_id' => $deal, 'deal_price' => '99.00', 'starts_at' => $start, 'ends_at' => $end]);
    Db::insert('deals', ['product_id' => $daily, 'deal_price' => '99.00', 'starts_at' => $start, 'ends_at' => $far, 'renews_daily' => 1]);
    CategoryTree::flush();
    $items = [];
    foreach (simplexml_load_string($visitor->send('GET', '/feeds/google.xml')['response']->content())->channel->item as $item) {
        $g = $item->children('http://base.google.com/ns/1.0');
        $items[(string) $g->id] = [(string) $g->sale_price, (string) $g->sale_price_effective_date];
    }
    $iso = static fn (string $time): string => date('Y-m-d\TH:iO', strtotime($time));
    same(['99.00 INR', $iso($start) . '/' . $iso($end)], $items['REV-DEAL']);
    same(['99.00 INR', $iso($start) . '/' . $iso($far)], $items['REV-DAILY'], 'the real end, not midnight');
    same(['150.00 INR', ''], $items['REV-PLAIN']);
});
