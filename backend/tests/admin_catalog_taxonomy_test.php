<?php
declare(strict_types=1);

use Gimt\Core\Db;
use Gimt\Support\Permissions;

require_once __DIR__ . '/admin_catalog_fixtures.php';

$admin = Shop::staff();
$books = $admin->send('POST', '/admin/categories', ['name' => 'Books & Textbooks', 'slug' => 'books'])['data'];
$school = $admin->send('POST', '/admin/categories', ['name' => 'School Books', 'parent_id' => $books['id'], 'seo_content' => '<h2>Hi</h2><script>x</script>'])['data'];
$pens = $admin->send('POST', '/admin/categories', ['name' => 'Pens'])['data'];
$product = Shop::existing(['name' => 'Maths', 'category_id' => $school['id']]);
$redirects = static fn (): array => Db::pairs('SELECT from_path, to_path FROM redirects ORDER BY from_path');

test('categories form a two-level tree with rolled-up counts', static function () use ($admin, $books, $school, $pens): void {
    same(['/category/books', '/category/books/school-books', '<h2>Hi</h2>'], [$books['url'], $school['url'], $school['seo_content']]);
    same([true, true, []], [$books['is_active'], $books['show_in_menu'], $books['children']]);
    $tree = $admin->send('GET', '/admin/categories')['data'];
    same([$books['id'], $pens['id']], array_column($tree, 'id'));
    same([1, 1], [$tree[0]['product_count'], $tree[0]['children'][0]['product_count']]);
    $save = static fn (array $category, array $values): array => array_keys($admin->send('PUT', "/admin/categories/{$category['id']}", $values + $category)['error']['fields'] ?? []);
    same(['parent_id'], array_keys($admin->send('POST', '/admin/categories', ['name' => 'Third level', 'parent_id' => $school['id']])['error']['fields']));
    same(['parent_id'], $save($books, ['parent_id' => $pens['id']]));
    same(['parent_id'], $save($books, ['parent_id' => $books['id']]));
    same(['slug'], $save($pens, ['slug' => 'books']));
    same(3, Db::value("SELECT COUNT(*) FROM categories"), 'refused categories are rolled back');
});

test('a new category address redirects its subcategories too and keeps rules working', static function () use ($admin, $books, $school, $redirects): void {
    $collection = Db::insert('collections', ['name' => 'Rule', 'slug' => 'rule', 'mode' => 'rule', 'rules' => ['category' => 'pens,books', 'sort' => 'newest']]);
    same('/category/textbooks', $admin->send('PUT', "/admin/categories/{$books['id']}", ['slug' => 'textbooks'] + $books)['data']['url']);
    same(['/category/books' => '/category/textbooks', '/category/books/school-books' => '/category/textbooks/school-books'], $redirects());
    same(['category' => 'pens,textbooks', 'sort' => 'newest'], $admin->send('GET', "/admin/collections/$collection")['data']['rules']);
    Db::exec('DELETE FROM redirects');
});

test('reordering moves categories, or refuses the whole list', static function () use ($admin, $books, $school, $pens, $redirects): void {
    $send = static fn (array $items): array => $admin->send('POST', '/admin/categories/reorder', ['items' => $items]);
    same(422, $send([['id' => $pens['id'], 'sort_order' => 1, 'parent_id' => null], ['id' => $school['id'], 'sort_order' => 1, 'parent_id' => $pens['id']], ['id' => $pens['id'], 'sort_order' => 1, 'parent_id' => $books['id']]])['status']);
    same($books['id'], Db::value('SELECT parent_id FROM categories WHERE id = ?', [$school['id']]));
    $tree = $send([['id' => $pens['id'], 'sort_order' => 1, 'parent_id' => null], ['id' => $books['id'], 'sort_order' => 2, 'parent_id' => null], ['id' => $school['id'], 'sort_order' => 1, 'parent_id' => $pens['id']]])['data'];
    same([[$pens['id'], $books['id']], '/category/pens/school-books'], [array_column($tree, 'id'), $tree[0]['children'][0]['url']]);
    same(['/category/textbooks/school-books' => '/category/pens/school-books'], $redirects());
});

test('categories with subcategories, products or coupons cannot be deleted', static function () use ($admin, $books, $school, $pens): void {
    same([409, 409], [$admin->send('DELETE', "/admin/categories/{$pens['id']}")['status'], $admin->send('DELETE', "/admin/categories/{$school['id']}")['status']]);
    $coupon = Db::insert('coupons', ['code' => 'BOOKS10', 'title' => 'Books', 'type' => 'percent', 'value' => 10, 'category_id' => $books['id']]);
    same(409, $admin->send('DELETE', "/admin/categories/{$books['id']}")['status']);
    Db::delete('coupons', ['id' => $coupon]);
    same([200, 404], [$admin->send('DELETE', "/admin/categories/{$books['id']}")['status'], $admin->send('DELETE', "/admin/categories/{$books['id']}")['status']]);
});

test('brands: unique address, redirect, search text, no deletion while in use', static function () use ($admin, $product, $redirects): void {
    $brand = $admin->send('POST', '/admin/brands', ['kind' => 'publisher', 'name' => 'Arihant', 'logo' => '/images/brands/arihant.webp'])['data'];
    same(['arihant', true, 0], [$brand['slug'], $brand['is_active'], $brand['product_count']]);
    same(422, $admin->send('POST', '/admin/brands', ['kind' => 'brand', 'name' => 'Other', 'slug' => 'arihant'])['status']);
    same(422, $admin->send('POST', '/admin/brands', ['kind' => 'brand', 'name' => 'Other', 'logo' => 'javascript:alert(1)'])['status']);
    Db::update('products', ['brand_id' => $brand['id']], ['id' => $product]);
    $renamed = $admin->send('PUT', "/admin/brands/{$brand['id']}", ['name' => 'Arihant Books', 'slug' => 'arihant-books'] + $brand)['data'];
    same(['arihant-books', 1, '/brand/arihant-books'], [$renamed['slug'], $renamed['product_count'], $redirects()['/brand/arihant']]);
    check(str_contains(Db::value('SELECT search_text FROM products WHERE id = ?', [$product]), 'Arihant Books'), 'search text follows the name');
    same([1, 0], [$admin->send('GET', '/admin/brands?kind=publisher&q=ariha')['meta']['total'], $admin->send('GET', '/admin/brands?kind=brand')['meta']['total']]);
    same(409, $admin->send('DELETE', "/admin/brands/{$brand['id']}")['status']);
    Db::update('products', ['brand_id' => null], ['id' => $product]);
    same(200, $admin->send('DELETE', "/admin/brands/{$brand['id']}")['status']);
});

test('terms: the address is unique per type and the type is fixed', static function () use ($admin, $product, $redirects): void {
    $exam = $admin->send('POST', '/admin/terms', ['type' => 'exam', 'name' => 'UPSC', 'is_popular' => true])['data'];
    same(201, $admin->send('POST', '/admin/terms', ['type' => 'subject', 'name' => 'UPSC'])['status']);
    same(422, $admin->send('POST', '/admin/terms', ['type' => 'exam', 'name' => 'Other', 'slug' => 'upsc'])['status']);
    same(['type'], array_keys($admin->send('PUT', "/admin/terms/{$exam['id']}", ['type' => 'class'] + $exam)['error']['fields']));
    $admin->send('PUT', "/admin/terms/{$exam['id']}", ['slug' => 'civil-services'] + $exam);
    same('/exam/civil-services', $redirects()['/exam/upsc']);
    Db::insert('product_terms', ['product_id' => $product, 'term_id' => $exam['id']]);
    same([1], array_column($admin->send('GET', '/admin/terms?type=exam')['data'], 'product_count'));
    same(409, $admin->send('DELETE', "/admin/terms/{$exam['id']}")['status']);
});

test('authors can be added, edited and deleted', static function () use ($admin): void {
    $author = $admin->send('POST', '/admin/authors', ['name' => 'M. Laxmikanth', 'bio' => "Line one\nLine two"])['data'];
    same(['m-laxmikanth', "Line one\nLine two"], [$author['slug'], $author['bio']]);
    same('Laxmikanth', $admin->send('PUT', "/admin/authors/{$author['id']}", ['name' => 'Laxmikanth'] + $author)['data']['name']);
    same([200, 404], [$admin->send('DELETE', "/admin/authors/{$author['id']}")['status'], $admin->send('PUT', "/admin/authors/{$author['id']}", $author)['status']]);
});

test('collections: chosen products keep their order, rules are checked', static function () use ($admin, $product, $school): void {
    $second = Shop::existing(['name' => 'Cheap', 'category_id' => $school['id'], 'price' => '49.00']);
    $manual = $admin->send('POST', '/admin/collections', ['name' => 'Picks', 'mode' => 'manual', 'product_ids' => [$second, $product]])['data'];
    same([[$second, $product], 2, null], [array_column($manual['products'], 'id'), $manual['product_count'], $manual['rules']]);
    $kept = $admin->send('PUT', "/admin/collections/{$manual['id']}", ['name' => 'Top picks'] + $manual)['data'];
    same([$second, $product], array_column($kept['products'], 'id'), 'products stay when product_ids is not sent');

    $rule = $admin->send('POST', '/admin/collections', ['name' => 'Under 50', 'mode' => 'rule', 'rules' => ['max_price' => '50', 'category' => 'pens', 'is_combo' => false]])['data'];
    same([['max_price' => 50, 'category' => 'pens'], 1], [$rule['rules'], $rule['product_count']]);
    $fields = static fn (array $rules): array => array_keys($admin->send('POST', '/admin/collections', ['name' => 'X', 'mode' => 'rule', 'rules' => $rules])['error']['fields']);
    same([['rules'], ['rules'], ['rules.flag'], ['rules.min_discount']], [$fields([]), $fields(['p.price' => 1]), $fields(['flag' => 'stock_qty']), $fields(['min_discount' => 500])]);

    ['doc' => $doc, 'revision' => $revision] = $admin->send('GET', '/admin/design')['data'];
    $doc['home']['sections'][] = ['id' => 'under-50', 'type' => 'products', 'settings' => ['source' => ['type' => 'collection', 'slug' => $rule['slug']]]];
    same(200, $admin->send('PUT', '/admin/design', ['doc' => $doc, 'revision' => $revision])['status']);
    same(409, $admin->send('DELETE', "/admin/collections/{$rule['id']}")['status'], 'used by the design');
    same(200, $admin->send('DELETE', "/admin/collections/{$manual['id']}")['status']);
});

test('the ISBN manager finds and repairs missing and wrong numbers', static function () use ($admin, $school): void {
    $make = static function (string $name, ?string $isbn) use ($school): int {
        $id = Shop::existing(['name' => $name, 'is_book' => 1, 'category_id' => $school['id']]);
        $isbn === null ?: Db::insert('product_books', ['product_id' => $id, 'isbn13' => $isbn, 'edition' => '3rd']);
        return $id;
    };
    [$missing, $wrong] = [$make('Missing', null), $make('Wrong', '9780306406158')];
    $make('Right', '9780306406157');
    $ids = static fn (string $query): array => array_column($admin->send('GET', "/admin/isbn?$query")['data'], 'product_id');
    same([[$missing], [$wrong], 3], [$ids('problem=missing'), $ids('problem=invalid'), count($ids(''))]);
    same([true, true, false], array_column($admin->send('GET', '/admin/isbn')['data'], 'is_valid'), 'missing is not wrong');
    same(['isbn13'], array_keys($admin->send('PATCH', "/admin/isbn/$wrong", ['isbn13' => '9780306406157'])['error']['fields']));
    $fixed = $admin->send('PATCH', "/admin/isbn/$wrong", ['isbn10' => '0-14-143951-3'])['data'];
    same(['9780141439518', '0141439513', true, '3rd'], [$fixed['isbn13'], $fixed['isbn10'], $fixed['is_valid'], $fixed['edition']]);
    same([], $ids('problem=invalid'));
});

test('options list what forms need', static function () use ($admin): void {
    $options = $admin->send('GET', '/admin/options')['data'];
    same(['categories', 'brands', 'authors', 'vendors', 'terms'], array_keys($options));
    same(['id', 'name', 'parent_id'], array_keys($options['categories'][0]));
});

test('login gives an admin session only to staff', static function (): void {
    $password = bin2hex(random_bytes(8));
    Db::insert('users', ['name' => 'Boss', 'email' => 'boss@cat.test', 'role' => 'manager', 'password_hash' => Gimt\Support\Auth::hash($password)]);
    Db::insert('users', ['name' => 'Buyer', 'email' => 'buyer@cat.test', 'password_hash' => Gimt\Support\Auth::hash($password)]);
    $browser = new Browser();
    same(401, $browser->send('POST', '/admin/login', ['email' => 'buyer@cat.test', 'password' => $password])['status']);
    same(401, $browser->send('POST', '/admin/login', ['email' => 'boss@cat.test', 'password' => 'wrong'])['status']);
    same(401, $browser->send('GET', '/admin/me')['status']);
    $me = $browser->send('POST', '/admin/login', ['email' => 'boss@cat.test', 'password' => $password])['data'];
    same(['Manager', 'edit', 'view', false], [$me['user']['role_label'], $me['user']['permissions']['products'], $me['user']['permissions']['settings'], isset($me['user']['permissions']['staff'])]);
    same($me['user'], $browser->send('GET', '/admin/me')['data']['user']);
    same(422, $browser->send('POST', '/admin/password', ['current_password' => 'nope', 'password' => 'long enough'])['status']);
    same(200, $browser->send('POST', '/admin/password', ['current_password' => $password, 'password' => 'long enough 1'])['status']);
    same([200, 401], [$browser->send('POST', '/admin/logout')['status'], $browser->send('GET', '/admin/me')['status']]);
});

test('every route needs a login and the right permission', static function (): void {
    // route => [method, resource]; "any" = every member of staff
    $routes = [
        ['GET', '/admin/me', 'any'], ['GET', '/admin/options', 'any'],
        ['GET', '/admin/dashboard', 'dashboard'], ['GET', '/admin/search?q=ab', 'dashboard'], ['GET', '/admin/notifications', 'dashboard'],
        ['GET', '/admin/products', 'products'], ['GET', '/admin/products/export', 'products'], ['GET', '/admin/products/999999', 'products'], ['POST', '/admin/products', 'products'],
        ['PUT', '/admin/products/999999', 'products'], ['DELETE', '/admin/products/999999', 'products'], ['POST', '/admin/products/999999/duplicate', 'products'],
        ['POST', '/admin/products/bulk', 'products'], ['POST', '/admin/products/import', 'products'],
        ['GET', '/admin/categories', 'categories'], ['POST', '/admin/categories', 'categories'], ['PUT', '/admin/categories/999999', 'categories'], ['DELETE', '/admin/categories/999999', 'categories'], ['POST', '/admin/categories/reorder', 'categories'],
        ['GET', '/admin/collections', 'categories'], ['GET', '/admin/collections/999999', 'categories'], ['POST', '/admin/collections', 'categories'], ['PUT', '/admin/collections/999999', 'categories'], ['DELETE', '/admin/collections/999999', 'categories'],
        ['GET', '/admin/terms', 'categories'], ['POST', '/admin/terms', 'categories'], ['PUT', '/admin/terms/999999', 'categories'], ['DELETE', '/admin/terms/999999', 'categories'],
        ['GET', '/admin/brands', 'books'], ['POST', '/admin/brands', 'books'], ['PUT', '/admin/brands/999999', 'books'], ['DELETE', '/admin/brands/999999', 'books'],
        ['GET', '/admin/authors', 'books'], ['POST', '/admin/authors', 'books'], ['PUT', '/admin/authors/999999', 'books'], ['DELETE', '/admin/authors/999999', 'books'],
        ['GET', '/admin/isbn', 'books'], ['PATCH', '/admin/isbn/999999', 'books'],
        ['GET', '/admin/ebooks/files', 'books'], ['POST', '/admin/ebooks/files', 'books'], ['PATCH', '/admin/ebooks/files/999999', 'books'], ['DELETE', '/admin/ebooks/files/999999', 'books'],
        ['GET', '/admin/inventory', 'inventory'], ['GET', '/admin/inventory/movements', 'inventory'], ['POST', '/admin/inventory/adjust', 'inventory'], ['PATCH', '/admin/inventory/999999', 'inventory'],
        ['GET', '/admin/purchases', 'vendors'], ['GET', '/admin/purchases/999999', 'vendors'], ['POST', '/admin/purchases', 'vendors'], ['PUT', '/admin/purchases/999999', 'vendors'], ['POST', '/admin/purchases/999999/receive', 'vendors'], ['POST', '/admin/purchases/999999/cancel', 'vendors'],
        ['GET', '/admin/vendors', 'vendors'], ['GET', '/admin/vendors/999999', 'vendors'], ['POST', '/admin/vendors', 'vendors'], ['PUT', '/admin/vendors/999999', 'vendors'],
        ['GET', '/admin/media', ['products', 'cms', 'books', 'categories']], ['POST', '/admin/media', ['products', 'cms', 'books', 'categories']], ['DELETE', '/admin/media/999999', ['products', 'cms', 'books', 'categories']],
    ];
    $guest = new Browser();
    $browsers = array_map(static fn (string $role): Browser => Shop::staff($role), array_combine(array_keys(Permissions::roles()), array_keys(Permissions::roles())));
    foreach ($routes as [$method, $path, $resources]) {
        same(401, $guest->send($method, $path, $method === 'GET' ? null : [])['status'], "guest $method $path");
        foreach ($browsers as $role => $browser) {
            $level = $method === 'GET' ? 'view' : 'edit';
            $allowed = $resources === 'any' || array_filter((array) $resources, static fn (string $r): bool => Permissions::can($role, $r, $level)) !== [];
            $status = $browser->send($method, $path, $method === 'GET' ? null : [])['status'];
            check($allowed ? in_array($status, [200, 404, 422], true) : $status === 403, "$role $method $path answered $status");
        }
    }
    $guest->cookies['gimt_admin'] = 'forged';
    same(401, $guest->send('GET', '/admin/products')['status']);
    same(403, $browsers['super_admin']->send('POST', '/admin/brands', ['name' => 'x'], ['x-gimt-client' => ''])['status'], 'CSRF header is required');
});
