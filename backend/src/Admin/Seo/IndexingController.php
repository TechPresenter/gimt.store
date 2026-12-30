<?php
declare(strict_types=1);

namespace Gimt\Admin\Seo;

use Gimt\Admin\Common\ListQuery;
use Gimt\Admin\Common\Write;
use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\RateLimiter;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Seo\Google\GoogleException;
use Gimt\Seo\Google\SearchConsole;
use Gimt\Seo\Indexing\Inspector;
use Gimt\Seo\Indexing\States;
use Gimt\Seo\Job;
use Gimt\Seo\SeoSettings;
use Gimt\Support\Audit;
use Gimt\Support\Format;

/** /admin/seo/indexing: which pages of the sitemap are in Google's index, and why others are not. */
final class IndexingController
{
    private const HISTORY_DAYS = 90;
    private const KINDS = ['static', 'products', 'categories', 'terms', 'brands', 'authors', 'collections', 'posts', 'pages'];

    /** SeoIndexing */
    public function overview(Request $request): Response
    {
        $settings = SeoSettings::get('indexing');
        $counts = Db::pairs('SELECT state, COUNT(*) FROM seo_index_pages GROUP BY state');
        $today = Inspector::checkedToday();
        return Response::json([
            'is_connected' => SearchConsole::connected() !== null,
            'sync' => Job::find('indexing')->describe(),
            'settings' => $settings,
            'today' => ['checked' => $today, 'left' => max(0, $settings['per_day'] - $today)],
            'pages' => array_sum($counts),
            'checked' => array_sum(array_diff_key($counts, ['waiting' => 1])),
            'indexed' => $counts['indexed'] ?? 0,
            'states' => array_map(static fn (string $state): array => States::describe($state) + ['count' => $counts[$state]], array_values(array_filter(array_keys(States::ALL), static fn (string $state): bool => isset($counts[$state])))),
            'kinds' => array_map(static fn (array $row): array => ['indexed' => (int) $row['indexed'], 'checked' => (int) $row['checked']] + $row, Db::all("SELECT kind, COUNT(*) AS pages, SUM(state <> 'waiting') AS checked, SUM(state = 'indexed') AS indexed FROM seo_index_pages GROUP BY kind ORDER BY pages DESC")),
            'series' => Db::all('SELECT day, pages, checked, indexed FROM seo_index_days WHERE day > CURDATE() - INTERVAL ? DAY ORDER BY day', [self::HISTORY_DAYS]),
        ]);
    }

    /** PUT …/settings {is_on, per_day} */
    public function settings(Request $request): Response
    {
        $input = $request->fill(SeoSettings::get('indexing'))->validate(['is_on' => 'bool', 'per_day' => 'required|int|min:1|max:' . Inspector::MAX_PER_DAY]);
        Db::tx(static function () use ($request, $input): void {
            SeoSettings::save('indexing', $input);
            Audit::log($request, 'seo_settings.update', 'seo_settings', 'indexing', $input['is_on'] ? "Checks up to {$input['per_day']} pages a day in Google’s index" : 'Switched off the daily check of Google’s index');
        });
        return Response::json($input);
    }

    /** SeoIndexPage[]; ?state= ?kind= ?q= ?sort=checked|crawled|path|state */
    public function index(Request $request): Response
    {
        $list = ListQuery::from($request)
            ->search('path', 'name')
            ->filter('state', $request->enum('state', array_keys(States::ALL)))
            ->filter('kind', $request->enum('kind', self::KINDS))
            ->sort(['checked' => 'checked_at IS NULL, checked_at DESC, id', 'crawled' => 'crawled_at IS NULL, crawled_at DESC, id', 'path' => 'path', 'state' => 'state, id'], 'checked');
        return $request->query('format') === 'csv'
            ? $list->csv('indexing.csv', ['Page', 'Name', 'State', 'What Google says', 'Last visit of Google', 'Page Google shows', 'Checked'], '*', 'seo_index_pages', static fn (array $row): array => [$row['path'], $row['name'], States::ALL[$row['state']][1], $row['coverage'], $row['crawled_at'], $row['google_canonical'], $row['checked_at']])
            : $list->respond('*', 'seo_index_pages', self::shape(...));
    }

    /** POST …/pages/{id}/check: asks Google about this page now */
    public function check(Request $request, int $id): Response
    {
        $page = Write::find('seo_index_pages', $id, 'page');
        $console = SearchConsole::connected() ?? throw ApiException::conflict('Connect Google Search Console first.');
        RateLimiter::hit('seo-inspect', 'all', Inspector::BY_HAND_PER_DAY, 86400);
        try {
            Inspector::check($console, $page);
        } catch (GoogleException $e) {
            throw ApiException::conflict($e->getMessage());
        }
        return Response::json(self::shape(Write::find('seo_index_pages', $id, 'page')));
    }

    /** SeoIndexPage */
    private static function shape(array $row): array
    {
        return [
            'id' => $row['id'],
            'path' => $row['path'],
            'name' => $row['name'],
            'kind' => $row['kind'],
            'state' => $row['state'],
            'verdict' => $row['verdict'],
            'coverage' => $row['coverage'],
            'robots' => $row['robots'],
            'indexing' => $row['indexing'],
            'fetch' => $row['fetched'],
            'crawled_at' => Format::iso($row['crawled_at']),
            'google_canonical' => $row['google_canonical'],
            'own_canonical' => $row['own_canonical'],
            'link' => $row['link'],
            'changed_at' => Format::iso($row['changed_at']),
            'checked_at' => Format::iso($row['checked_at']),
        ];
    }
}
