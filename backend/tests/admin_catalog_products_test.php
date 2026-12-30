<?php
declare(strict_types=1);

use Gimt\Admin\Catalog\ProductCsv;
use Gimt\Core\Config;
use Gimt\Core\Db;

require_once __DIR__ . '/admin_catalog_fixtures.php';

$admin = Shop::staff('catalog');
$parent = Shop::category('books-textbooks');
$leaf = Shop::category('school-books', $parent);
$brand = Db::insert('brands', ['name' => 'NCERT', 'slug' => 'ncert', 'kind' => 'publisher']);
$author = Db::insert('authors', ['name' => 'R.D. Sharma', 'slug' => 'rd-sharma']);
$terms = [Db::insert('terms', ['type' => 'class', 'name' => 'Class 10', 'slug' => 'class-10']), Db::insert('terms', ['type' => 'subject', 'name' => 'Mathematics', 'slug' => 'mathematics'])];
$create = static fn (array $values = [], int $status = 201): array => (static function (array $answer) use ($status): array {
    same($status, $answer['status'], json_encode($answer['error']));
    return $answer['data'] ?? $answer['error'];
})($admin->send('POST', '/admin/products', Shop::product($leaf, $values)));

test('a book is saved with everything it has and read back the same', static function () use ($admin, $create, $brand, $author, $terms): void {
    $sent = [
        'name' => 'Maths Class 10', 'sku' => 'BOOK-10', 'is_book' => true, 'brand_id' => $brand, 'highlights' => ['Solved examples', ' ', 'Answers'],
        'description' => '<p onclick="x()">Hello <script>alert(1)</script><b>world</b></p>', 'images' => [['path' => 'products/a.webp', 'alt' => 'Cover'], ['path' => 'products/b.webp', 'alt' => null]],
        'specs' => [['label' => 'Paper', 'value' => '70 gsm']], 'author_ids' => [$author], 'term_ids' => $terms,
        'book' => ['isbn13' => '978-0-306-40615-7', 'isbn10' => null, 'edition' => '2nd', 'language' => 'English', 'pages' => 320, 'binding' => 'Paperback', 'publication_year' => 2026],
    ];
    $product = $create($sent);
    same(['maths-class-10', '/product/maths-class-10', 250.5, 20], [$product['slug'], $product['url'], $product['price'], $product['stock_qty']]);
    same('<p>Hello <strong>world</strong></p>', $product['description']);
    same(['9780306406157', '0306406152', 320], [$product['book']['isbn13'], $product['book']['isbn10'], $product['book']['pages']]);
    same(['Solved examples', 'Answers'], $product['highlights']);
    same('products/a.webp', $product['image'], 'the first gallery image becomes the main image');
    same([$sent['images'], $sent['specs'], [$author], $terms], [$product['images'], $product['specs'], $product['author_ids'], $product['term_ids']]);
    same([['opening', 20, 20]], array_map('array_values', Db::all('SELECT type, qty, balance_after FROM stock_movements WHERE product_id = ?', [$product['id']])));
    check(str_contains(Db::value('SELECT search_text FROM products WHERE id = ?', [$product['id']]), '0306406152'), 'the search index knows the ISBN');
    check(Db::value('SELECT published_at FROM products WHERE id = ?', [$product['id']]) !== null, 'published_at is set');

    $again = $admin->send('PUT', "/admin/products/{$product['id']}", ['stock_qty' => 999] + $product);
    same(200, $again['status'], json_encode($again['error']));
    same(array_diff_key($product, ['updated_at' => 1]), array_diff_key($again['data'], ['updated_at' => 1]), 'saving without changes changes nothing, stock included');
});

test('bad input is refused with one message per field', static function () use ($create, $parent, $terms): void {
    $fields = static fn (array $values): array => array_keys($create($values, 422)['fields']);
    same(['price'], $fields(['price' => 301, 'mrp' => 300]));
    same(['price'], $fields(['price' => 0]));
    same(['category_id'], $fields(['category_id' => $parent]));
    same(['brand_id', 'vendor_id', 'term_ids'], $fields(['brand_id' => 999, 'vendor_id' => 999, 'term_ids' => [...$terms, 999]]));
    same(['book.isbn13'], $fields(['is_book' => true, 'book' => ['isbn13' => '9780306406158']]));
    same(['book.isbn10'], $fields(['is_book' => true, 'book' => ['isbn13' => '9780141439518', 'isbn10' => '0306406152']]));
    same(['book.isbn10'], $fields(['is_book' => true, 'book' => ['isbn10' => '0306406152']]), 'the same book in its other form');
    same(['sku'], $fields(['sku' => 'book-10']));
    same(['slug'], $fields(['slug' => 'maths-class-10']));
    same(['image', 'images.0.path'], $fields(['image' => 'https://evil.example/a.webp', 'images' => [['path' => '../../.env', 'alt' => null]]]));
    same(['hsn_code'], $fields(['hsn_code' => 'ABC']));
});

test('fields outside the form cannot be set', static function () use ($create): void {
    $product = $create(['sold_count' => 5000, 'rating_avg' => 5, 'is_demo' => true, 'id' => 77777]);
    same([0, 0], [$product['sold_count'], (int) $product['rating_avg']]);
    check($product['id'] !== 77777, 'the id is not taken from the body');
});

test('a price below a running deal is refused', static function () use ($admin, $create): void {
    $product = $create();
    Db::insert('deals', ['product_id' => $product['id'], 'deal_price' => '200.00', 'starts_at' => '2026-01-01', 'ends_at' => '2099-01-01']);
    same(['price'], array_keys($admin->send('PUT', "/admin/products/{$product['id']}", ['price' => 199] + $product)['error']['fields']));
    same(200, $admin->send('PUT', "/admin/products/{$product['id']}", ['price' => 201] + $product)['status']);
});

test('combos hold single products only', static function () use ($admin, $create): void {
    $pen = $create();
    $kit = $create(['is_combo' => true, 'bundle_items' => [['product_id' => $pen['id'], 'qty' => 3]]]);
    same([['product_id' => $pen['id'], 'qty' => 3, 'name' => $pen['name']]], $kit['bundle_items']);
    $save = static fn (array $product, array $values): array => array_keys($admin->send('PUT', "/admin/products/{$product['id']}", $values + $product)['error']['fields'] ?? []);
    same(['bundle_items'], $save($kit, ['bundle_items' => [['product_id' => $kit['id'], 'qty' => 1]]]));
    same(['bundle_items'], array_keys($create(['is_combo' => true, 'bundle_items' => [['product_id' => $kit['id'], 'qty' => 1]]], 422)['fields']));
    same(['bundle_items'], $save($kit, ['bundle_items' => [['product_id' => $pen['id'], 'qty' => 1], ['product_id' => $pen['id'], 'qty' => 1]]]));
    same(['is_combo'], $save($pen, ['is_combo' => true]));
});

test('a new address leaves a redirect, without chains or loops', static function () use ($admin, $create): void {
    $product = $create(['slug' => 'first']);
    foreach (['second', 'third', 'first'] as $slug) {
        same($slug, $admin->send('PUT', "/admin/products/{$product['id']}", ['slug' => $slug] + $product)['data']['slug']);
    }
    same(['/product/second' => '/product/first', '/product/third' => '/product/first'], Db::pairs('SELECT from_path, to_path FROM redirects ORDER BY from_path'));
});

test('deleting keeps history: sold products are archived, others go with their files', static function () use ($admin, $create): void {
    [$sold, $bought, $inCombo, $unused] = [$create(), $create(), $create(), $create(['type' => 'digital', 'status' => 'draft'])];
    Shop::order([[$sold['id'], '100.00', 1]], '2026-03-01 10:00:00');
    $vendor = Db::insert('vendors', ['company' => 'V', 'contact_name' => 'V', 'email' => 'v@cat.test', 'phone' => '9876543210', 'status' => 'approved']);
    Db::insert('purchase_items', ['purchase_id' => Db::insert('purchases', ['purchase_number' => 'PO1', 'vendor_id' => $vendor, 'purchase_date' => '2026-03-01']), 'product_id' => $bought['id'], 'qty' => 1, 'unit_cost' => 5]);
    $create(['is_combo' => true, 'bundle_items' => [['product_id' => $inCombo['id'], 'qty' => 1]]]);
    Shop::upload($admin, '/admin/ebooks/files', 'notes.pdf', "%PDF-1.4\nnotes", ['product_id' => (string) $unused['id']]);
    $path = Config::storage('ebooks/' . Db::value('SELECT storage_path FROM digital_files WHERE product_id = ?', [$unused['id']]));
    check(is_file($path), 'the e-book was stored');

    foreach ([$sold, $bought, $inCombo] as $product) {
        same([0, 1], array_values(array_slice($admin->send('DELETE', "/admin/products/{$product['id']}")['data'], 0, 2)));
        same('archived', $admin->send('GET', "/admin/products/{$product['id']}")['data']['status']);
    }
    same(1, $admin->send('DELETE', "/admin/products/{$unused['id']}")['data']['deleted']);
    same([404, false], [$admin->send('GET', "/admin/products/{$unused['id']}")['status'], is_file($path)]);
    same(404, $admin->send('DELETE', "/admin/products/{$unused['id']}")['status']);
    $other = $create();
    same(['updated' => 0, 'deleted' => 1, 'archived' => 1], $admin->send('POST', '/admin/products/bulk', ['ids' => [$other['id'], $sold['id'], 999999], 'action' => 'delete'])['data']);
});

test('a product with orders keeps its type', static function () use ($admin, $create): void {
    $product = $create();
    Shop::order([[$product['id'], '100.00', 1]], '2026-03-01 10:00:00');
    same(['type'], array_keys($admin->send('PUT', "/admin/products/{$product['id']}", ['type' => 'digital'] + $product)['error']['fields']));
});

test('duplicates are drafts without stock and ISBN', static function () use ($admin): void {
    $id = Db::value("SELECT id FROM products WHERE sku = 'BOOK-10'");
    $copies = [$admin->send('POST', "/admin/products/$id/duplicate")['data'], $admin->send('POST', "/admin/products/$id/duplicate")['data']];
    same(['BOOK-10-COPY', 'BOOK-10-COPY-2'], array_column($copies, 'sku'));
    same(['draft', 0, null, 320, 2, 1], [$copies[0]['status'], $copies[0]['stock_qty'], $copies[0]['book']['isbn13'], $copies[0]['book']['pages'], count($copies[0]['images']), count($copies[0]['author_ids'])]);
});

test('bulk status changes publish drafts once', static function () use ($admin, $create): void {
    $ids = [$create(['status' => 'draft'])['id'], $create(['status' => 'draft'])['id']];
    same(null, Db::value('SELECT published_at FROM products WHERE id = ?', [$ids[0]]));
    same(2, $admin->send('POST', '/admin/products/bulk', ['ids' => $ids, 'action' => 'activate'])['data']['updated']);
    same(0, Db::value('SELECT COUNT(*) FROM products WHERE published_at IS NULL AND id IN (?, ?)', $ids));
    same(422, $admin->send('POST', '/admin/products/bulk', ['ids' => $ids, 'action' => 'explode'])['status']);
});

test('the list filters, sorts and pages; wildcards are literal', static function () use ($admin, $create): void {
    $create(['name' => '100% Cotton Bag', 'sku' => 'BAG_1', 'stock_qty' => 3]);
    $list = static fn (string $query): array => $admin->send('GET', "/admin/products?$query");
    same(['BAG_1'], array_column($list('q=100%25')['data'], 'sku'));
    same(['BAG_1'], array_column($list('q=g_1')['data'], 'sku'));
    same(['BOOK-10'], array_column($list('q=978-0-306-40615-7')['data'], 'sku'));
    same(['BAG_1'], array_column($list('stock=low&category=books-textbooks')['data'], 'sku'));
    same($list('category=school-books')['meta']['total'], $list('')['meta']['total']);
    $page = $list('per_page=2&page=2&sort=name&status=active');
    same([2, 2, 2], [count($page['data']), $page['meta']['page'], $page['meta']['per_page']]);
    same(100, $list('per_page=5000')['meta']['per_page']);
    same(200, $list('sort=;DROP&stock=x&flag=evil&brand=1%20OR%201')['status']);
});

$import = static function (array $rows, array $form = []) use ($admin): array {
    $columns = array_keys(array_merge(...$rows));
    $out = fopen('php://temp', 'w+b');
    fputcsv($out, $columns, escape: '');
    foreach ($rows as $row) {
        fputcsv($out, array_map(static fn (string $column): mixed => $row[$column] ?? '', $columns), escape: '');
    }
    rewind($out);
    return Shop::upload($admin, '/admin/products/import', 'products.csv', stream_get_contents($out), $form);
};
$good = ['sku' => 'IMP-1', 'name' => 'Imported Book', 'category' => 'school-books', 'mrp' => '1,299', 'price' => '999.50', 'brand' => 'NCERT', 'isbn13' => '9780141439518', 'authors' => 'R.D. Sharma | New Author', 'classes' => 'class-10', 'stock_qty' => '7', 'weight_grams' => '450', 'status' => 'active'];

test('a dry run reports the same result as the import and writes nothing', static function () use ($import, $good): void {
    $rows = [
        $good,
        ['sku' => 'IMP-2', 'name' => 'Too dear', 'price' => '2000'] + $good,
        ['sku' => 'IMP-3', 'name' => 'Bad category', 'category' => 'nowhere', 'isbn13' => ''] + $good,
        ['sku' => 'imp-1'] + $good,
        ['sku' => 'IMP-4', 'name' => 'Same ISBN'] + $good,
        ['sku' => 'IMP-5', 'name' => 'Fine', 'isbn13' => '', 'authors' => '', 'price' => '10'] + $good,
        ['sku' => '', 'name' => 'No SKU'] + $good,
    ];
    $count = static fn (): array => [Db::value('SELECT COUNT(*) FROM products'), Db::value('SELECT COUNT(*) FROM authors'), Db::value('SELECT COUNT(*) FROM stock_movements')];
    $before = $count();
    $dry = $import($rows, ['dry_run' => '1'])['data'];
    same($before, $count());
    same([2, 0, [3, 4, 5, 6, 8]], [$dry['created'], $dry['updated'], array_column($dry['errors'], 'row')]);
    check(str_contains($dry['errors'][3]['message'], 'row 2'), $dry['errors'][3]['message']);

    same($dry, $import($rows)['data'], 'the real import');
    same([$before[0] + 2, $before[1] + 1, $before[2] + 2], $count(), 'refused rows leave nothing behind, new authors are added once');
    $saved = Db::one("SELECT p.*, pb.isbn10 FROM products p JOIN product_books pb ON pb.product_id = p.id WHERE sku = 'IMP-1'");
    same(['1299.00', '999.50', 7, 1, '0141439513'], [$saved['mrp'], $saved['price'], $saved['stock_qty'], $saved['is_book'], $saved['isbn10']]);
});

test('importing a known SKU changes only filled cells and never the stock', static function () use ($import, $admin): void {
    $id = Db::value("SELECT id FROM products WHERE sku = 'IMP-1'");
    $before = $admin->send('GET', "/admin/products/$id")['data'];
    same(['created' => 0, 'updated' => 1, 'errors' => []], $import([['sku' => 'IMP-1', 'price' => '899', 'stock_qty' => '500', 'name' => '']])['data']);
    $after = $admin->send('GET', "/admin/products/$id")['data'];
    same(899, $after['price']);
    same(array_diff_key($before, ['price' => 1, 'updated_at' => 1]), array_diff_key($after, ['price' => 1, 'updated_at' => 1]));
});

test('an export can be imported again without changes', static function () use ($admin): void {
    Db::exec("UPDATE products SET name = '=SUM(A1)' WHERE sku = 'IMP-5'");
    $csv = Shop::download($admin, '/admin/products/export?category=books-textbooks');
    check(str_contains($csv, "'=SUM(A1)"), 'formulas are neutralised');
    $sum = static fn (): array => Db::all('SELECT p.id, p.name, p.slug, p.price, p.description, p.highlights, p.stock_qty, pb.isbn13,
        (SELECT COUNT(*) FROM product_authors a WHERE a.product_id = p.id) AS authors, (SELECT GROUP_CONCAT(term_id ORDER BY term_id) FROM product_terms t WHERE t.product_id = p.id) AS terms
        FROM products p LEFT JOIN product_books pb ON pb.product_id = p.id ORDER BY p.id');
    $before = $sum();
    $result = Shop::upload($admin, '/admin/products/import', 'products.csv', $csv)['data'];
    same([0, count($before), []], [$result['created'], $result['updated'], $result['errors']]);
    same($before, $sum());
});

test('the template passes its own import; long and broken files are refused', static function () use ($admin): void {
    same(count(ProductCsv::COLUMNS), count(ProductCsv::SAMPLE));
    Db::delete('product_books', ['isbn13' => '9780306406157']);
    Db::insert('terms', ['type' => 'board', 'name' => 'CBSE', 'slug' => 'cbse']);
    Db::insert('terms', ['type' => 'language', 'name' => 'English', 'slug' => 'english']);
    $template = Shop::download($admin, '/admin/products/export?template=1');
    same(['created' => 1, 'updated' => 0, 'errors' => []], Shop::upload($admin, '/admin/products/import', 't.csv', $template, ['dry_run' => '1'])['data']);
    same(422, Shop::upload($admin, '/admin/products/import', 'x.csv', "name,price\na,1\n")['status'], 'no sku column');
    same(422, Shop::upload($admin, '/admin/products/import', 'x.csv', "sku\n" . implode("\n", range(1, 2001)))['status'], '2001 rows');
    same(422, Shop::upload($admin, '/admin/products/import', 'x.csv', "sku\n")['status'], 'no rows');
});

test('every write is in the audit log', static function (): void {
    same([], array_diff(['product.create', 'product.update', 'product.archive', 'product.delete', 'product.duplicate', 'product.bulk_activate', 'product.import'], Db::column('SELECT DISTINCT action FROM audit_logs')));
});
