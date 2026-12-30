<?php
declare(strict_types=1);

use Gimt\Core\Config;
use Gimt\Core\Db;

require_once __DIR__ . '/admin_catalog_fixtures.php';

$admin = Shop::staff();
$leaf = Shop::category('school-books', Shop::category('books-textbooks'));
$pen = makeProduct(['name' => 'Pen', 'category_id' => $leaf, 'stock_qty' => 10, 'cost_price' => '12.35']);
$book = makeProduct(['name' => 'Book', 'category_id' => $leaf, 'stock_qty' => 0]);
$ebook = makeProduct(['name' => 'E-book', 'category_id' => $leaf, 'type' => 'digital']);

test('stock is added, removed and counted, with a movement for each change', static function () use ($admin, $pen): void {
    $adjust = static fn (string $mode, int $qty, string $type = 'adjustment'): array => $admin->send('POST', '/admin/inventory/adjust', ['product_id' => $pen, 'mode' => $mode, 'qty' => $qty, 'type' => $type, 'note' => 'Shelf B']);
    same(15, $adjust('add', 5)['data']['stock_qty']);
    same(12, $adjust('remove', 3, 'damage')['data']['stock_qty']);
    $row = $adjust('set', 2)['data'];
    same([2, 'low', 12.35, 24.7], [$row['stock_qty'], $row['state'], $row['cost_price'], $row['stock_value']]);
    same(409, $adjust('remove', 3)['status'], 'never below zero');
    same([422, 422, 422, 422], [$adjust('add', 0)['status'], $adjust('set', 9, 'damage')['status'], $adjust('remove', 1, 'purchase')['status'], $adjust('add', -4)['status']]);
    same(2, Shop::stock($pen));

    $movements = $admin->send('GET', "/admin/inventory/movements?product_id=$pen")['data'];
    same([[-10, 2], [-3, 12], [5, 15]], array_map(static fn (array $m): array => [$m['qty'], $m['balance_after']], $movements));
    same(['adjustment', 'Shelf B', null], [$movements[0]['type'], $movements[0]['note'], $movements[0]['ref']]);
    same(1, $admin->send('GET', "/admin/inventory/movements?product_id=$pen&type=damage")['meta']['total']);
});

test('digital products have no stock to change', static function () use ($admin, $ebook): void {
    same(409, $admin->send('POST', '/admin/inventory/adjust', ['product_id' => $ebook, 'mode' => 'add', 'qty' => 5])['status']);
    same(409, $admin->send('PATCH', "/admin/inventory/$ebook", ['low_stock_threshold' => 5])['status']);
    same(404, $admin->send('POST', '/admin/inventory/adjust', ['product_id' => 99999, 'mode' => 'add', 'qty' => 5])['status']);
    check(!in_array($ebook, array_column($admin->send('GET', '/admin/inventory')['data'], 'product_id'), true), 'not listed');
});

test('states follow the threshold and count recent sales', static function () use ($admin, $pen, $book): void {
    Shop::order([[$pen, '50.00', 4]], date('Y-m-d H:i:s', time() - 86400));
    Shop::order([[$pen, '50.00', 4]], date('Y-m-d H:i:s', time() - 40 * 86400));
    Shop::order([[$pen, '50.00', 9]], date('Y-m-d H:i:s'), ['status' => 'cancelled']);
    same([$pen], array_column($admin->send('GET', '/admin/inventory?state=low')['data'], 'product_id'));
    same([$book], array_column($admin->send('GET', '/admin/inventory?state=out&category=school-books')['data'], 'product_id'));
    $row = $admin->send('PATCH', "/admin/inventory/$pen", ['low_stock_threshold' => 1])['data'];
    same(['in', 4], [$row['state'], $row['sold_30d']]);
});

$vendor = $admin->send('POST', '/admin/vendors', ['company' => 'Paper Mart', 'contact_name' => 'Asha', 'email' => 'Asha@Mart.test', 'phone' => '+91 98765 43210', 'gstin' => '', 'status' => 'approved'])['data'];

test('a purchase adds stock once, on receipt', static function () use ($admin, $vendor, $pen, $book): void {
    $body = ['vendor_id' => $vendor['id'], 'bill_number' => 'B-1', 'purchase_date' => '2026-12-01', 'note' => null, 'items' => [
        ['product_id' => $pen, 'qty' => 30, 'unit_cost' => 10.1], ['product_id' => $book, 'qty' => 7, 'unit_cost' => 99.99],
    ]];
    $draft = $admin->send('POST', '/admin/purchases', $body)['data'];
    same(['draft', 1002.93, 2, null], [$draft['status'], $draft['total'], $draft['item_count'], $draft['received_at']]);
    same([2, 0], [Shop::stock($pen), Shop::stock($book)], 'a draft changes nothing');

    // Looks like a mobile number, but is a number with its financial year.
    $body['bill_number'] = '7845/2026-27';
    $body['items'][0]['qty'] = 20;
    same(901.93, $admin->send('PUT', "/admin/purchases/{$draft['id']}", $body)['data']['total']);
    foreach (['7845/2026-27' => 1, '7845 2026' => 1, '98765 43210' => 0] as $text => $count) {
        same($count, count($admin->send('GET', '/admin/purchases?q=' . rawurlencode((string) $text))['data']), $text);
    }
    $received = $admin->send('POST', "/admin/purchases/{$draft['id']}/receive")['data'];
    same('received', $received['status']);
    check($received['received_at'] !== null, 'received_at');
    foreach (['receive', 'cancel'] as $action) {
        same(409, $admin->send('POST', "/admin/purchases/{$draft['id']}/$action")['status']);
    }
    same(409, $admin->send('PUT', "/admin/purchases/{$draft['id']}", $body)['status']);
    same([22, 7], [Shop::stock($pen), Shop::stock($book)]);
    same('99.99', Db::value('SELECT cost_price FROM products WHERE id = ?', [$book]));
    same($draft['purchase_number'], $admin->send('GET', "/admin/inventory/movements?product_id=$book")['data'][0]['ref']);

    Db::insert('vendor_payouts', ['vendor_id' => $vendor['id'], 'amount' => '400.03', 'paid_on' => '2026-12-02']);
    $after = $admin->send('GET', "/admin/vendors/{$vendor['id']}")['data'];
    same([901.93, 400.03, 501.9], [$after['purchased_total'], $after['paid_total'], $after['balance_due']]);
});

test('a cancelled purchase never adds stock; bad purchases are refused', static function () use ($admin, $vendor, $pen, $ebook): void {
    $body = static fn (array $items, array $values = []): array => $values + ['vendor_id' => $vendor['id'], 'purchase_date' => '2026-12-01', 'items' => $items];
    $item = ['product_id' => $pen, 'qty' => 5, 'unit_cost' => 1];
    $id = $admin->send('POST', '/admin/purchases', $body([$item]))['data']['id'];
    same('cancelled', $admin->send('POST', "/admin/purchases/$id/cancel")['data']['status']);
    same(409, $admin->send('POST', "/admin/purchases/$id/receive")['status']);
    same(22, Shop::stock($pen));

    $fields = static fn (array $body): array => array_keys($admin->send('POST', '/admin/purchases', $body)['error']['fields'] ?? []);
    same(['items.1.product_id'], $fields($body([$item, $item])));
    same(['items.0.product_id'], $fields($body([['product_id' => $ebook] + $item])));
    same(['items'], $fields($body([])));
    same(['items'], $fields($body([['qty' => 100000, 'unit_cost' => 99999999] + $item, ['product_id' => Db::value('SELECT MIN(id) FROM products WHERE type = ? AND id <> ?', ['physical', $pen]), 'qty' => 100000, 'unit_cost' => 99999999]])));
    $applied = Db::insert('vendors', ['company' => 'New', 'contact_name' => 'N', 'email' => 'n@cat.test', 'phone' => '9876543210']);
    same(['vendor_id'], $fields($body([$item], ['vendor_id' => $applied])));
});

test('e-book files: only for digital products, checked by content, kept while customers need them', static function () use ($admin, $pen, $ebook): void {
    same(422, Shop::upload($admin, '/admin/ebooks/files', 'a.pdf', '%PDF-1.4 x', ['product_id' => (string) $pen])['status']);
    same(422, Shop::upload($admin, '/admin/ebooks/files', 'a.pdf', '<?php echo 1;', ['product_id' => (string) $ebook])['status']);
    $file = Shop::upload($admin, '/admin/ebooks/files', 'polity.pdf', "%PDF-1.4\nfull", ['product_id' => (string) $ebook, 'title' => 'Full book'])['data'];
    same(['Full book', 'polity.pdf', 'application/pdf', false, true, 0], [$file['title'], $file['original_name'], $file['mime'], $file['is_sample'], $file['is_active'], $file['download_count']]);
    check(!array_key_exists('storage_path', $file), 'the storage path stays private');
    $path = Config::storage('ebooks/' . Db::value('SELECT storage_path FROM digital_files WHERE id = ?', [$file['id']]));

    $order = Shop::order([[$ebook, '99.00', 1]], '2026-12-01 10:00:00');
    Db::insert('digital_entitlements', ['user_id' => Shop::customer(), 'product_id' => $ebook, 'order_id' => $order, 'order_item_id' => Db::value('SELECT id FROM order_items WHERE order_id = ?', [$order]), 'download_count' => 3]);
    same(3, $admin->send('GET', '/admin/ebooks/files?q=polity')['data'][0]['download_count']);
    foreach ([['PATCH', ['is_active' => false]], ['PATCH', ['is_sample' => true]], ['DELETE', null]] as [$method, $body]) {
        same(409, $admin->send($method, "/admin/ebooks/files/{$file['id']}", $body)['status'], $method);
    }
    same('Renamed', $admin->send('PATCH', "/admin/ebooks/files/{$file['id']}", ['title' => 'Renamed'])['data']['title']);
    Shop::upload($admin, '/admin/ebooks/files', 'v2.pdf', "%PDF-1.4\nv2", ['product_id' => (string) $ebook]);
    check(is_file($path), 'still there');
    same(200, $admin->send('DELETE', "/admin/ebooks/files/{$file['id']}")['status']);
    check(!is_file($path), 'the file is gone too');
});

test('images are re-encoded, listed by folder and protected while in use', static function () use ($admin, $pen): void {
    $image = imagecreatetruecolor(40, 30);
    ob_start();
    imagepng($image);
    $png = ob_get_clean();
    $media = Shop::upload($admin, '/admin/media', 'Pen photo.png', $png, ['folder' => 'products'])['data'];
    same([40, 30, 'Pen photo.png'], [$media['width'], $media['height'], $media['original_name']]);
    check(preg_match('#^products/[0-9a-f]{24}\.webp$#', $media['path']) === 1, $media['path']);
    same([422, 422], [Shop::upload($admin, '/admin/media', 'x.png', 'not an image')['status'], Shop::upload($admin, '/admin/media', 'x.png', $png, ['folder' => '../../src'])['status']]);
    same([1, 0], [$admin->send('GET', '/admin/media?folder=products')['meta']['total'], $admin->send('GET', '/admin/media?folder=brands')['meta']['total']]);

    Db::update('products', ['description' => "<p><img src=\"/media/{$media['path']}\"></p>"], ['id' => $pen]);
    same(409, $admin->send('DELETE', "/admin/media/{$media['id']}")['status']);
    Db::update('products', ['description' => null], ['id' => $pen]);
    same(200, $admin->send('DELETE', "/admin/media/{$media['id']}")['status']);
    check(!is_file(Config::media($media['path'])), 'the file is gone too');
});
