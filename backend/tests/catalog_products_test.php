<?php
declare(strict_types=1);

use Gimt\Core\Db;
use Gimt\Store\Reviews\Ratings;
use Gimt\Support\CategoryTree;
use Gimt\Support\Search\SearchIndexer;

$now = static fn (int $offset = 0): string => date('Y-m-d H:i:s', time() + $offset);
$books = Db::insert('categories', ['name' => 'Books & Textbooks', 'slug' => 'books-textbooks', 'sort_order' => 1]);
$school = Db::insert('categories', ['name' => 'School Books', 'slug' => 'school-books', 'parent_id' => $books, 'sort_order' => 1]);
$exam = Db::insert('categories', ['name' => 'Competitive Exam Books', 'slug' => 'competitive-exam-books', 'parent_id' => $books, 'sort_order' => 2]);
$ebooks = Db::insert('categories', ['name' => 'E-books', 'slug' => 'ebooks-digital-learning', 'sort_order' => 2]);
$bags = Db::insert('categories', ['name' => 'Bags', 'slug' => 'bags', 'sort_order' => 3]);
$ncert = Db::insert('brands', ['kind' => 'publisher', 'name' => 'NCERT', 'slug' => 'ncert', 'is_featured' => 1]);
$arihant = Db::insert('brands', ['kind' => 'publisher', 'name' => 'Arihant', 'slug' => 'arihant']);
$author = Db::insert('authors', ['name' => 'M. Laxmikanth', 'slug' => 'm-laxmikanth']);
$terms = [];
foreach (['class' => ['Class 12' => 'class-12', 'Class 11' => 'class-11'], 'subject' => ['Physics' => 'physics', 'Polity' => 'polity'], 'exam' => ['UPSC' => 'upsc', 'SSC' => 'ssc']] as $type => $names) {
    foreach ($names as $name => $slug) {
        $terms[$slug] = Db::insert('terms', ['type' => $type, 'name' => $name, 'slug' => $slug]);
    }
}
$physics = makeProduct(['name' => 'Physics Part 1', 'slug' => 'physics-1', 'category_id' => $school, 'brand_id' => $ncert, 'is_book' => 1, 'mrp' => '200.00', 'price' => '180.00', 'sold_count' => 50, 'rating_avg' => 4.5, 'rating_count' => 10, 'rating_is_demo' => 1]);
$physics11 = makeProduct(['name' => 'Physics for Beginners', 'slug' => 'physics-11', 'category_id' => $school, 'brand_id' => $ncert, 'is_book' => 1, 'mrp' => '150.00', 'price' => '150.00', 'sold_count' => 5, 'is_new' => 1]);
$polity = makeProduct(['name' => 'Indian Polity', 'slug' => 'polity', 'sku' => 'BK-POL', 'category_id' => $exam, 'brand_id' => $arihant, 'is_book' => 1, 'mrp' => '999.00', 'price' => '799.00', 'sold_count' => 20, 'image' => 'products/polity.webp', 'highlights' => ['Clear']]);
$workbook = makeProduct(['name' => 'Indian Polity Workbook', 'slug' => 'polity-workbook', 'category_id' => $exam, 'brand_id' => $arihant, 'is_book' => 1, 'mrp' => '400.00', 'price' => '300.00', 'sold_count' => 9000]);
$pdf = makeProduct(['name' => 'Polity Notes', 'slug' => 'polity-notes', 'category_id' => $ebooks, 'type' => 'digital', 'mrp' => '99.00', 'price' => '49.00', 'stock_qty' => 0]);
$bag = makeProduct(['name' => 'School Bag', 'slug' => 'bag', 'category_id' => $bags, 'stock_qty' => 0, 'mrp' => '1000.00', 'price' => '900.00']);
$draft = makeProduct(['name' => 'Draft Polity', 'slug' => 'draft', 'category_id' => $exam, 'status' => 'draft']);
Db::insertMany('product_terms', array_map(static fn (array $pair): array => ['product_id' => $pair[0], 'term_id' => $terms[$pair[1]]], [
    [$physics, 'class-12'], [$physics, 'physics'], [$physics11, 'class-11'], [$physics11, 'physics'], [$polity, 'upsc'], [$polity, 'ssc'], [$polity, 'polity'], [$workbook, 'upsc'], [$pdf, 'polity'],
]));
Db::insert('product_authors', ['product_id' => $polity, 'author_id' => $author]);
Db::insert('product_books', ['product_id' => $polity, 'isbn13' => '9780306406157', 'pages' => 800]);
Db::insert('deals', ['product_id' => $polity, 'deal_price' => '100.00', 'starts_at' => $now(-60), 'ends_at' => $now(86400), 'is_deal_of_day' => 1]);
SearchIndexer::reindex();

$browser = new Browser();
$list = static fn (string $query): array => $browser->send('GET', "/products?$query");
$slugs = static fn (array $result): array => array_column($result['data'], 'slug');
$facet = static fn (array $result, string $group): array => array_column($result['meta']['facets'][$group], 'count', 'slug');

test('prices filter and sort by the deal price', static function () use ($list, $slugs): void {
    same(['polity-notes', 'polity', 'physics-11'], $slugs($list('sort=price_asc&max_price=150')));
    same(['polity', 'physics-11'], $slugs($list('sort=price_asc&min_price=100&max_price=150')));
    same('polity', $slugs($list('sort=discount'))[0]);
    same(['polity'], $slugs($list('min_discount=80')));
    same([49.0, 900.0], array_map(floatval(...), array_values($list('max_price=100')['meta']['facets']['price'])));
});

test('a parent category includes its children; values of one filter are alternatives, filters add up', static function () use ($list, $slugs): void {
    same(4, $list('category=books-textbooks')['meta']['total']);
    same(['physics-1', 'physics-11'], $slugs($list('category=school-books&brand=ncert,arihant')));
    same(['physics-1'], $slugs($list('class=class-12,class-11&subject=physics&min_rating=4')));
    same(['polity'], $slugs($list('author=m-laxmikanth&exam=upsc')));
    same(['polity-notes'], $slugs($list('type=digital&in_stock=1')));
    same(0, $list('category=bags&in_stock=1')['meta']['total']);
});

test('facets ignore their own filter only', static function () use ($list, $facet): void {
    $result = $list('brand=ncert&category=books-textbooks');
    same(['arihant' => 2, 'ncert' => 2], $facet($result, 'brands'));
    same(['school-books' => 2], $facet($result, 'categories'));
    same(['physics' => 2], $facet($result, 'subjects'));
    $result = $list('class=class-12');
    same([1, 1], [$facet($result, 'classes')['class-12'], $facet($result, 'classes')['class-11']]);
    same(['physical' => 1], $facet($result, 'types'));
    same(['arihant' => 2, 'ncert' => 0], $facet($list('brand=ncert&exam=upsc'), 'brands'));
    same(['books-textbooks' => 4, 'ebooks-digital-learning' => 1, 'bags' => 1], $facet($list(''), 'categories'));
});

test('silly input gives an empty or normal list, never an error', static function () use ($list): void {
    foreach (['category=nope' => 0, 'brand=nope' => 0, 'exam=nope' => 0, 'collection=nope' => 0, "brand=' OR 1=1 --" => 0, 'min_price=abc&sort=evil&per_page=-5' => 6, 'min_price=500&max_price=10' => 0,
        'q=%25' => 0, 'category[]=x' => 6, 'page=99999' => 6, 'min_price=1e999' => 0] as $query => $total) {
        $result = $list($query);
        same([200, $total], [$result['status'], $result['meta']['total']], $query);
    }
    same([[], 'popular'], [$list('page=99')['data'], $list('sort=relevance')['meta']['sort']]);
    same(60, $list('per_page=500')['meta']['per_page']);
});

test('collections: rules, manual order, inactive', static function () use ($list, $slugs, $browser, $bag, $physics): void {
    Db::insert('collections', ['name' => 'Under 199', 'slug' => 'under-199', 'mode' => 'rule', 'rules' => ['max_price' => 199, 'sort' => 'price_asc'], 'sort_order' => 1]);
    Db::insert('collections', ['name' => 'New', 'slug' => 'new', 'mode' => 'rule', 'rules' => ['flag' => 'is_new'], 'sort_order' => 2]);
    Db::insert('collections', ['name' => 'Bad flag', 'slug' => 'bad-flag', 'mode' => 'rule', 'rules' => ['flag' => 'id = id OR 1'], 'sort_order' => 3]);
    $manual = Db::insert('collections', ['name' => 'Picked', 'slug' => 'picked', 'sort_order' => 4]);
    Db::insertMany('collection_products', [['collection_id' => $manual, 'product_id' => $bag, 'sort_order' => 1], ['collection_id' => $manual, 'product_id' => $physics, 'sort_order' => 2]]);
    CategoryTree::flush();
    $result = $list('collection=under-199');
    same([['polity-notes', 'polity', 'physics-11', 'physics-1'], 'price_asc'], [$slugs($result), $result['meta']['sort']]);
    same(['polity'], $slugs($list('collection=under-199&exam=upsc')));
    same(['physics-11'], $slugs($list('collection=new')));
    same(['bag', 'physics-1'], $slugs($list('collection=picked')));
    same(['physics-1', 'bag'], $slugs($list('collection=picked&sort=price_asc')));
    same(['under-199' => 4, 'new' => 1, 'bad-flag' => 0, 'picked' => 2], array_column($browser->send('GET', '/collections')['data'], 'product_count', 'slug'));
});

test('search: exact matches first, phrases, spelling, log', static function () use ($list, $slugs): void {
    same(['polity', 'polity-workbook'], array_slice($slugs($list('q=Indian Polity')), 0, 2));
    same(['polity'], $slugs($list('q=978-0-306-40615-7')));
    same(['polity'], $slugs($list('q=bk-pol')));
    same('physics-1', $slugs($list('q=class 12 physics'))[0]);
    foreach (['class 12', '12th physics', 'कक्षा १२ भौतिकी', 'class 12 phisics'] as $query) {
        same(['physics-1'], $slugs($list("q=$query")), $query);
    }
    same('class 12 physics', $list('q=class 12 phisics')['meta']['did_you_mean']);
    $fuzzy = $list('q=indain politty');
    same(['indian polity', 'polity', 'relevance'], [$fuzzy['meta']['did_you_mean'], $slugs($fuzzy)[0], $fuzzy['meta']['sort']]);
    same('polity-workbook', $slugs($list('q=indian polity&sort=price_desc'))[0]);
    $list('q=INDIAN  polity');
    same([1, 2], array_values(Db::one("SELECT hits, last_results FROM search_queries WHERE term = 'indian polity'")));
    same(0, Db::value("SELECT last_results FROM search_queries WHERE term = 'indain politty'"));
    $server = new Browser('127.0.0.1');
    $server->send('GET', '/products?q=indian polity');
    $server->send('GET', '/products?q=indian polity');
    (new Browser('203.0.113.6'))->send('GET', '/products?q=indian polity');
    same(3, Db::value("SELECT hits FROM search_queries WHERE term = 'indian polity'"), 'two visitors, and two reloads of the results page as one');
});

test('suggestions', static function () use ($browser): void {
    Db::insertMany('search_queries', [['term' => 'polity book', 'hits' => 9, 'last_results' => 4], ['term' => 'polity rude', 'hits' => 9, 'last_results' => 0]]);
    $data = $browser->send('GET', '/search/suggest?q=laxm')['data'];
    same([['polity'], [['name' => 'M. Laxmikanth', 'slug' => 'm-laxmikanth']]], [array_column($data['products'], 'slug'), $data['authors']]);
    same(['id', 'type', 'name', 'slug', 'image', 'mrp', 'price', 'authors'], array_keys($data['products'][0]));
    same(['polity book', 'indian polity'], $browser->send('GET', '/search/suggest')['data']['popular']);
    same([['name' => 'School Books', 'url' => '/category/books-textbooks/school-books']], $browser->send('GET', '/search/suggest?q=schoo')['data']['categories']);
    same([], $browser->send('GET', '/search/suggest?q=%25%25')['data']['brands']);
});

test('product page', static function () use ($browser, $physics, $draft): void {
    $data = $browser->send('GET', '/products/polity')['data'];
    same([100, 800, ['Clear'], [['path' => 'products/polity.webp', 'alt' => 'Indian Polity']], 2], [$data['price'], $data['book']['pages'], $data['highlights'], $data['images'], $data['brand_detail']['product_count']]);
    same([null, null, []], [$data['structured_rating'], $data['digital'], $data['bundle_items']]);
    Db::insert('redirects', ['from_path' => '/product/old-polity', 'to_path' => '/product/polity']);
    $moved = $browser->send('GET', '/products/old-polity');
    same([404, '/product/polity'], [$moved['status'], $moved['error']['redirect_to']]);
    same([404, false], [($hidden = $browser->send('GET', '/products/draft'))['status'], isset($hidden['error']['redirect_to'])]);
    same('polity-workbook', $browser->send('GET', '/products/polity/related')['data'][0]['slug']);
    same(['physics-1', 'polity'], array_column($browser->send('GET', "/products/by-ids?ids=$physics,x,999,$draft," . Db::value("SELECT id FROM products WHERE slug = 'polity'"))['data'], 'slug'));
});

test('views count once an hour and leave updated_at alone', static function () use ($browser, $physics): void {
    Db::exec("UPDATE products SET updated_at = '2026-01-01 00:00:00' WHERE id = ?", [$physics]);
    $browser->send('POST', '/products/physics-1/view');
    $browser->send('POST', '/products/physics-1/view');
    (new Browser('203.0.113.9'))->send('POST', '/products/physics-1/view');
    same([2, '2026-01-01 00:00:00'], array_values(Db::one('SELECT view_count, updated_at FROM products WHERE id = ?', [$physics])));
});

test('only buyers review, once, and moderation decides', static function () use ($browser, $physics, $pdf, $polity): void {
    $register = static function (string $email, string $ip): Browser {
        $user = new Browser($ip);
        $user->send('POST', '/auth/register', ['name' => 'Asha Rao', 'email' => $email, 'phone' => '9876543210', 'password' => 'long enough']);
        return $user;
    };
    [$buyer, $other] = [$register('buyer@example.com', '203.0.113.20'), $register('other@example.com', '203.0.113.21')];
    $userId = Db::value("SELECT id FROM users WHERE email = 'buyer@example.com'");
    $order = static function (string $number, string $status, string $payment, int $product, string $type) use ($userId): void {
        $id = Db::insert('orders', ['order_number' => $number, 'user_id' => $userId, 'status' => $status, 'payment_method' => 'cashfree', 'payment_status' => $payment, 'contact_name' => 'A', 'contact_email' => 'a@example.com', 'contact_phone' => '9876543210']);
        Db::insert('order_items', ['order_id' => $id, 'product_id' => $product, 'type' => $type, 'name' => 'x', 'mrp' => '1.00', 'price' => '1.00', 'qty' => 1, 'line_total' => '1.00']);
    };
    $order('T1', 'delivered', 'paid', $physics, 'physical');
    $order('T2', 'shipped', 'paid', $polity, 'physical');
    $order('T3', 'cancelled', 'refunded', $pdf, 'digital');

    same(401, $browser->send('POST', '/products/physics-1/reviews', ['rating' => 5])['status']);
    same(403, $other->send('POST', '/products/physics-1/reviews', ['rating' => 5])['status']);
    same([403, 403], [$buyer->send('POST', '/products/polity/reviews', ['rating' => 5])['status'], $buyer->send('POST', '/products/polity-notes/reviews', ['rating' => 5])['status']]);
    same(422, $buyer->send('POST', '/products/physics-1/reviews', ['rating' => 6])['status']);
    $created = $buyer->send('POST', '/products/physics-1/reviews', ['rating' => 3, 'title' => 'Good', 'status' => 'approved', 'is_featured' => true, 'product_id' => $polity]);
    same([201, 3, true, 'physics-1'], [$created['status'], $created['data']['rating'], $created['data']['is_verified'], $created['data']['product']['slug']]);
    same(['pending', 0, $physics], array_values(Db::one('SELECT status, is_featured, product_id FROM reviews WHERE id = ?', [$created['data']['id']])));
    same(409, $buyer->send('POST', '/products/physics-1/reviews', ['rating' => 1])['status']);
    same([1, 0], [count($buyer->send('GET', '/account/reviews')['data']), count($other->send('GET', '/account/reviews')['data'])]);

    $rating = static fn (): array => array_values(Db::one('SELECT rating_avg, rating_count, rating_is_demo FROM products WHERE id = ?', [$physics]));
    Ratings::recalculate($physics);
    same(['4.50', 10, 1], $rating(), 'pending review leaves the demo rating');
    same([0, 0], [$browser->send('GET', '/products/physics-1/reviews')['meta']['total'], $browser->send('GET', '/products/physics-1/reviews')['meta']['rating_avg']]);
    Db::insert('reviews', ['product_id' => $physics, 'author_name' => 'Demo', 'rating' => 5, 'status' => 'approved', 'is_demo' => 1]);
    Db::update('reviews', ['status' => 'approved'], ['id' => $created['data']['id']]);
    Ratings::recalculate($physics);
    same(['3.00', 1, 0], $rating());
    same(['avg' => 3, 'count' => 1], $browser->send('GET', '/products/physics-1')['data']['structured_rating']);
    $reviews = $browser->send('GET', '/products/physics-1/reviews?sort=highest');
    same([[5, 3], [1, 0, 1, 0, 0], 4, 2], [array_column($reviews['data'], 'rating'), $reviews['meta']['histogram'], $reviews['meta']['rating_avg'], $reviews['meta']['rating_count']]);
    same([1, 2], [($three = $browser->send('GET', '/products/physics-1/reviews?rating=3')['meta'])['total'], $three['rating_count']]);
    Db::update('reviews', ['status' => 'rejected'], ['id' => $created['data']['id']]);
    Ratings::recalculate($physics);
    same(['0.00', 0, 0], $rating());
});

test('bought together comes from orders, then the category', static function () use ($browser): void {
    $order = Db::value("SELECT id FROM orders WHERE order_number = 'T1'");
    $notes = Db::one("SELECT id, name FROM products WHERE slug = 'polity-notes'");
    Db::insert('order_items', ['order_id' => $order, 'product_id' => $notes['id'], 'name' => $notes['name'], 'mrp' => '1.00', 'price' => '1.00', 'qty' => 1, 'line_total' => '1.00']);
    same(['polity-notes', 'physics-11'], array_column($browser->send('GET', '/products/physics-1/bought-together')['data'], 'slug'));
});
