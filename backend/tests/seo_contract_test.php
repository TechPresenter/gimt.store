<?php
declare(strict_types=1);

require_once __DIR__ . '/seo_fixtures.php';

use Gimt\Core\App;
use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Seo\SeoSettings;
use Gimt\Seo\TextWidth;
use Gimt\Support\Integrations;

$admin = signIn('super_admin');

test('every answer of the SEO suite has the shape of its interface in seo.ts', static function () use ($admin): void {
    $now = date('Y-m-d H:i:s');
    $book = makeProduct(['name' => 'Contract book', 'slug' => 'contract-book', 'image' => 'products/a.webp']);
    Db::insert('product_images', ['product_id' => $book, 'path' => 'products/a.webp']);
    Db::insert('blog_posts', ['slug' => 'p', 'title' => 'A post', 'body' => '<p>Read the Contract book.</p>', 'status' => 'published', 'published_at' => date('Y-m-d H:i:s', time() - 60)]);
    Db::insert('seo_misses', ['path' => '/contract-bok', 'referrer' => 'https://example.org/']);
    Db::insert('indexnow_log', ['url' => 'https://gimt.example/x', 'status' => 'sent', 'http_code' => 200, 'sent_at' => $now]);
    $facts = ['title' => 'T', 'description' => 'D', 'canonical' => null, 'robots' => '', 'headings' => [['level' => 1, 'text' => 'H']], 'types' => ['Product'], 'findings' => [['type' => 'Product', 'level' => 'advice', 'text' => 'x']], 'og' => ['title' => 'T'], 'images' => ['count' => 1, 'without_alt' => ['/a.jpg']], 'links' => [], 'menu' => []];
    foreach ([1, 2] as $n) {
        $audit = Db::insert('seo_audits', ['max_pages' => 10, 'delay_ms' => 1, 'status' => 'finished', 'finished_at' => $now, 'score' => 90, 'started_by' => userOf($admin), 'problems' => ['title_long' => ['count' => 1, 'new' => 0, 'fixed' => 0]], 'site' => ['sitemap_ok' => true, 'sitemap_urls' => 5]]);
        $page = Db::insert('seo_audit_pages', ['audit_id' => $audit, 'path' => '/product/contract-book', 'path_hash' => sha1('/product/contract-book'), 'state' => 'done', 'status' => 200, 'indexable' => 1, 'title' => 'T', 'score' => 98, 'depth' => 2, 'words' => 10, 'answer_ms' => 10, 'bytes' => 100, 'facts' => $facts]);
        Db::insert('seo_audit_issues', ['audit_id' => $audit, 'page_id' => $page, 'code' => 'title_long', 'detail' => 'long']);
    }
    $speed = ['lab' => ['lcp' => 2100, 'cls' => 0.01], 'field' => ['lcp' => ['value' => 2000, 'rating' => 'fast']], 'field_scope' => 'site', 'advice' => [['title' => 'x', 'saving' => null]]];
    Db::insert('seo_speed_tests', ['path' => '/', 'strategy' => 'mobile', 'status' => 'done', 'score' => 80, 'metrics' => $speed, 'finished_at' => $now]);
    (new GoogleStub())->knows('search', ['first_open' => null, 'rows' => [['day' => date('Y-m-d', strtotime('-5 days')), 'query' => 'tet guide', 'page' => 'https://www.gimt.example/shop', 'clicks' => 2, 'impressions' => 90, 'position' => 8.5]]]);
    $port = startStub(static fn (int $port): array => ['-S', "127.0.0.1:$port", __DIR__ . '/seo_bing_stub.php'], ['STUB_LOG' => Config::storage('bing.log')]);
    setEnvironment(['BING_API' => "http://127.0.0.1:$port"]);
    Integrations::save('bing', ['site' => ''], ['api_key' => 'abcdef0123456789abcdef0123456789']);
    SeoSettings::save('robots', ['rules' => [['agent' => '*', 'type' => 'disallow', 'path' => '/print/']], 'blocked_bots' => ['GPTBot']]);

    $today = date('Y-m-d');
    $days = array_map(static fn (int $ago): string => date('Y-m-d', strtotime("-$ago days")), range(0, 40));
    foreach (['ncert books' => 7.4, 'upsc polity' => null] as $phrase => $place) {
        $word = Db::insert('seo_keywords', ['phrase' => $phrase, 'page' => $place === null ? null : '/shop', 'filled_until' => $today, 'created_at' => "$days[30] 10:00:00"]);
        Db::insertMany('seo_keyword_days', $place === null ? [] : array_map(static fn (string $day): array => ['keyword_id' => $word, 'day' => $day, 'clicks' => 1, 'impressions' => 9, 'position' => $place, 'page' => '/offers'], $days));
    }
    $word--;
    Db::insertMany('seo_search_days', array_map(static fn (string $day): array => ['day' => $day, 'clicks' => 3, 'impressions' => 90, 'position' => 8.2, 'is_final' => 1], $days));
    foreach ([['/', 'indexed'], ['/shop', 'other_page'], ['/blog', 'waiting']] as [$path, $state]) {
        Db::insert('seo_index_pages', ['path' => $path, 'name' => 'x', 'kind' => 'static', 'state' => $state, 'checked_at' => $state === 'waiting' ? null : $now]);
    }
    Db::insert('seo_index_days', ['day' => $today, 'pages' => 3, 'checked' => 2, 'indexed' => 1]);
    foreach ([['live', 'follow', '/gone', 404], ['lost', null, '/shop', 200]] as $i => [$state, $kind, $target, $status]) {
        Db::insert('seo_backlinks', ['url' => "https://a.example/$i", 'url_hash' => sha1("https://a.example/$i"), 'domain' => 'a.example', 'target' => $target, 'anchor' => 'Books', 'kind' => $kind, 'state' => $state, 'source' => 'google', 'target_status' => $status, 'first_seen_at' => $now, 'last_seen_at' => $now, 'lost_at' => $state === 'lost' ? $now : null]);
    }
    $field = ['from' => $days[30], 'to' => $today, 'metrics' => [['name' => 'lcp', 'p75' => 2100, 'rating' => 'good', 'good' => 80.1, 'middling' => 15, 'poor' => 4.9]]];
    Db::exec("INSERT INTO seo_field_data (path, device, numbers, history, checked_at) VALUES ('', 'phone', ?, ?, NOW()), ('/', 'phone', NULL, NULL, NOW())", [$field, [['to' => $today, 'lcp' => 2100, 'inp' => null, 'cls' => 0.1]]]);
    foreach ([1, 60] as $ago) {
        Db::insert('visit_sessions', ['token' => bin2hex(random_bytes(11)), 'visitor' => bin2hex(random_bytes(11)), 'day' => date('Y-m-d', strtotime("-$ago days")), 'started_at' => $now, 'last_at' => $now, 'channel' => 'search', 'source' => 'Google', 'device' => 'phone', 'browser' => 'Chrome', 'os' => 'Android', 'landing' => '/', 'exit_path' => '/']);
    }

    $frontend = strtr(dirname(__DIR__, 2), '\\', '/') . '/frontend';
    $code = "import type { PageMeta } from '$frontend/src/types/api';\nimport type * as S from '$frontend/src/types/seo';\n";
    $record = ['type' => 'product', 'key' => (string) $book, 'seo_title' => 'Own'];
    $structured = SeoSettings::get('structured');
    foreach ([
        ['GET', '/seo/meta?path=/product/contract-book', 'SeoMeta'], ['GET', '/seo/structured', 'SeoStructuredData'],
        ['GET', '/admin/seo/overview', 'SeoOverview'], ['GET', '/admin/seo/health', 'SeoHealth'],
        ['GET', '/admin/seo/audits', 'SeoAuditSummary[]', '{ settings: S.SeoAuditSettings }'], ['GET', "/admin/seo/audits/$audit", 'SeoAudit'],
        ['GET', "/admin/seo/audits/$audit/pages", 'SeoAuditPage[]', 'PageMeta'], ['GET', "/admin/seo/audits/$audit/pages/$page", 'SeoAuditPageDetail'], ['GET', "/admin/seo/audits/$audit/issues", 'SeoAuditIssue[]', 'PageMeta'],
        ['GET', '/admin/seo/records', 'SeoRecord[]', 'PageMeta & { store: string; counts: Partial<Record<S.SeoRecordType, number>> }'], ['PUT', '/admin/seo/record', 'SeoRecordDetail', null, $record], ['PUT', '/admin/seo/records', 'SeoRecord[]', null, ['rows' => [$record]]],
        ['GET', '/admin/seo/patterns', 'SeoPattern[]'], ['POST', '/admin/seo/patterns/preview', 'SeoPatternPreview[]', null, ['type' => 'product', 'title' => '{name}', 'description' => '{name}']],
        ['POST', '/admin/seo/overrides', 'AdminSeoOverride', null, ['path' => '/contract', 'title' => 'T']], ['GET', '/admin/seo/overrides', 'AdminSeoOverride[]', 'PageMeta'],
        ['GET', '/admin/seo/misses', 'SeoMiss[]', 'PageMeta'], ['POST', '/admin/seo/redirects', 'AdminRedirect', null, ['from_path' => '/contract-old', 'to_path' => '/contract-new']], ['GET', '/admin/seo/redirects', 'AdminRedirect[]', 'PageMeta'],
        ['GET', '/admin/seo/structured', 'SeoStructured'], ['POST', '/admin/seo/structured/preview', 'SeoStructured', null, $structured], ['GET', '/admin/seo/robots', 'SeoRobots'], ['POST', '/admin/seo/robots/test', 'SeoRobotsTest', null, ['path' => '/print/1']],
        ['GET', '/admin/seo/llms', 'SeoLlms'], ['GET', '/admin/seo/sitemap', 'SeoSitemap'],
        ['GET', '/admin/seo/links', 'SeoWeakPage[]', 'PageMeta & { checked_at: string | null; is_partial: boolean; few: number }'], ['GET', '/admin/seo/images', 'SeoImage[]', 'PageMeta & { missing: number }'],
        ['GET', '/admin/seo/google', 'SeoGoogle'], ['GET', '/admin/seo/speed', 'SeoSpeed'], ['GET', '/admin/seo/indexnow', 'SeoIndexNowEntry[]', 'PageMeta & S.SeoIndexNowMeta'],
        ['GET', '/admin/seo/rankings/overview', 'SeoRankings'], ['GET', '/admin/seo/rankings', 'SeoKeyword[]', 'PageMeta'], ['GET', "/admin/seo/rankings/$word", 'SeoKeywordDetail'], ['PATCH', "/admin/seo/rankings/$word", 'SeoKeyword', null, ['tag' => 'x']],
        ['POST', '/admin/seo/rankings', 'SeoKeywordsAdded', null, ['text' => "new word\nbad, /admin/x"]], ['POST', '/admin/seo/sync/visits', 'SeoSyncResult'],
        ['GET', '/admin/seo/indexing', 'SeoIndexing'], ['GET', '/admin/seo/indexing/pages', 'SeoIndexPage[]', 'PageMeta'], ['PUT', '/admin/seo/indexing/settings', 'SeoIndexingSettings', null, ['is_on' => true, 'per_day' => 100]],
        ['GET', '/admin/seo/backlinks/overview', 'SeoBacklinks'], ['GET', '/admin/seo/backlinks', 'SeoBacklink[]', 'PageMeta'], ['POST', '/admin/seo/backlinks', 'SeoBacklink', null, ['url' => 'https://b.example/']],
        ['GET', '/admin/seo/bing', 'SeoBing'], ['POST', '/admin/seo/bing/check', 'SeoBingCheck'], ['GET', '/admin/seo/vitals', 'SeoVitals'],
        ['GET', '/admin/seo/rankings/suggestions', 'SeoKeywordSuggestion[]', 'PageMeta'],
    ] as $n => $row) {
        [$method, $path, $type, $meta, $body] = $row + [3 => null, 4 => null];
        $answer = $admin->send($method, $path, $body);
        check($answer['status'] < 300, "$method $path: {$answer['status']} " . json_encode($answer['error']));
        check(!str_ends_with($type, '[]') || $answer['data'] !== [], "$path has rows to compare");
        $code .= "// $method $path\nexport const r$n: { data: S.$type; meta: " . ($meta ?? 'Record<string, never>') . " } = {$answer['response']->content()};\n";
    }
    file_put_contents($csv = Config::storage('links.csv'), "Linking page,Last crawled\nhttps://c.example/,2026-12-01\nnothing,\n");
    $upload = ['name' => 'links.csv', 'type' => 'text/csv', 'tmp_name' => $csv, 'error' => UPLOAD_ERR_OK, 'size' => filesize($csv)];
    $import = App::handle(new Request('POST', '/api/v1/admin/seo/backlinks/import', ['dry_run' => '1'], [], ['x-gimt-client' => 'web'], $admin->cookies, ['file' => $upload]));
    same(200, $import->status);
    $code .= "export const file: { data: S.SeoBacklinkImport; meta: Record<string, never> } = {$import->content()};\n";
    $file = Config::storage('seo-contract.ts');
    file_put_contents($file, $code);
    exec('node ' . escapeshellarg("$frontend/node_modules/typescript/bin/tsc") . ' --noEmit --strict --skipLibCheck --types "" --module esnext --moduleResolution bundler ' . escapeshellarg($file) . ' 2>&1', $output, $exit);
    check($exit === 0, "tsc:\n" . implode("\n", array_slice($output, 0, 30)));
});

test('the meta editor measures titles and descriptions like the server', static function (): void {
    $texts = ['NCERT Science for Class 10 | GIMT.Store', 'Wide WOMEN, narrow lilli: ₹499 – “new”…', 'हिन्दी व्याकरण की किताबें', '数学 & café × 2'];
    $module = 'file:///' . ltrim(strtr(dirname(__DIR__, 2), '\\', '/'), '/') . '/frontend/src/lib/text-width.ts';
    file_put_contents($file = Config::storage('widths.mjs'), "import { titleWidth, descriptionWidth } from '$module';\nconsole.log(JSON.stringify(" . json_encode($texts) . '.map((text) => [titleWidth(text), descriptionWidth(text)])));');
    same(array_map(static fn (string $text): array => [TextWidth::title($text), TextWidth::description($text)], $texts), json_decode((string) exec('node --no-warnings ' . escapeshellarg($file)), true));
});
