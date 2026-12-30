<?php
declare(strict_types=1);

namespace Gimt\Admin\Seo;

use Gimt\Admin\Common\ListQuery;
use Gimt\Core\ApiException;
use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Seo\ProductData;
use Gimt\Seo\Site;
use Gimt\Store\Seo\Sitemap;
use Gimt\Support\Audit;
use Gimt\Support\Format;
use Gimt\Support\IndexNow;
use Gimt\Support\Settings;

/** /admin/seo/health: product data that search results need. /admin/seo/indexnow: pages sent to Bing and others. */
final class HealthController
{
    /** SeoHealth */
    public function show(Request $request): Response
    {
        return Response::json(ProductData::counts() + [
            'categories_missing_description' => Db::value("SELECT COUNT(*) FROM categories WHERE is_active = 1 AND COALESCE(description, '') = '' AND COALESCE(seo_description, '') = ''"),
            'issues' => ProductData::issues(),
        ]);
    }

    /** SeoIndexNowEntry[], newest first; ?status=queued|sent|failed|skipped */
    public function indexNowLog(Request $request): Response
    {
        $counts = Db::pairs('SELECT status, COUNT(*) FROM indexnow_log WHERE created_at >= NOW() - INTERVAL 30 DAY GROUP BY status');
        return ListQuery::from($request)->filter('status', $request->enum('status', ['queued', 'sent', 'failed', 'skipped']))->search('url')->sort(['newest' => 'id DESC'], 'newest')->respond(
            'id, url, status, http_code, message, created_at, sent_at',
            'indexnow_log',
            static fn (array $row): array => ['created_at' => Format::iso($row['created_at']), 'sent_at' => Format::iso($row['sent_at'])] + $row,
            ['is_on' => IndexNow::enabled(), 'has_key' => Settings::get('indexnow_key') !== '', 'is_public' => Site::isPublic(), 'changed_this_week' => count(self::changedThisWeek()), 'counts' => (object) $counts],
        );
    }

    /** POST /seo/indexnow {urls?} queues pages; cron submits them within a minute. */
    public function indexNow(Request $request): Response
    {
        ['urls' => $urls] = $request->validate(['urls' => 'array|max:1000', 'urls.*' => 'required|string|max:400']);
        if (!IndexNow::enabled()) {
            throw ApiException::conflict('IndexNow is off. Add an IndexNow key in Settings, SEO integrations; it also stays off while the store runs on a local address.');
        }
        $paths = $urls === [] ? self::changedThisWeek() : array_map(self::toPath(...), $urls, array_keys($urls));
        $paths = array_values(array_unique($paths));
        array_map(IndexNow::queue(...), $paths);
        Audit::log($request, 'indexnow.queue', 'indexnow', null, 'Queued ' . count($paths) . ' pages for IndexNow');
        return Response::json(['queued' => count($paths)]);
    }

    /** @return list<string> */
    private static function changedThisWeek(): array
    {
        $since = date(DATE_ATOM, time() - 7 * 86400);
        $pages = array_merge(...array_values(Sitemap::data()));
        return array_column(array_filter($pages, static fn (array $page): bool => $page['updated_at'] >= $since), 'path');
    }

    /** Accepts "/offers" and full addresses of this store. */
    private static function toPath(string $url, int $index): string
    {
        $home = Config::url('/');
        return SitePath::clean(str_starts_with($url, $home) ? '/' . substr($url, strlen($home)) : $url, "urls.$index");
    }
}
