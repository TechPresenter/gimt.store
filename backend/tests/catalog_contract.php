<?php
declare(strict_types=1);

/**
 * php tests/catalog_contract.php [http://127.0.0.1:8102]
 *
 * Proves that the public catalogue and content endpoints match frontend/src/types/{api,design}.ts: every response is written
 * as a typed constant and compiled with tsc, which reports missing, extra and wrongly typed fields. Sends GETs only; its searches appear in search_queries.
 */
$base = rtrim($argv[1] ?? 'http://127.0.0.1:8102', '/') . '/api/v1';
$frontend = dirname(__DIR__, 2) . '/frontend';

$fetch = static function (string $path) use ($base): array {
    $started = microtime(true);
    $body = file_get_contents($base . $path, false, stream_context_create(['http' => ['ignore_errors' => true]]));
    $json = json_decode((string) $body, true);
    printf("%4d ms  %s %s\n", (microtime(true) - $started) * 1000, isset($json['data']) ? 'ok ' : 'BAD', urldecode($path));
    return ['raw' => $body, 'data' => $json['data'] ?? exit("Unexpected answer: $body\n")];
};

$code = "import type * as T from '" . strtr($frontend, '\\', '/') . "/src/types/api';\nimport type * as D from '" . strtr($frontend, '\\', '/') . "/src/types/design';\n";
$check = static function (string $path, string $type, string $meta = 'Record<string, never>') use ($fetch, &$code): array {
    static $n = 0;
    $n++;
    $answer = $fetch($path);
    $code .= "// $path\nexport const r$n: { data: $type; meta: $meta } = {$answer['raw']};\n";
    return $answer['data'];
};

$check('/home', 'D.HomeData');
$slugs = [];
foreach (['sort=popular&per_page=4', 'type=digital&per_page=3', 'is_combo=1&per_page=3', 'q=class%2012%20physics', 'q=indain%20politty', 'q=%E0%A4%B9%E0%A4%BF%E0%A4%82%E0%A4%A6%E0%A5%80',
    'category=books-textbooks&exam=upsc,ssc&min_price=100&max_price=900&sort=price_asc', 'collection=under-199', 'collection=best-sellers&page=2'] as $query) {
    array_push($slugs, ...array_slice(array_column($check("/products?$query", 'T.ProductCard[]', 'T.ProductListMeta'), 'slug'), 0, 3));
}
foreach (array_slice(array_unique($slugs), 0, 12) as $slug) {
    $check("/products/$slug", 'T.ProductDetail');
}
foreach (array_slice(array_unique($slugs), 0, 3) as $slug) {
    $check("/products/$slug/related", 'T.ProductCard[]');
    $check("/products/$slug/bought-together", 'T.ProductCard[]');
    $check("/products/$slug/reviews", 'T.Review[]', 'T.ReviewListMeta');
}
$check('/products/by-ids?ids=3,1,2', 'T.ProductCard[]');
$check('/search/suggest?q=pol', 'T.SearchSuggest');
$check('/search/suggest', 'T.SearchSuggest');
$terms = $check('/terms', 'T.Term[]');
$check("/terms/{$terms[0]['type']}/{$terms[0]['slug']}", 'T.TermDetail');
$check('/brands/' . $check('/brands', 'T.Brand[]', 'T.PageMeta')[0]['slug'], 'T.Brand');
$check('/authors/' . $check('/authors', 'T.Author[]', 'T.PageMeta')[0]['slug'], 'T.Author');
$check('/collections/' . $check('/collections', 'T.Collection[]')[0]['slug'], 'T.Collection');
$check('/offers', '{ coupons: T.PublicCoupon[]; deals: T.Deal[]; deal_of_day: T.Deal | null } & D.DesignDoc[\'offers\']');
$check('/pages/about', 'T.ContentPage');
$check('/blog/' . $check('/blog', 'T.BlogPostCard[]', 'T.PageMeta')[0]['slug'], 'T.BlogPost');
$check('/faqs', 'T.FaqGroup[]');
$check('/seo/sitemap', "Record<'static' | 'products' | 'categories' | 'terms' | 'brands' | 'authors' | 'collections' | 'posts' | 'pages', { path: string; updated_at: string | null; image: string | null; name: string }[]>");

$file = sys_get_temp_dir() . '/gimt-contract-' . getmypid() . '.ts';
file_put_contents($file, $code);
passthru('node ' . escapeshellarg("$frontend/node_modules/typescript/bin/tsc") . ' --noEmit --strict --skipLibCheck --types "" --module esnext --moduleResolution bundler ' . escapeshellarg($file), $exit);
echo $exit === 0 ? "All responses match the types.\n" : "Mismatch, see $file\n";
if ($exit === 0) {
    unlink($file);
}
exit($exit);
