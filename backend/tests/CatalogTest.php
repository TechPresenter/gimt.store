<?php
declare(strict_types=1);

use Gimt\Core\Db;
use Gimt\Support\CategoryTree;
use Gimt\Support\Pricing;
use Gimt\Support\ProductCards;
use Gimt\Support\Search\Search;
use Gimt\Support\Search\SearchIndexer;

$books = Db::insert('categories', ['name' => 'Books', 'slug' => 'books', 'sort_order' => 1]);
$school = Db::insert('categories', ['name' => 'School Books', 'slug' => 'school', 'parent_id' => $books]);
$hidden = Db::insert('categories', ['name' => 'Hidden', 'slug' => 'hidden', 'parent_id' => $books, 'is_active' => 0]);
$publisher = Db::insert('brands', ['kind' => 'publisher', 'name' => 'Arihant', 'slug' => 'arihant']);
$author = Db::insert('authors', ['name' => 'M. Laxmikanth', 'slug' => 'm-laxmikanth']);
$polity = makeProduct(['name' => 'Indian Polity', 'slug' => 'polity', 'sku' => 'BK-POL', 'category_id' => $school, 'brand_id' => $publisher, 'is_book' => 1, 'mrp' => '999.00', 'price' => '799.00', 'stock_qty' => 2]);
$maths = makeProduct(['name' => 'Quantitative Aptitude', 'slug' => 'quant', 'category_id' => $school, 'type' => 'digital', 'stock_qty' => 0]);
makeProduct(['name' => 'Secret Polity', 'category_id' => $hidden]);
makeProduct(['name' => 'Draft Polity', 'category_id' => $school, 'status' => 'draft']);
Db::insert('product_authors', ['product_id' => $polity, 'author_id' => $author]);
Db::insert('product_books', ['product_id' => $polity, 'isbn13' => '9780306406157']);
CategoryTree::flush();

test('category tree', static function () use ($books, $school): void {
    same([$books, $school], CategoryTree::descendantIds('books'));
    same('/category/books/school', CategoryTree::url($school));
    same([['name' => 'Books', 'url' => '/category/books'], ['name' => 'School Books', 'url' => '/category/books/school']], CategoryTree::breadcrumbs('school'));
    same([2, 2, []], [($node = CategoryTree::node('books'))['product_count'], $node['children'][0]['product_count'], $node['children'][0]['children']]);
    same([null, [], '/categories'], [CategoryTree::node('hidden'), CategoryTree::descendantIds('nope'), CategoryTree::url('nope')]);
});

test('product cards match the contract', static function () use ($polity): void {
    same([
        'id' => $polity, 'type' => 'physical', 'is_book' => true, 'is_combo' => false, 'name' => 'Indian Polity', 'subtitle' => null, 'slug' => 'polity', 'image' => null,
        'mrp' => 999.0, 'price' => 799.0, 'discount_percent' => 20, 'deal_ends_at' => null, 'in_stock' => true, 'low_stock_left' => 2, 'max_per_order' => 20,
        'rating_avg' => 0.0, 'rating_count' => 0, 'is_bestseller' => false, 'is_new' => false,
        'brand' => ['name' => 'Arihant', 'slug' => 'arihant'], 'authors' => ['M. Laxmikanth'], 'category' => ['name' => 'School Books', 'slug' => 'school', 'url' => '/category/books/school'],
    ], ProductCards::byIds([$polity])[0]);
});

test('cards keep the order asked for and hide drafts', static function () use ($polity, $maths, $school): void {
    same([$maths, $polity], array_column(ProductCards::byIds([$maths, 999999, $polity]), 'id'));
    same([$polity, $maths], array_column(ProductCards::find('p.category_id = ?', [$school], Pricing::PRICE . ' DESC'), 'id'));
    same([2, true], [ProductCards::count('p.category_id = ?', [$school]), ProductCards::byIds([$maths])[0]['in_stock']]);
});

test('an active deal is the price everywhere', static function () use ($polity): void {
    $deal = ['product_id' => $polity, 'starts_at' => date('Y-m-d H:i:s', time() - 60), 'ends_at' => date('Y-m-d H:i:s', time() + 5 * 86400)];
    Db::insert('deals', $deal + ['deal_price' => '699.00']);
    $best = Db::insert('deals', $deal + ['deal_price' => '649.50', 'renews_daily' => 1]);
    Db::insert('deals', $deal + ['deal_price' => '1.00', 'is_active' => 0]);
    Db::insert('deals', ['ends_at' => date('Y-m-d H:i:s', time() - 5)] + $deal + ['deal_price' => '2.00']);
    $card = ProductCards::byIds([$polity])[0];
    same([649.5, 34, date('Y-m-d', time() + 86400) . 'T00:00:00+05:30'], [$card['price'], $card['discount_percent'], $card['deal_ends_at']]);
    same([64950, $best], [Pricing::forProducts([$polity])[$polity]['price'], Pricing::forProducts([$polity])[$polity]['deal_id']]);
    same([$polity], array_column(ProductCards::find(Pricing::DISCOUNT_PERCENT . ' >= 30 AND ' . Pricing::PRICE . ' < 650'), 'id'));
    Db::exec('DELETE FROM deals');
});

test('search finds names, authors, publishers and codes', static function () use ($polity, $maths): void {
    SearchIndexer::reindex();
    foreach (['indian polity', 'the Polity', 'laxmikanth', 'arihant polity', '978-0-306-40615-7', '0306406152', 'BK-POL', 'olity', 'school book'] as $query) {
        check(in_array($polity, Search::query($query)->ids, true), "\"$query\" did not find the book");
    }
    same([$maths], Search::query('quantitative')->ids);
    foreach (['+-*"(', '%', '_', '  ', "' OR 1=1 --"] as $odd) {
        check(!in_array($maths, Search::query($odd)->ids, true), "\"$odd\" matched");
    }
});

test('search corrects spelling', static function () use ($polity, $maths): void {
    $result = Search::query('Indain politty');
    same([[$polity], 'indian polity'], [$result->ids, $result->didYouMean]);
    same('quantitative', Search::query('quantitatve')->didYouMean);
    same([[], null], [($none = Search::query('zzzzqqq'))->ids, $none->didYouMean]);
    same([$maths], Search::query('aptitude xylophone')->ids);
});
