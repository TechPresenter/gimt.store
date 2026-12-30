<?php
declare(strict_types=1);

use Gimt\Core\Db;
use Gimt\Email\People;
use Gimt\Support\CategoryTree;

$at = static fn (int $offset): string => date('Y-m-d H:i:s', time() + $offset);
$stationery = Db::insert('categories', ['name' => 'Stationery', 'slug' => 'school-college-stationery', 'sort_order' => 1]);
$empty = Db::insert('categories', ['name' => 'Empty', 'slug' => 'empty', 'sort_order' => 2]);
$books = Db::insert('categories', ['name' => 'Books', 'slug' => 'books-textbooks', 'sort_order' => 3]);
$brand = Db::insert('brands', ['name' => 'Camlin', 'slug' => 'camlin', 'is_featured' => 1]);
Db::insert('brands', ['name' => 'Nobody', 'slug' => 'nobody']);
$upsc = Db::insert('terms', ['type' => 'exam', 'name' => 'UPSC', 'slug' => 'upsc', 'is_popular' => 1, 'sort_order' => 1]);
Db::insert('terms', ['type' => 'exam', 'name' => 'SSC', 'slug' => 'ssc', 'sort_order' => 2]);
$pen = makeProduct(['name' => 'Gel Pen & Refill <blue>', 'slug' => 'gel-pen', 'sku' => 'PEN-1', 'category_id' => $stationery, 'brand_id' => $brand, 'image' => 'products/pen.webp', 'weight_grams' => 1400, 'mrp' => '50.00', 'price' => '40.00', 'description' => "<p>Smooth</p><p>Ink &amp; tip\u{1}</p>"]);
$book = makeProduct(['name' => 'Old Book', 'slug' => 'old-book', 'category_id' => $books, 'is_book' => 1, 'image' => 'products/book.webp', 'mrp' => '600.00', 'price' => '600.00', 'stock_qty' => 0]);
makeProduct(['name' => 'No photo', 'slug' => 'no-photo', 'category_id' => $books]);
makeProduct(['name' => 'PDF', 'slug' => 'pdf', 'category_id' => $books, 'type' => 'digital', 'image' => 'products/pdf.webp']);
Db::insert('product_books', ['product_id' => $book, 'isbn13' => '9780306406157']);
Db::insert('product_terms', ['product_id' => $book, 'term_id' => $upsc]);
$browser = new Browser();
$get = static fn (string $path): array => $browser->send('GET', $path);

test('offers show only what a customer can use', static function () use ($get, $at, $pen): void {
    Db::insert('deals', ['product_id' => $pen, 'deal_price' => '30.00', 'starts_at' => $at(-60), 'ends_at' => $at(900_000), 'is_deal_of_day' => 1, 'renews_daily' => 1]);
    $coupon = ['title' => 'x', 'type' => 'fixed', 'value' => '50.00', 'max_discount' => null, 'min_subtotal' => '499.00', 'is_public' => 1, 'usage_limit' => null, 'used_count' => 0, 'ends_at' => null];
    Db::insertMany('coupons', [['code' => 'OK'] + $coupon, ['code' => 'SECRET', 'is_public' => 0] + $coupon, ['code' => 'USED', 'usage_limit' => 5, 'used_count' => 5] + $coupon, ['code' => 'OVER', 'ends_at' => $at(-1)] + $coupon]);
    $data = $get('/offers')['data'];
    same([['OK'], ['gel-pen'], 'gel-pen'], [array_column($data['coupons'], 'code'), array_column(array_column($data['deals'], 'product'), 'slug'), $data['deal_of_day']['product']['slug']]);
    same([30, date('Y-m-d', time() + 86400) . 'T00:00:00+05:30'], [$data['deal_of_day']['product']['price'], $data['deal_of_day']['ends_at']], 'a deal that renews daily ends at midnight');
});

test('pages, blog and FAQs hide drafts and future posts', static function () use ($get, $at): void {
    Db::insert('pages', ['slug' => 'about', 'title' => 'About', 'body' => '<p>Hi</p>']);
    same([200, 404], [$get('/pages/about')['status'], $get('/pages/nope')['status']]);
    $post = ['title' => 'x', 'body' => str_repeat('शब्द ', 450), 'topic' => 'UPSC', 'status' => 'published', 'published_at' => $at(-60)];
    Db::insertMany('blog_posts', [['slug' => 'one'] + $post, ['slug' => 'two', 'topic' => 'SSC'] + $post, ['slug' => 'future', 'published_at' => $at(999)] + $post, ['slug' => 'draft', 'status' => 'draft'] + $post]);
    same([2, 1, 404, 404], [$get('/blog')['meta']['total'], $get('/blog?topic=SSC')['meta']['total'], $get('/blog/future')['status'], $get('/blog/draft')['status']]);
    $data = $get('/blog/one')['data'];
    same([3, ['two']], [$data['read_minutes'], array_column($data['related'], 'slug')]);
    Db::insertMany('faqs', [['topic' => 'Orders', 'question' => 'a', 'answer' => 'b', 'sort_order' => 1, 'is_active' => 1], ['topic' => 'Returns', 'question' => 'c', 'answer' => 'd', 'sort_order' => 1, 'is_active' => 1], ['topic' => 'Orders', 'question' => 'e', 'answer' => 'f', 'sort_order' => 2, 'is_active' => 1], ['topic' => 'Orders', 'question' => 'g', 'answer' => 'h', 'sort_order' => 3, 'is_active' => 0]]);
    same(['Orders' => 2, 'Returns' => 1], array_map(count(...), array_column($get('/faqs')['data'], 'items', 'topic')));
});

test('terms, brands and authors', static function () use ($get): void {
    same(['upsc' => 1, 'ssc' => 0], array_column($get('/terms?type=exam')['data'], 'product_count', 'slug'));
    same([422, 404, 200], [$get('/terms?type=planet')['status'], $get('/terms/exam/none')['status'], $get('/terms/exam/upsc')['status']]);
    same([['camlin'], 2], [array_column($get('/brands?featured=1')['data'], 'slug'), $get('/brands')['meta']['total']]);
    same([1, 404, 404], [$get('/brands/camlin')['data']['product_count'], $get('/brands/zzz')['status'], $get('/authors/zzz')['status']]);
});

test('sitemap leaves out empty, hidden and noindex pages', static function () use ($get): void {
    Db::insert('seo_overrides', ['path' => '/product/no-photo', 'noindex' => 1]);
    $data = $get('/seo/sitemap')['data'];
    $paths = array_map(static fn (array $rows): array => array_column($rows, 'path'), $data);
    sort($paths['posts']);
    same([['/product/gel-pen', '/product/old-book', '/product/pdf'], ['/category/school-college-stationery', '/category/books-textbooks'], ['/exam/upsc'], ['/brand/camlin'], ['/about'], ['/blog/one', '/blog/two']],
        [$paths['products'], $paths['categories'], $paths['terms'], $paths['brands'], $paths['pages'], $paths['posts']]);
    same(true, $get('/seo/meta?path=/product/no-photo')['data']['noindex']);
});

test('redirect lookup counts hits', static function () use ($get): void {
    Db::insert('redirects', ['from_path' => '/old', 'to_path' => '/offers', 'code' => 302]);
    same(['to' => '/offers', 'code' => 302], $get('/seo/redirect?path=/old/')['data']);
    same([404, 1], [$get('/seo/redirect?path=/nope')['status'], Db::value("SELECT hits FROM redirects WHERE from_path = '/old'")]);
});

test('google feed is valid XML with INR prices', static function () use ($get): void {
    Db::insert('shipping_methods', ['code' => 'standard', 'name' => 'Standard', 'base_charge' => '49.00', 'base_weight_grams' => 500, 'per_500g_charge' => '20.00', 'free_above' => '499.00']);
    $xml = simplexml_load_string($get('/feeds/google.xml')['response']->content());
    $items = [];
    foreach ($xml->channel->item as $item) {
        $g = $item->children('http://base.google.com/ns/1.0');
        $items[] = [(string) $g->id, (string) $g->title, (string) $g->price, (string) $g->sale_price, (string) $g->availability, (string) $g->gtin, (string) $g->identifier_exists, (string) $g->shipping->price];
    }
    same(['PEN-1', 'Gel Pen & Refill <blue>', '50.00 INR', '30.00 INR', 'in_stock', '', 'no', '89.00 INR'], $items[0]);
    same(['600.00 INR', '', 'out_of_stock', '9780306406157', '', '0.00 INR'], array_slice($items[1], 2));
    same(2, count($items));
});

$contact = ['name' => 'Asha', 'email' => 'asha@example.com', 'subject' => 'Late order', 'message' => 'Where is my order?'];

test('contact: saved, staff told, bots ignored, limited', static function () use ($contact): void {
    $visitor = new Browser('203.0.113.50');
    same(422, $visitor->send('POST', '/contact', ['email' => 'x'] + $contact)['status']);
    same(200, $visitor->send('POST', '/contact', ['status' => 'closed', 'admin_note' => 'x'] + $contact)['status']);
    same(['new', null], array_values(Db::one('SELECT status, admin_note FROM contact_messages')));
    same([1, 2], [Db::value("SELECT COUNT(*) FROM notifications WHERE type = 'contact'"), Db::value('SELECT COUNT(*) FROM email_outbox')]);
    same(200, $visitor->send('POST', '/contact', ['website' => 'http://spam.example'] + $contact)['status']);
    same(1, Db::value('SELECT COUNT(*) FROM contact_messages'));
    for ($i = 0; $i < 4; $i++) {
        $visitor->send('POST', '/contact', $contact);
    }
    same([429, 5], [$visitor->send('POST', '/contact', $contact)['status'], Db::value('SELECT COUNT(*) FROM contact_messages')]);
});

test('newsletter', static function () use ($browser): void {
    $first = $browser->send('POST', '/newsletter', ['email' => 'N@Example.com', 'source' => 'footer'])['data'];
    same($first, $browser->send('POST', '/newsletter', ['email' => 'n@example.com'])['data']);
    $token = Db::value("SELECT unsubscribe_token FROM newsletter_subscribers WHERE email = 'n@example.com'");
    same([422, 200], [$browser->send('POST', '/newsletter/unsubscribe', ['token' => 'wrong'])['status'], $browser->send('POST', '/newsletter/unsubscribe', ['token' => $token])['status']]);
    same('unsubscribed', Db::value('SELECT status FROM newsletter_subscribers'));
    $browser->send('POST', '/newsletter', ['email' => 'n@example.com']);
    same(['subscribed', 1], array_values(Db::one('SELECT MAX(status), COUNT(*) FROM newsletter_subscribers')));

    foreach (['Asha Verma', 'Somebody Else'] as $name) {
        same(200, $browser->send('POST', '/newsletter', ['email' => 'n@example.com', 'name' => $name, 'source' => 'popup:p1'])['status']);
        same('Asha Verma', Db::value('SELECT name FROM newsletter_subscribers'), 'the name of a popup is kept, and a stranger cannot replace it');
    }

    // A customer may have agreed in the account too; the link in an old newsletter ends both.
    Db::insert('users', ['name' => 'N', 'email' => 'n@example.com', 'password_hash' => '!', 'marketing_opt_in' => 1]);
    $other = Db::insert('users', ['name' => 'O', 'email' => 'stays@example.com', 'password_hash' => '!', 'marketing_opt_in' => 1]);
    same(200, $browser->send('POST', '/newsletter/unsubscribe', ['token' => $token])['status']);
    same([false, true, 1], [People::hasConsent('n@example.com'), People::hasConsent('stays@example.com'), Db::value('SELECT marketing_opt_in FROM users WHERE id = ?', [$other])]);
});

test('vendor application', static function () use ($browser): void {
    same(200, $browser->send('POST', '/vendors/apply', ['company' => 'Paper Co', 'contact_name' => 'Ravi', 'email' => 'r@example.com', 'phone' => '9876543210', 'city' => 'Rewari', 'state' => 'Haryana', 'supplies' => 'Paper', 'status' => 'approved'])['status']);
    same('applied', Db::value('SELECT status FROM vendors'));
});

test('quotes: request, ownership, one answer', static function () use ($pen): void {
    $register = static function (string $email, string $ip): Browser {
        $user = new Browser($ip);
        $user->send('POST', '/auth/register', ['name' => 'Asha Rao', 'email' => $email, 'phone' => '9876543210', 'password' => 'long enough']);
        return $user;
    };
    [$owner, $other] = [$register('school@example.com', '203.0.113.60'), $register('other@example.com', '203.0.113.61')];
    $body = ['kind' => 'bulk_order', 'institution_name' => 'GIMT School', 'institution_type' => 'School', 'contact_name' => 'Asha', 'email' => 'school@example.com', 'phone' => '98765 43210', 'city' => 'Rewari', 'state' => 'Haryana', 'requirement' => '500 pens',
        'items' => [['product_id' => $pen, 'description' => 'Pens', 'qty' => 500], ['product_id' => 999999, 'description' => 'Boards', 'qty' => 2]]];
    same(422, $owner->send('POST', '/bulk-quotes', ['needed_by' => '2020-01-01'] + $body)['status']);
    $number = $owner->send('POST', '/bulk-quotes', ['quoted_amount' => 1] + $body)['data']['quote_number'];
    same([$pen, null], Db::column('SELECT product_id FROM bulk_quote_items ORDER BY id'));
    $mine = $owner->send('GET', '/account/quotes');
    same([$number, 'new', null, 500, 1], [$mine['data'][0]['quote_number'], $mine['data'][0]['status'], $mine['data'][0]['quoted_amount'], $mine['data'][0]['items'][0]['qty'], $mine['meta']['total']]);
    same([[], 401], [$other->send('GET', '/account/quotes')['data'], (new Browser())->send('GET', '/account/quotes')['status']]);
    $answer = static fn (Browser $who, bool $accept): int => $who->send('POST', "/account/quotes/$number/respond", ['accept' => $accept])['status'];
    same(409, $answer($owner, true), 'not quoted yet');
    Db::update('bulk_quotes', ['status' => 'quoted', 'quoted_amount' => '12500.50', 'quote_valid_until' => '2020-01-01'], ['quote_number' => $number]);
    same([404, 409], [$answer($other, true), $answer($owner, true)], 'other customer, expired');
    Db::update('bulk_quotes', ['quote_valid_until' => date('Y-m-d')], ['quote_number' => $number]);
    $accepted = $owner->send('POST', "/account/quotes/$number/respond", ['accept' => true])['data'];
    same(['accepted', 12500.5], [$accepted['status'], $accepted['quoted_amount']]);
    same(409, $answer($owner, false), 'already answered');
});
