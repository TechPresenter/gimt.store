# Backend developer guide

Core PHP 8.2+, no Composer. `Gimt\Foo\Bar` loads from `backend/src/Foo/Bar.php`. The contract is `docs/API.md` and `frontend/src/types/*.ts`.

| Namespace | What it holds |
|---|---|
| `Gimt\Core` | request, response, router, database, validation, cache, logging |
| `Gimt\Support` | shared domain services: use these instead of writing your own price, stock, auth or mail code |
| `Gimt\Api` | site, categories, auth and profile endpoints (`routes/core.php`) |
| `Gimt\Console` | `bin/console.php` commands |
| `Gimt\Email` | e-mail studio: templates, builder blocks (`Render`), flows (`Flows`), campaigns, consent, tracking (`routes/email.php`) |
| `Gimt\Messaging` | WhatsApp through Snapkio: rules per event, queue, consent, webhook (`routes/integrations.php`) |
| `Gimt\Courier` | parcels booked with Shiprocket, Shipway and Shadowfax: partners, booking, following, labels, webhooks (`routes/couriers.php`) |
| `Gimt\Seo` | SEO suite: titles and patterns, structured data, robots.txt, 404 log, site audit (`Audit`), Search Console, PageSpeed and Chrome report (`Google`), rankings, indexing, backlinks, the overview and its marks (`routes/seo.php`) |
| `Gimt\Analytics` | the shop's own visitor statistics: counting, places, reports (`routes/analytics.php`) |
| `Gimt\Clarity` | numbers of Microsoft Clarity: fetching and the shop's own history (`routes/clarity.php`) |
| `Gimt\Security` | sign-in protection of the panel and the Security Center: incidents, checks, backups, audit seal, virus scanner (`routes/security.php`, `routes/security-center.php`) |
| `Gimt\Store`, `Gimt\Admin`, `Gimt\Seed` | the modules built on top |

## Run it

```bash
php bin/console.php migrate                 # create missing tables; --fresh drops everything first (go easy on the shared server)
php bin/console.php create-admin            # asks for name, e-mail and password; or --name= --email= --role=, ADMIN_PASSWORD=
php tests/run.php [name|file]               # tests, on their own database

# Your own server, database and files, next to the shared Apache on 8095:
DB_NAME=gimtstore_test_me php -S 127.0.0.1:8101 -t backend/public backend/public/router.php
```

Real environment variables win over `backend/.env`; every key is described in `backend/.env.example`. Set `STORAGE_DIR` and `MEDIA_DIR` too when uploads must stay out of the project. Production needs one cron line: `* * * * * php /path/backend/bin/console.php cron`. It runs all periodic commands; the table in [DEPLOYMENT.md](DEPLOYMENT.md) lists them with their intervals. E-mail leaves only through cron or `mail:send`.

Tables are in `database/schema.sql` and, for the modules added later, in `database/modules/*.sql` (`design`, `appearance`, `email`, `integrations` with WhatsApp, `seo`, `clarity`, `analytics`, `security`, `couriers`). `migrate` and the tests read all of them, and `cron` runs `migrate` by itself when these files have changed. It only creates tables that are missing: a new column in an existing table has to be added by hand on servers that are already running.

## Add a route file

Any `routes/*.php` is loaded under `/api/v1`, with the CSRF check already applied.

```php
return static function (Router $r): void {
    $r->get('/products/{slug}', [ProductController::class, 'show']);
    $r->group('/admin', [], static function (Router $r): void {
        $r->get('/orders/{id:int}', [OrderController::class, 'show'], [Auth::requireAdmin('orders')]);
    });
};
```

```php
public function show(Request $request, int $id): Response
{
    $order = Db::one('SELECT * FROM orders WHERE id = ?', [$id]) ?? throw ApiException::notFound('This order does not exist.');
    return Response::json($order);
}
```

- `{slug}` is one segment, `{id:int}` digits passed as `int`, `{path:any}` the rest with slashes. `/products/by-ids` wins over `/products/{slug}` in any order.
- Controllers are created without arguments. Middleware is `fn (Request, callable $next): Response`.
- Every write needs `X-GIMT-Client: web`; an `Origin` header must be allowed. `/webhooks/*` is exempt.
- A syntax error in one route file breaks the whole API: run `php -l` before saving into the shared tree.

## Core

**Db**: static helpers on one connection. `Db::instance()` gives a handle with the same methods. Session time zone is +05:30, strict mode, READ COMMITTED, and a lock shows the row as it is now on every version of MariaDB.

```php
Db::all($sql, $params): array          Db::one(...): ?array          Db::value(...): mixed
Db::column(...): array                 Db::pairs(...): array         Db::each(...): Generator     // exports
Db::exec($sql, $params): int           Db::insert('faqs', $row): int Db::insertMany('faqs', $rows)
Db::update('faqs', $data, ['id' => 5]): int                          Db::delete('faqs', ['id' => [1, 2]]): int
Db::all('... WHERE id IN (' . Db::in($ids) . ')', $ids);             // [] matches nothing
Db::tx(fn () => ...): mixed            // nested = savepoint; a deadlock reruns the outer callback once
Db::afterCommit(fn () => ...)          // cache flushes
Db::isDuplicate($exception): bool      // unique key violation
```

Integers come back as `int`, DECIMAL as `string`. Arrays are stored as JSON, booleans as 0/1. Table and column names passed to the helpers are checked; never put user input into SQL text.

**Request**

```php
$request->query('q'); ->int('min', 0, 0, 100); ->float('min_price'); ->bool('in_stock'); ->csv('brand'); ->enum('sort', [...], 'newest'); ->date('from');
$request->page(); ->perPage(20, 100);
$request->validate([...]);  ->validate([...], partial: true);  ->fill($row)->validate([...]);  ->body();  ->rawBody();  ->file('file');
$request->ip(); ->userAgent(); ->header('range'); ->cookie('gimt_cart');  $request->user; $request->admin;
$request->isFromFrontend();            // it knows PROXY_SECRET
$request->isFromServer();              // ip() is a server of ours, not a visitor
```

**Response**: `no-store` unless `cachePublic()` is called.

```php
Response::json($data, $meta = [], $status = 200);
Response::paginated($items, $total, $page, $perPage, ['status_counts' => $counts]);
Response::json($list)->cachePublic();                                  // catalogue and content GETs
Response::file($request, $path, 'Polity.pdf', 'application/pdf', inline: true);   // byte ranges
Response::csv('orders.csv', ['Order', 'Total'], $rows);                // any iterable; formulas are neutralised
Response::xml($xml);  Response::empty();                              // 204
Cookies::set('gimt_cart', $token, 60 * 86400);  Cookies::forget('gimt_cart');     // HttpOnly, Lax
```

**ApiException**: throw it for anything the customer should read. `validation(['field' => 'message'], 'optional summary')`, `unauthenticated()`, `forbidden()`, `notFound($message, ['redirect_to' => '/x'])`, `conflict($message)`, `priceChanged()`, `outOfStock($message)`, `rateLimited($seconds)`, `payment($message)`. Any other exception becomes a generic 500, with details in `storage/logs` (and in `error.debug` when `APP_ENV=local`).

**Validator**: returns only declared fields, cleaned.

```php
$input = $request->validate([
    'email' => 'required|email', 'message' => 'required|text|max:2000', 'qty' => 'int|min:1|default:1',
    'kind' => 'required|in:bulk_order,partnership',
    'items' => 'array|max:50', 'items.*.product_id' => 'int', 'items.*.qty' => 'required|int|min:1',
    'book' => 'array', 'book.isbn13' => 'isbn',
]);
```

- `string` is one line (line breaks become spaces, max 255); use `text` for multi-line input (max 20000) and `text|max:200000` for HTML, then `HtmlSanitizer::clean()`. `raw` is untouched.
- Others: `email phone own_number pincode gstin isbn slug url int numeric bool date datetime in: min: max: default: array required`.
- Missing optional fields come back as `null` (`false` for bool, `[]` for lists). With `partial: true` they are left out, which suits `Db::update()`. `fill($row)` takes them from the stored record, for a PUT whose rules need the whole record.
- For a body that is a bare list: `Validator::check(['rows' => $request->body()], ['rows' => 'required|array', 'rows.*.key' => 'required|string'])`.

**Others**

```php
Config::str('cashfree.app_id'); Config::int(...); Config::list(...); Config::isLocal(); Config::url('/offers'); Config::webhook('cashfree'); Config::storage('ebooks'); Config::media('products/a.webp');
RateLimiter::hit('contact', $request->ip(), 5, 3600);        // throws 429; allow() returns bool; clear() forgets; release() takes a hit back
FileCache::remember('catalog:home', 60, fn () => ...);       // "group:key"; flush('catalog')
Logger::info('message', ['order' => 5]);  ::warning() ::error() ::exception($e)   // secret-looking keys are removed
Http::request('POST', $url, ['a' => 1], ['x-api-version' => '...'], timeout: 15);  // ['status', 'body', 'json']; throws RuntimeException when nothing answers
```

Use `Http` for outgoing calls, not `curl_*`: the shared Apache on this machine has no curl extension. Call `RateLimiter` outside transactions; it counts an IPv6 address as its /64 network. The numbers for login and registration are `limits.*` in `config/config.php`. Only failed logins count, and a new password lifts every login lock of that account. Keep "catalog:" for caches that depend on products or categories, so `CategoryTree::flush()` clears them.

## Support

**Auth**

```php
Auth::requireUser()                      // middleware: $request->user is set
Auth::optionalUser()
Auth::requireAdmin('orders')             // GET needs view, the rest edit; sets $request->admin
Auth::requireAdmin(['products', 'cms'])  // any of them
Auth::requireAdmin()                     // any staff member
Auth::requireAdmin('dashboard', 'view')  // fixed level, e.g. POST /notifications/read
Auth::login($request, Auth::STORE, $email, $password): array     // rate limited; starts the session. The panel: Gimt\Security\SignIn
Auth::logout($request, Auth::ADMIN);   Auth::changePassword($request, Auth::ADMIN, $current, $new);
Auth::adminUser($row): array             // AdminUser        Auth::publicUser($row): array   // User
Auth::setPassword($userId, $password);   // the only way to store one: follows the policy for staff
Auth::hash($password); Auth::endSessions($userId); Auth::newToken(); Auth::PASSWORD_RULE
```

`POST /admin/login`, `/admin/logout`, `/admin/password` and `GET /admin/me` belong to the admin module and only need these calls. Store random tokens as `hash('sha256', $token)`.

**Later**: `Later::add(fn)` runs work after the answer has left. Only for what may be lost with the process; everything else goes into a queue.

**Hooks**: the commerce module merges the guest cart by registering in its route file:

```php
Hooks::on('user.login', static fn (array $user, Request $request) => CartService::mergeGuest($user['id'], $request->cookie('gimt_cart')));
```

It fires after login and registration, before `cart_count` is read. `user.registered` has the same arguments.

**Money, Pricing, Format**: arithmetic in integer paise only.

```php
Money::paise('299.50') === 29950;  Money::decimal(29950) === '299.50';  Money::rupees(29950) === 299.5;  Money::format(29950) === '₹299.50';
Money::percent($paise, 10);  Money::splitGst($gross, 18): ['taxable', 'tax'];  Money::splitTax($tax, $intraState): ['cgst', 'sgst', 'igst'];
Money::allocate($discount, [$lineId => $lineTotal, ...]);       // adds up exactly
Pricing::forProducts($ids)[$id]['price'];                       // paise, deals applied; also mrp, deal_id, deal_ends_at
Format::iso($row['created_at']);  Format::money($row['price']);  Format::json($row['bullets']);  Format::date($row['eta']);
```

In SQL use `Pricing::PRICE` and `Pricing::DISCOUNT_PERCENT` with `FROM products p` + `Pricing::DEALS`. The aliases `p` and `dl` are fixed.

**ProductCards**: `ProductCard[]` in two queries. Fragments may use `p`, `c` (category), `b` (brand), `dl` and `Pricing::PRICE`.

```php
ProductCards::find('p.is_trending = 1', [], 'p.sold_count DESC', 12, $offset);  ProductCards::count('p.is_trending = 1');
ProductCards::byIds([5, 2, 9]);                    // keeps the order; byIds($ids, visibleOnly: false) for carts
'SELECT b.slug, COUNT(*) FROM ' . ProductCards::FROM . ' WHERE ' . ProductCards::VISIBLE . ' GROUP BY b.id';   // facets
```

Never pass user input as `$where` or `$order` text. Digital products report `max_per_order` 1 and are always in stock.

**CategoryTree** (cached 5 minutes): `tree()`, `tree(menuOnly: true)`, `node('books-textbooks')`, `find($slugOrId)`, `descendantIds('books-textbooks')`, `url($id)`, `breadcrumbs($id)` (without Home), `flush()`.

**Stock**: the only code that writes `stock_qty`. Digital products are skipped.

```php
Db::tx(function () use ($quantities, $total) {      // [productId => qty]
    $products = Stock::lock(array_keys($quantities));
    $prices = Pricing::forProducts(array_keys($quantities));
    // compare totals, insert the order, then:
    Stock::reserve($quantities, $orderId);          // throws out_of_stock, all or nothing
});
Stock::release($quantities, $orderId, 'cancel');    // or 'return'; guard with orders.stock_released
Stock::adjust($productId, -2, 'damage', 'Torn covers', $adminId);  Stock::adjust($id, 50, 'purchase', refType: 'purchase', refId: 7);
Stock::set($productId, 40, 'adjustment', 'Stock count', $adminId);
```

**After saving catalogue data** call `SearchIndexer::update([$productId])` (or `remove()` after deleting), `CategoryTree::flush()` and `IndexNow::queue('/product/' . $slug)`.

**Search**: `Search::query('laxmikant polity')` returns `->ids` (ranked, visible) and `->didYouMean`. Keep the ranking with `ORDER BY FIELD(p.id, ...)`.

**Settings**: `Settings::get('cod_fee')`, `Settings::get('seller.state')`, `Settings::site()` (SiteSettings), `Settings::admin()` (AdminSettings), `Settings::update($body): array` (validates a partial body, returns changed keys), `Settings::cashfreeConfigured()`, `Settings::paymentSimulator()`.

**Mail**: `Mailer::queue($email, $name, MailTemplates::orderPlaced($order, $items))`. Arguments are database rows. Templates: `welcome verifyEmail resetPassword orderPlaced paymentReceived orderStatus shipped ebookReady refund quoteReceived quoteSent contactReceived vendorApplied staffAlert`. `Mailer::sendNow()` throws on failure (settings test). `mail:send` works for up to 45 seconds over one connection to the mail server. `email_outbox.next_at` is the time of the next attempt, and the end of the claim while a process delivers the mail. A refused mail is tried six times, the last time 26 hours after the first, then staff get a notification; `mail:retry` queues it again. While the mail server cannot be reached or refuses the shop as the sender, everything waits without using up attempts, and staff are told once a day. With `MAIL_DRIVER=log`, mails are HTML files in `storage/logs/mail`.

**Uploads**

```php
Uploads::image($request->file('file'), 'banners', $adminId, $alt): array    // MediaItem; store its "path"
Uploads::FOLDERS;  Uploads::mediaItem($row);  Uploads::deleteImage($mediaId);
Uploads::ebook($request->file('file')): array                               // columns for digital_files
Uploads::ebookPath($row['storage_path']);  Uploads::deleteEbook($row['storage_path']);
foreach (Csv::rows(Uploads::checked($file, 5), ['sku', 'name']) as $line => $row) { ... }
```

`$request->file()` returns null when nothing was sent. `/media/w320/products/a.webp` makes a resized copy that Apache then serves by itself (only for folders in `Uploads::FOLDERS`), so call `ImageResizer::purge('products/a.webp')` after replacing a file under the same name.

**Others**

```php
Audit::log($request, 'order.status', 'order', $id, 'Marked GIMT1001 as packed');         // every admin write, after the change
Audit::note('cod_limit', $old, $new);  Audit::compare($before, $after);                    // before log(), for values that are not a row of the entity
Incidents::report('guessing', $ip, 'medium', 'Somebody guesses passwords', $text);        // Gimt\Security: something looks wrong
Notifier::add('order', 'New order GIMT1001', '₹799 · Delhi', '/admin/orders/12');
Counter::orderNumber(); ::invoiceNumber(); ::quoteNumber(); ::purchaseNumber();           // invoices: inside the transaction
HtmlSanitizer::clean($html): ?string;  Slug::make($text);  Slug::unique('products', $name, $id);  Slug::unique('terms', $name, $id, ['type' => 'exam']);
Isbn::normalise($text): ?string;  Isbn::isValid();  Isbn::to13();  Isbn::to10();
Permissions::can($role, 'orders', 'edit');  Permissions::label($role);  IndexNow::sendQueued();
```

## Console

`migrate`, `seed`, `create-admin`, `key:generate`, `design:export`, `search:reindex`, `flows:run`, `mail:send`, `mail:retry`, `whatsapp:send`, `orders:expire`, `parcels:follow`, `refunds:sync`, `seo:work`, `seo:audit`, `clarity:fetch`, `indexnow:send`, `security:open`, `security:reset-two-factor`, `security:check`, `security:accept-code`, `security:reseal`, `backup:make`, `backup:restore`, `db:export`, `cleanup`, `cron`, `demo:clear`.

- `seed` calls `Gimt\Seed\Seeder::run(Db $db, array $options)`; `--fresh --only=x` arrives as `['fresh' => true, 'only' => 'x']`. It reindexes search afterwards.
- `orders:expire` calls `Gimt\Store\Checkout\OrderService::expireUnpaid(): int` (static, returns how many).
- `parcels:follow` calls `Gimt\Courier\Following::run()`: asks the shipping partners about parcels that are due, 25 seconds at most.
- `refunds:sync` asks Cashfree about refunds that are still pending; `cron` does it every 15 minutes.
- `flows:run` calls `Gimt\Email\Engine::run()`: finds people for flows, moves everybody one step on (`Flows\Runner`, one transaction per step, so two runs never do a step twice) and queues the next portion of campaigns. It stops after 35 seconds; the mails leave with `mail:send`.
- `seo:audit` checks the whole shop at once or continues a running check; `cron` does 25 seconds of it per minute and starts one every 7 days.
- `seo:work` does the periodic work of the SEO pages (`Gimt\Seo\Jobs`); `cron` gives it 12 seconds a minute.
- `mail:retry` queues mails again that failed in the last 7 days (`--days=30` for more). Run it after fixing the cause.
- `security:open` and `security:reset-two-factor <e-mail>` are the way back in when rules, locks or a lost phone keep everybody out of the panel.
- `backup:make` and `backup:restore <number or file>` do the same as the page Backups; on a new server only the console can. `security:accept-code` after every update, `security:reseal` after a change of `APP_KEY`.
- `db:export <file.sql> [--database=name]` (`SqlExport`) writes tables and rows for the first import on another server. A new table with keys, logs or waiting messages belongs into `SqlExport::EMPTY`.
- `demo:clear` keeps demo users with real orders, and archives demo products that appear in real orders or purchases.
- `cleanup` deletes guest carts older than 60 days; carts of signed-in customers stay. Of visits older than the chosen number of months it keeps the totals of each day.

## Tests

`tests/run.php` empties database `gimtstore_test_core` (or `DB_NAME`, which must contain "test"), rebuilds it only when `schema.sql` changes, and uses temporary storage and media folders. Without an argument it runs every `*Test.php` and `*_test.php`. Write `MyTest.php` anywhere and run `php tests/run.php path/to/MyTest.php`.

```php
test('guests get an empty cart', static function (): void {
    $browser = new Browser();                                 // keeps cookies, no web server needed
    same([], $browser->send('GET', '/cart')['data']['items']);
    throws('out_of_stock', static fn () => Stock::reserve([makeProduct(['stock_qty' => 0]) => 1], 1));
});
```

**PHP versions**: the code runs on PHP 8.2 and newer. `php_version_test.php` reads every file token by token for syntax and functions that came later, also when the tests themselves run on a newer PHP. A newer function may be used after it got a line in `src/polyfills.php`. The test does not see functions that only behave differently, so try a release on the oldest version as well.

If your own tests hit a rate limit: `Db::exec('DELETE FROM rate_limits')` in your test database.

## Deployment notes

- Point the web root at `backend/public`, or set `PUBLIC_DIR`. `node tools/package-backend.mjs` makes the zips for shared hosting ([HOSTINGER.md](HOSTINGER.md)); `node tools/checks/package-backend.mjs` unpacks them and tries the API. Apache needs `mod_rewrite` and `AllowOverride All`.
- The Next.js server must forward the visitor's address in `X-Forwarded-For` and be listed in `TRUSTED_PROXIES` (default: this machine only; the header of anybody else is ignored), or prove itself with `PROXY_SECRET` in the header `X-Gimt-Proxy`. Otherwise all visitors share one address and one set of rate limits. Pages that fetch for one visitor pass `visitor` to `apiGet()`, as `/search` does.
- Without mod_php, set `upload_max_filesize` and `post_max_size` in php.ini to at least `EBOOK_MAX_MB`.

## Admin helpers

`Gimt\Admin\Common`, used by both admin route files (`admin-catalog.php`, `admin-ops.php`).

```php
return ListQuery::from($request)                       // ?page=&per_page= (20, max 100)
    ->search('c.code', 'c.title')                      // ?q= : every word in one of the columns, LIKE escaped
    ->filter('c.type', $request->enum('type', [...]))  // skipped when null
    ->where('c.used_count > ?', [0])
    ->dates('c.created_at')                            // ?from=&to=, both inclusive
    ->sort(['newest' => 'c.id DESC', 'code' => 'c.code'], 'newest')   // ?sort= ; end with a unique column
    ->respond('c.*', 'coupons c', self::shape(...), ['status_counts' => $counts]);
$list->csv('coupons.csv', ['Code', 'Title'], 'c.*', 'coupons c', fn (array $c): array => [$c['code'], $c['title']]);
$rows = $list->rows($columns, $from); $list->page($items, $list->count($from));   // when related rows are loaded in one extra query

$id = Write::run($request, 'coupon.create', null, "Created coupon $code", fn (): int => Db::insert('coupons', $row));   // transaction + audit row
Write::run($request, 'coupon.update', $id, "Updated coupon $code", fn () => Db::update('coupons', $row, ['id' => $id]));
$coupon = Write::find('coupons', $id, 'coupon');       // or 404 "This coupon no longer exists."
Write::unique(['uq_coupons_code' => ['code', 'Another coupon already uses this code.']], fn () => ...);   // duplicate key => 422

ContentChange::published('/offers', "/blog/$slug");    // after the transaction: clears "catalog:" and "content:" caches, queues IndexNow
ContentChange::products($productIds);                  // the same plus the search index
ContentChange::moved("/blog/$old", "/blog/$new");      // inside the transaction: 301 without chains or loops

$range = DateRange::fromRequest($request);             // ?from=&to= inclusive, default last 30 days
$range->bounds();                                      // for "o.placed_at >= ? AND o.placed_at < ?"
$range->previous(); $range->days(); $range->toArray(); $range->buckets(); $range->fold(['2026-12-27' => 79900]);
"SELECT SUM(" . Sales::REVENUE . ") FROM orders o WHERE " . Sales::COUNTED;   // the one definition of a sale; also Sales::LINE_REVENUE and LINE_UNITS (alias oi)
```

Image fields accept only media library paths and `/images/...`: `MediaPath::check(['cover' => $input['cover']])`. HTML fields go through `MediaPath::checkHtml(['body' => $input['body']])` after `HtmlSanitizer::clean()`: it refuses pictures of other websites, which the store's Content-Security-Policy blocks.

Catalogue half, beyond `docs/API.md`:

- Sort keys: products `newest updated name price_asc price_desc stock_asc stock_desc best_selling`; inventory `stock_asc stock_desc name value`; brands and authors `name newest products` (brands also `order`); terms `order name products`; collections `order name newest`; purchases `newest date total`; vendors `newest company`; e-book files `newest title size`; media `newest name size`.
- `category` and `brand` filters take an id or a slug. `flag` is one of `is_featured is_bestseller is_trending is_new is_combo is_book`.
- `DELETE /products/{id}` answers `{deleted, archived, message}`: products in orders, purchases or combos are archived. `POST /products/bulk` answers `{updated, deleted, archived}`. Other deletes answer `{ok: true}`, or 409 with the reason when the entry is in use.
- **E-books** go on sale only with a file (`PaidFiles::READY`): create a draft, upload, activate. `POST /products/bulk` activates all or none and names those without a file. What customers bought stays: the last file of a sold e-book, the e-books in a sold digital set and their type cannot be taken away (`Gimt\Admin\Catalog\Downloads`).
- `GET /products/export` takes the list filters and writes the import format; `?template=1` gives one sample row. Import matches by `sku`. Lists inside a cell are separated by `|`; category, brand and terms are slugs or names (category: slug) and must exist, authors are added. For a known SKU blank cells keep the value and `stock_qty` is ignored. A new printed or packed product needs `weight_grams`; without `is_book`, an author or a book column makes a new row a book. SKU, ISBN and `slug` may appear once per file. At most 2000 rows; each row is saved completely or not at all.
- Dashboard, search, bell and badge counts leave out what the role may not view (`recent_orders` is then `[]`).
- `php tests/admin_catalog_contract.php` compiles every answer against `admin.ts` (set `DB_NAME` to a test database with data).

## Store catalogue and content

`routes/catalog.php`; code in `Gimt\Store\{Catalog,Content,Reviews,Enquiries,Seo}`.

```php
$filter = new ProductFilter(['category' => 'books-textbooks', 'max_price' => 199, 'sort' => 'newest']);   // or ProductFilter::fromRequest($request)
ProductList::cards($filter, 12);  ProductList::total($filter);  ProductList::forRules(['collection' => 'best-sellers'], 12);
Ratings::recalculate($productId);                      // after approving, rejecting, editing or deleting a review; also clears "catalog:"
Promotions::deals();  Promotions::dealOfDay();  Promotions::coupons();
throw Redirects::missing("/brand/$slug", 'This brand does not exist.');   // 404 with redirect_to when the page has moved
```

- **Collection rules** use the keys in `ProductFilter::RULES` plus `sort`. `flag` is one of `ProductFilter::FLAGS`. Unknown keys are ignored, unknown slugs match nothing.
- **Listing**: values of one filter are alternatives, different filters add up. `sort` defaults to `relevance` for searches and hand-picked collections, the rule's own sort for rule collections, else `popular`; `meta.sort` says which one applied.
- **Category facet**: without a chosen category it lists the top categories; with one it lists the subcategories of the same top category. Chosen options stay listed with count 0.
- **Search**: `SearchQuery` searches short forms and Hindi words ("maths", "gk", "गणित") both as typed and as the catalogue's words; names with the typed words come first. "class 12" or "12th" becomes the class filter, "ebooks" restricts the results to digital products. `MysqlSearch` ranks names that contain the words whole first, so "ca" finds "CA Foundation" before "Camlin". Compounds and initials are also searched the way the names of visible products and authors write them (`MysqlSearch::respell()`: "pendrive", "note book", "hc verma"). When no product has all the words, those with the most of them are returned and `meta.partial` is true. Many database servers index only words of three letters or more, so `SearchIndexer` adds the shorter ones to `search_text` in a longer form ("gk__", see `MysqlSearch::padded()`); words are searched by their beginning, so this needs nothing else.
- **Search log**: `SearchResult::isExact()` is false when the words were corrected or only some of them matched. Such a term is stored with 0 results: it stays out of the popular searches and is listed as "nothing found" in the search report. Searches with further filters are not recorded: an empty result then says nothing about the words. A visitor counts once per term and hour. Requests from the Next.js server without a visitor address count once per term in 5 minutes for all visitors together.
- **Caches** are all in the "catalog" group: facets and the sections of designed pages 1 minute, terms and collections 5, sitemap 10, Google feed 15. `CategoryTree::flush()` or `ContentChange` clears them.
- **Public forms** go through `Enquiry::read()`: validation, the hidden `website` field, limits per address and e-mail. The automatic reply goes through `Enquiry::confirm()` with fixed words only, never with text the sender typed: the address is not verified.
- `GET /account/reviews`, `/account/quotes`, `/brands` and `/authors` are paged like the other lists (`PageMeta`).

```bash
DB_NAME=gimtstore_test_catalog php tests/run.php tests/catalog_products_test.php     # and catalog_content_test.php
php tests/catalog_contract.php http://127.0.0.1:8102                                 # responses against api.ts, compiled with tsc; only GETs, but its searches are logged
```

## Design document

What the visual editor and the section Appearance change: theme (with layout and elements), header, footer, floating items and bars, homepage, offers page, landing pages, popups, own CSS, Hindi texts. One JSON document (`frontend/src/types/design.ts`), stored in `design_versions` as one draft, one published and up to 50 archived versions. `routes/design.php`; code in `Gimt\Support\Design`, `Gimt\Admin\Design` and `Gimt\Store\Content\{Design,DesignController,SectionData}`.

```php
Versions::published();  Versions::standard();          // complete documents; the second is the original design from seeds/content/design.php
Document::check($input);                               // ['doc' => cleaned, 'problems' => [path => message]]; 422 with paths for values that can never be saved
Document::complete($stored);                           // fills fields that are new since it was saved, and upgrades older versions
Document::checkTheme($input);                          // a theme on its own, for saved looks
Document::checkFields($fields, $input, 'look');        // fields described with Field, but stored elsewhere (AdminLook)
Design::site();  Design::home();  Design::page($slug);  Design::offerBanners();   // what visitors see now, from the cache
SectionData::load($sections);                          // section id => products, categories, reviews…
References::rename('category', $old, $new);  References::checkUnused('collection', $slug, 'collection');  References::pictureUse('banners/a.webp');
```

- **A new field**: add it to `design.ts` and to `config/design.php` with label, help, limits and a `default`. Validation, the editor's form and older documents follow by themselves. **A new section type** also needs its data in `SectionData::of()`, if it shows any. Keys only the server uses are described in `Field`.
- **Errors and problems**: a script in a link is an error and is never stored. An empty title is a problem: normal in a draft, solved before publishing, ignored in hidden parts.
- **Another shape of the document** (renamed or moved parts) needs a new `Upgrade::SCHEMA` and a step in `Upgrade::document()`, plus `Upgrade::part()` for saved sections. Drafts, versions, blocks, own looks and imported files of every older version go through it when they are read. `tests/fixtures/design-schema-1.json` is a document of the first version; keep one of each.
- **Per device**: `Field::perDevice()` makes `{desktop, tablet, phone}`; `style.tablet` and `style.phone` of a section are `null` or overrides. `DeviceSet` says where something is shown: `all`, `desktop`, `tablet`, `phone`, `desktop_tablet`, `tablet_phone`, `desktop_phone`.
- **Own CSS** goes through `Css::check()`: no `</style`, `@import`, `@charset`, `expression`, `javascript:`, `behavior` or addresses of other sites, at most 50 kB, balanced braces. The answer names line and reason; an unfinished rule is only a problem, a forbidden one an error.
- **Ready looks and layouts** are `theme_presets` and `layout_presets` in `config/design.php`. `design_looks_test.php` checks every one: contrast, installed fonts, and that it can be saved as it is.
- After changing `config/design.php` or `seeds/content/design.php` run `php bin/console.php design:export`; the storefront falls back to that file. A shop that already has a stored design keeps it.
- **What the design points to**: categories, collections, brands, authors and terms that it shows or links to cannot be hidden or deleted (409), nor coupons of its popups deleted. `References::rename()` follows new addresses and coupon codes. An earlier version or an imported file can still bring back links to entries that are gone: `References::gone($doc)` finds them, and the panel shows them after a restore, reset, discard or import. A popup stays away while its coupon cannot be used and when its countdown is over. Visitors never get the names of sections and popups.
- Schedules are up to a minute late, plus the cache of the storefront. Publishing clears the caches of the API.
- `popup_stats` counts one address at most 30 times an hour per popup and event.

```bash
DB_NAME=gimtstore_test_design php tests/run.php design_     # document, admin and store; the last one also compiles the answers against design.ts
```

## Appearance: switches, scripts and the look of the panel

```php
Features::on('returns');                               // for visitors: its own switch and everything it needs
Features::need('returns');  Features::orEmpty('faq');  // middleware: refuses (404 for reading, 403 for actions) or answers an empty list; need() takes a text of its own as well
Features::blockedBy('registration');                   // "Customer sign-in": a switch it needs is off; null = none
Features::atStake('shop_open');                        // "12 open orders", or null
CustomScripts::active();                               // what the storefront may run, from the cache
AdminLook::saved();  AdminLook::standard();  AdminLook::check($input);
Color::contrast('#6d28d9', '#ffffff');                 // WCAG 2
```

- **`config/features.php` is the only list of switches.** A new one gets a label, an icon and the sentence `when_off`, and then has to have an effect everywhere: `need()` or `orEmpty()` on its routes, its address in `paths` (the storefront answers 404 there, menus and links leave it out), and the sitemap, structured data and mails (`Canvas::link()` leaves out links to pages that are off, the coupon block goes with the coupons, and `Design::warnings()` tells the editor). `requires` switches it off together with another one, without touching its own value. `managed` names the setting that decides instead, so that there is one truth (cash on delivery, online payment, WhatsApp updates).
- No row in `feature_switches` means on. Switches act at once: `Features::flush()` and `ContentChange::published()` run after the commit. Every save is one entry of `feature_changes`, which can be undone as long as nobody has changed the same switches since; an undo that switches off something critical has to be confirmed as well. A ready-made set leaves alone what only a Super Admin may switch: it never opens or closes the shop or its sign-in.
- What was promised stays: orders that exist can still be paid (unless online payment itself is off), returned and read, bought e-books stay in the library, quotes can be accepted and newsletters left, whatever is off.
- **Closed shop** (`shop_open` off): reading goes on, because staff looks at the shop, and actions of visitors answer 503 `maintenance`. Browsers send the cookie of the panel only to `/admin`, so staff who try things are known by the pass in the cookie `gimt_look` (`ShopPass`), which “Look at the shop” sets. The storefront shows the notice instead of the pages. Customers cannot sign in meanwhile, staff with the pass can. Webhooks and the panel are never closed. `GET /admin/me` has `shop_closed`, so every page of the panel can say so without another request.
- **Customer sign-in** (`sign_in` off): nobody signs in to the shop or opens an account (`registration` requires it). It ends no session: `POST /admin/security/emergency/sign-out` does. A forgotten password can still be replaced, and the panel is not affected.
- **Custom scripts** are for Super Admins only (`ScriptController::guard()`). `CustomScripts::NEVER_ON` is fixed in the code and is added to `hide_on` of every script that leaves the server. Hosts are matched against a strict pattern, so they can stand in the content security policy as they are. Versions stay after a script was deleted.
- **Look of the panel**: `config/admin_look.php` describes and presets it; the newest row of `admin_looks` counts, and going back adds a row. Its standard is the same as `frontend/src/lib/admin/look/standard.json`, which a test compares. Words on the menu that nobody could read are corrected. Personal choices are in `admin_look_choices`.

```bash
DB_NAME=gimtstore_test_appearance php tests/run.php features_      # also appearance_ (scripts, look, contract) and design_looks
```

## Admin operations

`routes/admin-ops.php`; code in `Gimt\Admin\{Orders,Customers,Offers,Bulk,Reports,Payments,Shipping,Cms,Seo,Settings,Staff,Marketing,Reviews}`. POST that creates answers 201 with the record, DELETE answers `{ok:true}`. All lists take `q`, `page` and `per_page` and have `PageMeta`.

| List | `sort` (first is the default) | More filters |
|---|---|---|
| `/orders` | newest, oldest, amount_desc, amount_asc | status (also `to_pack`: placed, processing), payment_status, payment_method, from, to. `status_counts` ignores `status` only |
| `/customers` | newest, name, orders, spent, last_order | status, from, to |
| `/reviews` | newest, highest, lowest | status, rating |
| `/coupons` · `/deals` | newest, code, most_used · current | |
| `/bulk-quotes` · `/payments` · `/refunds` · `/payouts` | newest | status, kind · status, gateway · status, mode · vendor_id |
| `/cms/posts` · `/cms/faqs` | newest, updated, title · order | status, topic · topic |
| `/seo/redirects` · `/staff` · `/audit` | newest, hits, path · name, newest · newest | role, status · module, action, entity, entity_id, user, from, to |
| `/seo/rankings` · `/seo/indexing/pages` · `/seo/backlinks` | position, change, clicks, impressions, phrase, newest · checked, crawled, path, state · newest, lost, website, page, checked | see API.md |
| `/expenses` | newest | category, from, to |

- **Orders** move one step at a time (`next_statuses`). `/bulk-status` skips what cannot move and says why. Marking a shipment delivered also moves its order, through "out for delivery" if needed. Marking it `returned` cancels an unpaid cash order (final: use `failed` while the courier still tries); a paid order goes back to `packed`, from where staff ship it again or cancel it, which returns the stock. Cancelling never refunds by itself: `refundable_amount` shows what is still owed.
- **Reports** use `Sales::COUNTED` and the placed date, like the dashboard. A refund reduces goods, GST and delivery in proportion, and it counts in the period of the order: `refunded_later` is the part paid after the period, by which figures filed earlier have changed. `by_day`, `by_payment` and `by_state` each add up to `net_sales`; `by_category` and `by_product` are goods only and equal taxable value plus GST in the tax report; `net_sales_ex_tax + shipping_income + GST = net_sales`. `Ledger` settles the rounding, so this holds to the paisa.
- **CSV**: `&format=csv`. For sales the default is one line per order; `&section=by_day|by_category|by_product|by_payment|by_state` gives a table (all products, the JSON has the best 100 of `product_count`).
- **Accounting** uses the `cost_price` stored on the order line. Lines without one count in `units_without_cost` and are missing from the cost, so profit is too high while that number is not 0. `purchases_total` is information only, not a cost.
- **Search report**: `search_queries` keeps one lifetime counter per term, so the period selects terms last searched in it, not searches made in it.
- **Deals** of one product may not overlap and only one deal of the day runs at a time; switched-off deals do not count. A bare end date means the end of that day (coupons too).
- **CMS**: `body` and FAQ `answer` are sanitised HTML, so the storefront renders them as HTML. Pages linked by the store (`Sitemap::PAGE_PATHS`) keep their slug and cannot be deleted. Moving a published article adds a redirect.
- **SEO**: a redirect may not point to another redirect or start where one ends. POST `/seo/indexnow` answers `{queued}`, or 409 while IndexNow is off (no key, or a local address).
- **Settings**: an unknown key is a 422, so a secret can never be saved here. `online_payment_enabled`, `payment_simulator` and `integrations` may be sent back but are ignored. `/search-reindex` answers `{documents,message}`, `/test-email {email}` answers `{message}`.
- **Staff** get a link to choose a password, valid for 3 days. Nobody can demote or block themselves, one super admin always remains, blocking ends all sessions. A new e-mail address ends the sessions and links of the old one; somebody who never logged in gets a new invitation there, others keep their password.

```bash
for t in access content contract offers orders reports staff; do DB_NAME=gimtstore_test_admops php tests/run.php tests/admin_ops_${t}_test.php; done
```

`admin_ops_contract_test.php` compiles the answers against `admin.ts` with tsc; `admin_ops_access_test.php` calls every route as a guest, a customer and each role.

## Security Center

`Gimt\Security`, `Gimt\Admin\Security`, `routes/security-center.php`, tables in `database/modules/security.sql`. Everything asks `Security::ready()` first (cached): without the tables the shop works as it did before them.

- **Shared parts** (`Security`): `confirm($request)` checks the own password of whoever is signed in (field `password`), `lock($work)` keeps two processes from doing the same work, `options($name, $defaults)` and `saveOptions()` keep settings of the module in rows `security_…` of `settings`, which a restore leaves alone.
- **Incidents**: `Incidents::report($kind, $topic, $severity, $title, $text)` never throws. An open one of the same kind and topic is counted up. Inside a transaction it waits for the end (`Db::whenOver`), so it also stays when the request fails. `Incidents::settle($kind, $topic, $note)` closes it when the cause is gone. `Alerts` rings the bell of the Super Admins and sends mail, at most once an hour per incident and about ten an hour in all.
- **Old and new values** in the audit log come by themselves. While staff change something, `Db` tells `Audit` about each `insert()`, `update()` and `delete()` of one row before it happens, and `Audit::log()` compares the row of its entity (`Audit::TABLES`) with what it was. So a new entity needs one line there, and `log()` has to come after the change. Rows changed with other SQL, and settings, are handed over with `Audit::note()` or `Audit::compare()`. Fields with secret-looking names only say "changed".
- **Seal** (`AuditSeal`): `cron` gives every entry an HMAC over itself and the seal before it, ten minutes after it was written and beside the requests, so writing stays fast. `storage/audit-end-….json` remembers the end of the chain, or entries cut off at the end would leave no gap. An entry with a date in the future is sealed like any other. The daily check reads the whole chain; the page of the audit log reads only the newest entries again.
- **Checks** (`Checks`): once a day by `cron`, or by the button. A new one is a line in `ALL` and a method that returns state and text; the text also says what it cannot see. Some become incidents when they fail. `CodeBaseline` compares the server code with the state that somebody accepted, signed with `APP_KEY`. When `cron` last ran is the time of `storage/cache/cron-….lock`.
- **Backups** (`Backups`, `BackupFile`): all tables as they were at one moment, written by PHP in portions, compressed, and encrypted in pieces of 1 MB (AES-256-GCM, a key of its own for each file made from `APP_KEY`). Each one is read back completely before it counts. Pictures, e-books and `.env` are not in them.
- **Restore** (`Restore`): one transaction on a connection of its own, so everything or nothing changes, and until its end the shop still has its data. This is why it does not load into other tables and rename them: foreign keys keep their names, and no second copy of the shop needs room. The file has to be the one that was written for this entry (`sha256` in `backups`). It closes the shop, empties the tables, which also locks them, makes a backup of the state before, loads, and mends references. **Not set back**: staff accounts with their passwords, roles and second step, address rules, audit log, incidents, sent messages, `security_…` settings, and counters of numbers. On a new server, where the backup is unknown, staff, roles, audit log, incidents and messages come from the file; address rules and `security_…` settings do not, or they could shut the owner out. A new table that must stay as it is belongs into `Restore::OWN` or `KEPT`, one with one-time keys into `EMPTIED`. The tables must be exactly those of the backup, or it is refused.
- **Roles** (`Permissions`): `config/permissions.php` holds the original rights, `staff_roles` what was changed and the roles made in this shop. Ask `Permissions::roles()` for all of them, and `Permissions::covers($role, $other)` before somebody hands out a role: nobody gives more than they have, or takes a right from a role that they do not have themself.
- **Virus scanner** (`VirusScan`): with `CLAMAV` set, `Uploads::checked()` sends every file to ClamAV and refuses it while the scanner does not answer.

Tests: `security_*_test.php`. The backup test fills the demo shop, compares every table before and after, and takes about two minutes.

### Signing in to the panel

`Gimt\Security` protects the panel, `Gimt\Admin\Security` shows it (`routes/security.php`). The contract is `types/security.ts`, the tables are `database/modules/security.sql`. **Until `migrate` has made all of them (`Security::ready()`), the panel works with the protection it had before**: password, 8 tries in 15 minutes for an account and address, sessions of 12 hours. Put `Security::ready()` around everything that touches these tables, or `Security::need(...)` on the route.

- **The way in** (`SignIn`): password, then a code when the account has an authenticator app or the policy sends codes by e-mail. Between the two there is a ticket and no session: 10 minutes, 5 wrong codes, one browser. A session starts in one transaction that reads the password hash again, so a password changed at this moment wins. `Auth::login` refuses the scope `ADMIN` once the tables are there, because it would skip the second step.
- **E-mail OTP** (`SignIn::otp`, policy `otp_login`): a code by e-mail in place of the password. It needs a mail server and is off while `email_codes` is on, or one mailbox would be both steps. The ticket has the stage `otp`, in which only the mailed code counts; when the account has an authenticator app, the right code turns it into `otp_app` and the app is asked for. An address without a staff account gets the same answers and only no e-mail; the e-mail leaves after the answer (`Later::add()`), so neither its time nor a failure tells anything. 10 wrong codes a day for one account from networks the person never used, 20 e-mails an hour.
- **Codes** (`Totp`, `TwoFactor`): RFC 6238, one step of tolerance, the step of the last code is kept, so no code works twice. The secret is encrypted with `APP_KEY` and tied to the account; of recovery codes only signatures are kept. After a change of `APP_KEY` the codes of all apps are wrong: `security:reset-two-factor`. Codes by e-mail leave at once and never through `email_outbox`, where staff could read them. Without a mail server this switch does nothing, or nobody could sign in.
- **Locks** (`Attempt`, `Locks`): every try is counted before the password is looked at. After `attempts` wrong passwords or codes the account is closed **for the network they came from**, never for the person elsewhere. 50 for one account within an hour are the incident `guessing` and a pause of 5 minutes, which does not count for networks and browsers this person has used. Addresses without an account behave the same, in the shop too, where the same password can be tried. A new password lifts every lock. **Not** the limit of 20 wrong codes within an hour: whoever knows the password can change it in the shop, where no second step is asked, and would get new tries each time. Known networks have a count of their own, so strangers use up only theirs.
- **Sessions** (`StaffSessions`): `last_seen_at` is written at most every 15 seconds and counts against `idle_minutes`. Requests with `X-GIMT-Quiet: 1` do not renew. `Auth::admin()` has `security` (`OwnSecurity`); while its `must` is set, `requireAdmin` answers 403 `setup_required` outside of the profile.
- **Passwords of staff** (`StaffPasswords`): `Auth::setPassword` checks length and history for everybody with a role, also for links in e-mails, the account page of the shop and the console. Customers keep their rule.
- **Addresses** (`AddressRules`): middleware of the whole API. A blocked address reaches no `/admin` address and can only read the shop. Webhooks always pass. An allow rule wins over a block rule; "allowed only" is about the panel. The rules come from `FileCache` (one minute). Every change is refused that would shut out the person who makes it, also at the later moment when a rule ends. 20 failed sign-ins in an hour block an address for an hour (IPv6: its /64), for the panel only, because many customers can share an address of a mobile network, and never one from which staff signed in within 60 days, or that belongs to the server: these are only reported.
- **Lockdown**: ends all sessions but those of Super Admins, and every session is checked again.
- **Sign everybody out** (`EmergencyController::signOut`, Super Admins with their password): all sessions of the shop, or all of the team but the own one, with the tickets between password and code. Trusted computers stay, they only skip the second step. For the team it is also the incident `sign_out`.
- **Rights**: `StaffAccount::manageable()` gives the row of a colleague only to somebody who has all rights of that colleague. Use it for everything that changes somebody else's account.
- The rules are options of the module (`Policy`, `Security::options`), not part of `Settings`: neither `/site` nor `/admin/settings` shows them.

```bash
DB_NAME=gimtstore_test_signin php tests/run.php security_sign_in
```

## Commerce services

`routes/commerce.php`; code in `Gimt\Store\{Cart,Checkout,Orders,Payments,Shipping,Account,Library,Wishlist}`. Amounts between services are integer **paise**. Failures are `ApiException`s that can be shown as they are.

```php
// Gimt\Store\Checkout\OrderService
OrderService::detail(int $orderId): array;                      // OrderDetail
OrderService::invoice(int $orderId): array;                     // InvoiceData; not_found before there is an invoice number
OrderService::nextStatuses(array $orderRow): array;             // may include 'cancelled'
OrderService::transition(int $orderId, string $to, ?string $message, ?int $userId, bool $notify = true): void;
OrderService::ship(int $orderId, array $shipment, ?int $userId): void;    // courier, tracking_number, tracking_url?, eta?; only from "packed"
OrderService::cancel(int $orderId, string $reason, ?int $userId, bool $byAdmin = false): void;
OrderService::markPaid(int $orderId, int $paymentId, array $gatewayData): bool;   // amount (paise), currency, payment_id?, method?, raw?
OrderService::expireUnpaid(): int;                              // cron; also asks again about payments of closed orders
OrderService::lock(int $orderId): array;                        // the row, FOR UPDATE
OrderService::event(int $orderId, string $status, ?string $message, ?int $userId = null, bool $public = true): void;

// Gimt\Store\Payments\PaymentService
PaymentService::start(int $orderId): array;                     // PaymentStart; reuses a session that still works
PaymentService::syncOrder(int $orderId): string;                // asks Cashfree; returns orders.payment_status
PaymentService::syncPayment(int $paymentId): string;            // the same for one payment and its pending refunds; returns payments.status
PaymentService::refund(int $orderId, int $amountPaise, string $reason, string $mode, ?int $userId, ?int $returnId = null): int;   // 'gateway' | 'manual'; refund id
PaymentService::refundable(int $orderId): int;                  // paid minus finished and running refunds

// Gimt\Store\Orders\ReturnService
ReturnService::update(int $returnId, string $status, ?string $note, bool $restock, ?int $userId): void;
ReturnService::refund(int $returnId, int $orderId, int $amountPaise, string $reason, string $mode, ?int $userId): void;   // once; the return is "refunded" when the money has gone back
ReturnService::refundValue(string|float $lineTotal, int $lineQty, int $qty): int;
```

**Rules worth knowing**

- `OrderRules` holds the pure arithmetic and `Quote::build()` applies it. Cart, quote and placement share both, so they cannot disagree.
- **Locks** are always taken in this order: order, payment, cart, products, coupon, counters. Keep to it when you add a flow. Gateway calls happen outside transactions.
- An order moves one step at a time. "processing" gives a COD order its invoice number; "delivered" marks COD as paid. "returned" set by hand does not touch the stock.
- An **unpaid online order holds its coupon** until it is paid, cancelled or expired. Cancelling gives stock, coupon use and `sold_count` back once, and closes access to e-books.
- A customer can have three unpaid online orders at most, because each one reserves stock.
- The **cart keeps its products until an online order is paid**, so a customer can meet the same goods twice. `CartService::lines()` names the unpaid order (`unpaid_order`), says when that order is the reason for the missing stock (`is_held`), and "Order again" on an order that was never paid only tops the cart up.
- The site setting `gst_registered` is true when a seller GSTIN is stored. Without one the store does not show GST and offers no GST invoice, and the invoice is a bill of supply. The tax columns of an order are filled in either way.
- **Nothing refunds by itself.** Cancelling a paid order, a payment that arrives when the stock is gone and a second payment for one order each add a `refund_due` event and an admin notification. A late payment for an *expired* order takes the stock again when it can; one the customer cancelled stays cancelled.
- Refund `gateway` may stay `pending` (Cashfree is slow, or did not answer): the webhook or `syncPayment()` settles it, resending under the same reference if Cashfree never got it. `refunded_total` and `payment_status` count finished refunds only, and only what reduces the sale: money returned from a double payment is in `refunds`, not in `refunded_total`. A full refund ends access to e-books. One made in the Cashfree dashboard is recorded when its webhook arrives, with a notice for staff.
- **Accounts**: `payments.account` (`production:<App ID>`) is the Cashfree account a payment was opened with. Status, refunds and webhook signatures always use the keys of that account, so changing the keys or the mode does not disturb what is under way. Always pass it on: `PaymentService::gateway($payment['account'])`.
- **No final answer**: closing an unpaid order sets `payments.ask_at`. `orders:expire` asks about these payments again until Cashfree says paid or closed; after three days staff get a notice.
- **Test mode**: an order paid in the sandbox has `is_test = 1` and the invoice number `TEST-<order>`. `Sales::COUNTED` leaves it out, so it is in no report.
- **Returns**: requested → approved → received → refunded, or rejected before "received". `$restock` counts at "received". "refunded" needs refund money that no earlier return accounts for: either the full value, refunded at any time, or a smaller refund made since the request (the returns policy allows deducting the cost of sending it back). A refund that is still pending does not count: `refunds.return_id` completes the return when it goes through. When every unit is back, the order becomes "returned".
- A total of ₹0 (100% coupon) is confirmed at once without a payment row; `payment` is then `null`.
- COD limits are compared with the total before the COD fee, both limits included. GST is worked out on product lines, not on delivery or COD fees. Without a delivery address (e-books only) the invoice is intra-state.
- `payment_error` from `POST /checkout` carries `error.order_number`: the order exists. Sending the same `idempotency_key` again continues with it.
- **Webhook**: refused with 401 when the signature is wrong or older than 24 hours (Cashfree repeats deliveries for hours; replays meet the dedupe table). The gateway is always asked first. Only when it cannot be reached does the signed text count, with amount, currency and order checked. 503 asks for another delivery.
- **Digital products**: `Gimt\Store\Library\PaidFiles` knows which files a product or set gives its buyer. `PaidFiles::READY` keeps products without files out of the cart, `PaidFiles::limit()` multiplies the setting `max_downloads` by the number of files. `digital_entitlements.max_downloads` keeps the total granted at purchase; files added later raise the limit, removed files do not lower it.
- **Downloads**: the first request uses the link up and counts once. For an hour after that, requests with a `Range` header for the same link and customer continue it without counting (PDF readers, download managers, resume). `HEAD` never counts.
- `GET /account/orders?status=` takes one status or several, comma-separated.

Tests swap the gateway with `PaymentService::useGateway($fake)`; `new CashfreeGateway($host)` talks to another address.

```bash
for t in totals checkout payments accounts access concurrency cashfree contract; do DB_NAME=gimtstore_test_commerce php tests/run.php tests/commerce_${t}_test.php; done
```

## Integrations

Keys of outside services live encrypted in the table `integrations` (`Core\Crypto`, bound to the name of the service). Read them only through `Support\Integrations`:

```php
Integrations::mailer();                  // ['driver' => log|mail|smtp, host, port, encryption, user, pass, from, from_name, reply_to]
Integrations::cashfree();                // app_id, secret_key, mode, methods, is_active …
Integrations::cashfreeKeys($payment['account']);  // the keys an earlier payment was made with; null = not stored any more
Integrations::snapkio();                 // api_key, webhook_secret, phone_number_id, staff_phones
Integrations::get('google');             // another module: raw config + decrypted secrets
Integrations::save($name, $config, $secrets, $isActive);  // an empty secret keeps the stored one
Integrations::describe($name, ['secret_key'], SuperAdmin::is($request));  // the only form that may leave the server
```

- A switched-on entry of the panel wins over `backend/.env`; without one `.env` applies. A changed `APP_KEY` makes stored keys unreadable: the service counts as not connected and must be entered again. Without any `APP_KEY` saving a key answers 409 and says what to do.
- Saving another Cashfree account keeps the keys of the one before, encrypted in the same entry, for its payments and refunds. A new secret of the same account replaces the old one. "Remove" deletes them all.
- Writing and checking keys: `SuperAdmin::required($request)` in the controller, besides the permission of the route.
- `Hooks::fire()` runs listeners after the commit and never breaks the shop. The events and their arguments are listed in `src/Support/Hooks.php`; modules register in their routes file, which console commands load too.
- **WhatsApp**: `WhatsApp::event($event, $context)` queues the message of a rule, `WhatsApp::sendTemplate($phone, $template, $language, $body, ['user_id' => …])` a free one with marketing consent (null = refused, logged with the reason). `whatsapp:send` (every minute from `cron`) sends the queue: waiting and account trouble cost no attempt, server errors are tried again with growing pauses, a refusal is final until staff retry. Consent is asked again right before sending.
- **Consent**: `WhatsAppConsent::refusal()` is the one place that decides. Order updates need the yes given for that order, reminders the marketing consent of the account and go to the number of the account only. A no in the profile covers all orders, old ones too, and the opt-out list beats both.
- Tests talk to stub servers: `integrations_smtp_stub.php`, `integrations_snapkio_stub.php`, `commerce_cashfree_stub.php`. `SNAPKIO_API` and `CASHFREE_API` point the shop to another address.

```bash
DB_NAME=gimtstore_test_integrations php tests/run.php integrations
```

### Shipping partners

`Gimt\Courier`, `routes/couriers.php`, tables `courier_bookings` and `courier_events`, keys as `shiprocket`, `shipway` and `shadowfax` in `Integrations`. A booking costs money and brings somebody to the door, so the rules are strict.

| Class | Does |
|---|---|
| `Partner` | the interface; one adapter per company in `Courier\Partners`. An adapter only talks to its company and hands what it learns to `$save` at once |
| `Partners` | names, keys, what is still missing. `Partners::get($name)` also works for a partner that is switched off: its parcels are followed to the end. Tests put a stand-in there with `Partners::use()` |
| `OrderParcel` | may this order be sent, what is inside, what does the courier collect |
| `Bookings` | books, finds out what became of a booking, cancels, orders the pickup |
| `Following` | asks where the parcels are and moves shipment and order with them |
| `Rates`, `Labels`, `BookingRows` | prices for 15 minutes · PDF files in `storage/labels` · answers for the panel |

- **Never twice.** An order has one open booking at most: `open_order_id` is unique, and the order row is locked. The row is written before the partner is asked. Without a clear answer the booking is `unclear` and nothing is sent again: `recover()` asks after 1, 5, 15 and 60 minutes, then every 6 hours. A process that dies in the middle leaves `booking`, which counts as `unclear` after 3 minutes. `Security::lock()` keeps two processes away from one parcel. After a day without an answer staff may close the booking; it then says what to look for at the partner. A cancellation that the partner never confirms can be closed once the shop has stopped asking, after 60 days.
- **Nothing from the browser counts**: courier name, price, cash amount and goods come from the server. Not booked are sample orders, orders paid with test money (except in the test mode of Shadowfax), goods for ₹50,000 or more (e-way bill), and orders that are not `processing` or `packed`. A booking moves the order to `packed`, so that the customer can no longer cancel. A booking in test mode never moves a real order.
- **Following**: `track()` for up to 50 parcels at once. `Store\Orders\Shipments` holds the rules for order and shipment, the same ones as for staff. The first news that the courier has the parcel (or the booking itself, setting `parcel.ship_when`) calls `OrderService::ship()`, which tells the customer. `coming_back` moves neither stock nor money; only `returned` does. After a final state nothing changes by itself. An order that staff have moved by hand stays where it is, only the booking changes.
- **A cancelled order** cancels its parcel after the answer (`Hooks` `order.status`). If that fails, staff get "Do not hand over the parcel of …" and the shop tries again after each question to the partner. If the parcel was `unclear`, it is cancelled as soon as it is found.
- **Webhooks** are not signed, so they change nothing: they make the parcel due and the shop asks the partner, at most every 20 seconds. Everything works without them. The addresses are called `parcel-1` to `parcel-3` because Shiprocket refuses its own name in an address.
- Tests: `courier_core_test.php`, `courier_following_test.php` and `courier_contract_test.php` with the stand-in of `courier_fixtures.php`; `courier_<partner>_test.php` with a stub server; `courier_flow_test.php` follows parcels from the button to their end through all three adapters and their stubs. `SHIPROCKET_API`, `SHIPWAY_API` and `SHADOWFAX_API` point the shop to another address.

### Visitor statistics

`Gimt\Analytics` counts (`Collector`), `Gimt\Analytics\Report` adds up, `Gimt\Admin\Analytics` answers the panel. The contract with all its rules is `types/analytics.ts`, the tables are `database/modules/analytics.sql`. Until `migrate` has made them, `POST /visits` does nothing and the panel gets 409 with that reason (`Setup`).

- **Nothing about a person is stored**: no cookie, no internet address, no user agent, no customer. The address serves for the place and for the limit (600 messages a minute and 40,000 a day for a network, stored as a hash that is thrown away with its key every day). The number of a visitor is new every day unless "Recognise returning visitors" is on and the visitor agreed.
- **Not counted**: robots, link previews, headless browsers and an empty user agent (`Agent`, lists in `config/traffic.php`), addresses in `counting.skip_addresses`, pages of the panel. The team is left out only when the shop is public (`Seo\Site::isPublic`): on this computer their visits are the only ones.
- **Messages may come twice, together or in the wrong order**: the visit is locked, the highest value of a page counts, and a goal or an order counts once (unique keys). Clicks are added up as they arrive. A visit has at most 1,000 pages.
- **Where a visit comes from** (`Arrival`, the first rule that fits): 1. mark of a paid click (`gclid`, `gbraid`, `wbraid`, `msclkid`) = advertising; 2. `utm_` words: medium decides for advertising and mail, else the source, else "other campaigns"; 3. `fbclid` alone = Facebook or Instagram; 4. the website before, by the lists in `config/traffic.php`; an unknown one is "other websites"; the shop itself and the payment page do not count; 5. the browser inside an app; 6. direct.
- **An order** counts when its number belongs to an order of the last 48 hours that is a sale (`Sales::COUNTED`); the amount comes from the database.
- **A bounce** opened one page and reached no goal. Looking at a product (`view_item`) is no goal in this sense, because the page does that by itself.
- **Places**: the time zone gives the country. With a file in the MMDB format (`Mmdb` reads it, `LocationFile` keeps it in `storage/location`) the address gives state and city, too. The free file "DB-IP City Lite" may be used when "IP Geolocation by DB-IP" with a link is shown: `credit` in the answers. `LOCATION_URL` changes where the server gets it.
- **Reports**: `Traffic` is the one place that adds up visits; `Dimension` knows what they can be divided by, `Filter` which are chosen. Every split has distinct visitors, so visitors of its rows do not add up to the total. A page, a kind of page and a product count the visits that saw them, and only their own views and seconds. A period that ends today is compared with the period before until the same time of day. Reports of more than 31 days or 10,000 visits are kept for five minutes ("visits:" in `FileCache`). A split has at most 20,000 rows, the largest, so that made-up addresses cannot stop the reports. The speed of more than 50,000 visits is that of every second, third … of them.
- **Old visits** (`Archive`): `cleanup` writes the totals of days older than `keep_months` to `visit_days` and deletes their visits in portions, at most 20 seconds a day; the rest waits and is not counted any more. Such days have totals, but no sources, pages or filters (`details_since`). When some of the period before are such days, only the totals without a filter are compared (`Traffic::$hasVisitsBefore`).
- **Speed**: with 60,000 visits in a year, 30 days take one to two seconds and a whole year up to ten on a busy computer; the primary keys keep visits of a day and pages of a visit together, so look at `EXPLAIN` before changing them.

```bash
DB_NAME=gimtstore_test_visits php tests/run.php analytics_numbers          # every split against a second way of counting
DB_NAME=gimtstore_test_visits php tests/analytics_sample.php 6000 90 1     # visits, days, seed: fills a test database for pictures
```

### Microsoft Clarity

`Gimt\Clarity` fetches, `Gimt\Admin\Clarity` shows. Clarity gives out only its last three days and answers ten requests a day, so the shop keeps its own history for 400 days (`database/modules/clarity.sql`). What is known about the interface, and what is not, is in [INTEGRATIONS.md](INTEGRATIONS.md).

- **A day** is a UTC day: 05:30 to 05:30 in India. Clarity counts back from the request, so `Schedule` lets `cron` ask between 05:35 and 09:30 only; later, the numbers would belong to two days. One night needs seven requests (total, device, page, source, country, browser, system), eight when Clarity knows the countries by their second name.
- **After days without a request** one period of two or three days is stored (`clarity_periods.days`), because Clarity sends one number for all of them. The report shows a gap in the days and the sum as a block. Days further back are lost. A period counts only when it lies completely inside the range asked for.
- **Failures**: what was fetched stays, the rest is tried again after 30 minutes, then 60, 120, while the window is open and requests are left. A refused token rests until the next night or until a new one is saved; staff get a notice.
- **Requests** are counted in `clarity_calls` before they are sent, failed ones and tests included; the key (day, number) makes an eleventh impossible.
- **Reading** (`Answer`): names are compared by their letters only, numbers may be text, a missing metric is null and never 0. Pages become paths of this shop, other hosts are dropped.
- **Adding up** (`Numbers`): counts are added, averages and shares weighted by sessions. Visitors are never added up: Clarity does not say who came back. Whether times are sums or averages is found out from the stored numbers, until then they are null.
- `tests/seo_sample.php` fills a test database with search words, pages in the index, links and site checks for the SEO pages.
- `tests/clarity_sample.php` fills a test database with 60 invented days for pictures and interface tests. With `CLARITY_API=http://127.0.0.1:<port>` the panel also looks connected.

```bash
DB_NAME=gimtstore_test_clarity php tests/run.php clarity
```

### SEO

The tables are at the end of `database/modules/seo.sql`. Until `migrate` has made them, the new pages answer 409 and say so; everything else goes on (`Seo\Tables`).

- **Periodic work** (`Jobs`, `Job`, table `seo_jobs`): six tasks in short steps that take turns, each claimed so that two runs never do it twice. A refusal of Google or Bing pauses its task for 30 minutes (too many requests) or an hour, with the reason for staff; another error is logged and stops only its own task.
- **Rankings** (`Rankings`): up to 200 words, twice a day, 90 days back for a new word. Search Console gives averages of real searches, not one fixed place. Places are averages of seven finished days, weighted by impressions; days that Google may still change are stored but not counted. A word nobody saw is "not found", never 0. Choosing another website in Search Console starts all numbers again.
- **Indexing** (`Indexing`): asks Google about each page of the sitemap, new and changed pages first, then the longest unasked; 200 a day unless changed, at most 1,500, plus 400 single checks. `States` turns the answer into one state with its meaning and what to do.
- **Links on other websites** (`Backlinks`): from files of Google or any tool, from Bing, from visitors (at most 50 new ones a day, because anybody can invent a visit) and by hand. `Checker` opens five pages a minute, one website at most once a minute, respects robots.txt and looks again after about 14 days. A link that was there counts as lost only when the page says so, not when the website does not answer.
- **Opening foreign addresses**: only through `Backlinks\Web`. It refuses everything but http and https on ports 80 and 443, names with any address that is not public, numbers instead of names, and sign-ins. It connects to the address it has checked, checks every redirect again (at most three), reads at most 2 MB and 10 seconds, and sends no cookies. `tests/seo_web_test.php` covers this: run it after every change there.
- **Measurements of visitors** (`FieldData`, `Google\ChromeReport`): once a day, for the shop and one page of each kind. An empty answer means too few visitors.
- **Marks of the overview** (`Overview\Scores`), 0 to 100, null without data. *Technology*: the site check without the problems of texts. *Content*: half those problems, half the share of complete products. *Speed*: the last tests on a phone, not older than 60 days. *Visibility*: half the share of indexed pages, half the visibility of the followed words. *All*: the average of the marks that exist.
- `Overview\Tasks` makes the list of what to do next, only from stored data.
- Tests talk to stub servers on 127.0.0.1 (`seo_google_stub.php`, `seo_bing_stub.php`, `seo_web_stub.php`, `seo_site_stub.php`). `GOOGLE_API` and `BING_API` point the shop to another address.

```bash
DB_NAME=gimtstore_test_seo php tests/run.php seo_backlinks
```
