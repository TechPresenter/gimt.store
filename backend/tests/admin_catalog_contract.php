<?php
declare(strict_types=1);

/**
 * DB_NAME=gimtstore_test_admcat php tests/admin_catalog_contract.php
 *
 * Proves that the catalogue half of the admin API matches frontend/src/types/admin.ts: every answer is written as a typed
 * constant and compiled with tsc, which reports missing, extra and wrongly typed fields. Needs a test database with data in it,
 * and adds a staff account, an order and a notification.
 */
use Gimt\Core\Db;
use Gimt\Support\Notifier;

if (!str_contains((string) getenv('DB_NAME'), 'test')) {
    exit("Set DB_NAME to a test database: this script adds an order.\n");
}
require dirname(__DIR__) . '/src/bootstrap.php';
require __DIR__ . '/support.php';
require __DIR__ . '/admin_catalog_fixtures.php';

$frontend = dirname(__DIR__, 2) . '/frontend';
$admin = Shop::staff('super_admin');
Shop::order([[Db::value("SELECT id FROM products WHERE status = 'active' LIMIT 1") ?? exit("The database has no products.\n"), '149.50', 2]], date('Y-m-d H:i:s'));
Notifier::add('order', 'New order', null, null);
$code = "import type * as T from '" . strtr($frontend, '\\', '/') . "/src/types/admin';\nimport type { PageMeta, TermType } from '" . strtr($frontend, '\\', '/') . "/src/types/api';\n";
$empty = [];
$check = static function (string $path, string $type, string $meta = 'Record<string, never>') use ($admin, &$code, &$empty): array {
    static $n = 0;
    $answer = $admin->send('GET', $path);
    if ($answer['status'] !== 200) {
        exit("$path answered {$answer['status']}: " . json_encode($answer['error']) . "\n");
    }
    if ($answer['data'] === []) {
        $empty[] = $path;
    }
    $code .= '// ' . $path . "\nexport const r" . ++$n . ": { data: $type; meta: $meta } = {$answer['response']->content()};\n";
    return $answer['data'];
};
$list = static fn (string $path, string $type): array => $check($path, "T.{$type}[]", 'PageMeta');

$check('/admin/me', 'T.AdminMe');
$check('/admin/dashboard', 'T.DashboardData');
$check('/admin/dashboard?from=2020-01-01', 'T.DashboardData');
foreach (['a', '98', 'GIMT', 'book'] as $q) {
    $check("/admin/search?q=$q", 'T.AdminSearchResult');
}
$check('/admin/notifications', 'T.AdminNotification[]', 'PageMeta & { unread: number }');
$check('/admin/options', "{ categories: { id: number; name: string; parent_id: number | null }[]; brands: { id: number; name: string; kind: 'brand' | 'publisher' }[]; authors: { id: number; name: string }[]; vendors: { id: number; company: string; status: 'approved' | 'inactive' }[]; terms: { id: number; type: TermType; name: string }[] }");
$products = [...$list('/admin/products?per_page=100', 'AdminProductRow'), ...$list('/admin/products?type=digital&per_page=5', 'AdminProductRow'), ...$list('/admin/products?flag=is_combo&per_page=5', 'AdminProductRow')];
foreach (array_slice(array_unique(array_column(array_reverse($products), 'id')), 0, 15) as $id) {
    $check("/admin/products/$id", 'T.AdminProduct');
}
$check('/admin/categories', 'T.AdminCategory[]');
foreach ($list('/admin/collections', 'AdminCollection') as ['id' => $id]) {
    $check("/admin/collections/$id", 'T.AdminCollection');
}
$list('/admin/terms?per_page=100', 'AdminTerm');
$list('/admin/brands?per_page=100', 'AdminBrand');
$list('/admin/authors?per_page=100', 'AdminAuthor');
$list('/admin/isbn?per_page=100', 'IsbnRow');
$list('/admin/ebooks/files', 'DigitalFile');
$list('/admin/inventory?per_page=100', 'InventoryRow');
$list('/admin/inventory/movements?per_page=100', 'StockMovement');
foreach ($list('/admin/purchases', 'Purchase') as ['id' => $id]) {
    $check("/admin/purchases/$id", 'T.Purchase');
}
foreach (array_slice($list('/admin/vendors', 'Vendor'), 0, 3) as ['id' => $id]) {
    $check("/admin/vendors/$id", 'T.Vendor');
}
$list('/admin/media', 'MediaItem');

$file = sys_get_temp_dir() . '/gimt-admin-contract-' . getmypid() . '.ts';
file_put_contents($file, $code);
passthru('node ' . escapeshellarg("$frontend/node_modules/typescript/bin/tsc") . ' --noEmit --strict --skipLibCheck --types "" --module esnext --moduleResolution bundler ' . escapeshellarg($file), $exit);
echo $empty === [] ? '' : 'No data, so not proven: ' . implode(', ', $empty) . "\n";
echo $exit === 0 ? "All answers match the types.\n" : "Mismatch, see $file\n";
if ($exit === 0) {
    unlink($file);
}
exit($exit);
