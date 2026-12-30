<?php
declare(strict_types=1);

namespace Gimt\Admin\Seo;

use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Seo\Audit\Problems;
use Gimt\Seo\Google\Google;
use Gimt\Seo\Overview\Overview;
use Gimt\Seo\Overview\Scores;
use Gimt\Seo\Overview\Tasks;
use Gimt\Seo\Records;
use Gimt\Seo\Robots;
use Gimt\Seo\SeoSettings;
use Gimt\Seo\Site;
use Gimt\Seo\Tables;
use Gimt\Store\Seo\Sitemap;
use Gimt\Support\Format;
use Gimt\Support\IndexNow;
use Gimt\Support\Settings;

/** /admin/seo/overview: the state of everything on one page. Asks no other service. */
final class OverviewController
{
    private const TREND = 12;
    private const TOP_PROBLEMS = 8;
    private const DAYS = [7, 28, 90];

    /** SeoOverview; ?days=7|28|90 for visits and clicks */
    public function show(Request $request): Response
    {
        $finished = AuditController::summaries("a.status = 'finished'", [], self::TREND);
        $running = AuditController::summaries("a.status IN ('queued', 'crawling', 'images')", [], 1)[0] ?? null;
        $robots = SeoSettings::get('robots');
        $account = Google::account();
        $days = $request->int('days', 28);
        $days = in_array($days, self::DAYS, true) ? $days : 28;
        $data = [
            'is_public' => Site::isPublic(),
            'shop_url' => Config::url('/'),
            'audit' => $finished[0] ?? null,
            'running' => $running,
            'trend' => array_map(static fn (array $audit): array => ['id' => $audit['id'], 'at' => $audit['finished_at'], 'score' => $audit['score']], array_reverse($finished)),
            'problems' => $finished === [] ? [] : self::problems($finished[0]['id']),
            'sitemap_pages' => array_sum(array_map('count', Sitemap::data())),
            'hidden_pages' => count(array_unique(Records::hiddenPaths())),
            'robots' => ['rules' => count($robots['rules']), 'blocked_bots' => count($robots['blocked_bots']), 'is_open' => Robots::allowed(Robots::text($robots), 'Googlebot', '/')],
            'misses' => array_map('intval', Db::one('SELECT COUNT(*) AS addresses, COALESCE(SUM(hits), 0) AS hits FROM seo_misses WHERE is_ignored = 0')),
            'redirects' => Db::value('SELECT COUNT(*) FROM redirects'),
            'indexnow' => ['is_on' => IndexNow::enabled(), 'has_key' => Settings::get('indexnow_key') !== ''] + self::sent(),
            'search_console' => ['is_connected' => ($account['site'] ?? '') !== '', 'site' => $account['site'] ?? null],
            'pagespeed' => ['has_key' => Google::pageSpeedKey() !== '', 'last' => self::lastSpeed()],
            'days' => $days,
            'organic' => Overview::organic($days),
            'google' => Overview::google($days),
            'rankings' => Overview::rankings(),
            'indexing' => Overview::indexing(),
            'backlinks' => Overview::backlinks(),
            'vitals' => Overview::vitals(),
            'broken' => [
                'links' => $finished === [] ? null : Format::json(Db::value('SELECT problems FROM seo_audits WHERE id = ?', [$finished[0]['id']]))['broken_link']['count'] ?? 0,
                'backlinks' => Tables::has('seo_backlinks') ? Db::value('SELECT COUNT(*) FROM seo_backlinks WHERE is_removed = 0 AND ' . BacklinkController::MISSING) : 0,
            ],
        ];
        $data['scores'] = Scores::all($finished[0]['id'] ?? null, $data['indexing'], $data['rankings']);
        return Response::json($data + ['tasks' => Tasks::from($data)]);
    }

    /** The most serious ones, with the number of pages. */
    private static function problems(int $audit): array
    {
        $rows = array_filter(Format::json(Db::value('SELECT problems FROM seo_audits WHERE id = ?', [$audit])), static fn (array $row, string $code): bool => $row['count'] > 0 && isset(Problems::ALL[$code]), ARRAY_FILTER_USE_BOTH);
        $rows = array_map(static fn (string $code, array $row): array => Problems::describe($code) + $row, array_keys($rows), $rows);
        $points = static fn (array $row): int => Problems::POINTS[$row['severity']];
        usort($rows, static fn (array $a, array $b): int => [$points($b), $b['count']] <=> [$points($a), $a['count']]);
        return array_slice($rows, 0, self::TOP_PROBLEMS);
    }

    private static function sent(): array
    {
        return array_map('intval', Db::one(
            "SELECT COALESCE(SUM(status = 'sent'), 0) AS sent_30d, COALESCE(SUM(status = 'failed'), 0) AS failed_30d FROM indexnow_log WHERE created_at >= NOW() - INTERVAL 30 DAY",
        ));
    }

    private static function lastSpeed(): ?array
    {
        $row = Db::one("SELECT path, score, finished_at FROM seo_speed_tests WHERE status = 'done' AND path = '/' AND strategy = 'mobile' ORDER BY id DESC LIMIT 1");
        return $row === null ? null : ['path' => $row['path'], 'score' => $row['score'], 'at' => Format::iso($row['finished_at'])];
    }
}
