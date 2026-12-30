<?php
declare(strict_types=1);

namespace Gimt\Admin\Seo;

use Gimt\Admin\Common\ListQuery;
use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Seo\Audit\Audit;
use Gimt\Seo\Audit\Problems;
use Gimt\Seo\SeoSettings;
use Gimt\Support\Audit as AuditLog;
use Gimt\Support\Format;

/** /admin/seo/audits: the site check, its results and its options. */
final class AuditController
{
    /** One request pushes the check this long; the page asks again until it is done. */
    private const SLICE_SECONDS = 8;
    private const HISTORY = 30;

    /** SeoAuditSummary[], newest first, with the options as meta */
    public function index(Request $request): Response
    {
        return Response::json(self::summaries('1', [], self::HISTORY), ['settings' => SeoSettings::get('audit')]);
    }

    public function store(Request $request): Response
    {
        $input = $request->validate(['max_pages' => 'int|min:1|max:' . Audit::MAX_PAGES]);
        $id = Audit::start($request->admin['id'], $input['max_pages']);
        AuditLog::log($request, 'seo_audit.start', 'seo_audit', $id, 'Started a site check');
        return Response::json(self::one($id), status: 201);
    }

    /** SeoAudit */
    public function show(Request $request, int $id): Response
    {
        $audit = self::one($id);
        $row = Db::one('SELECT problems, site FROM seo_audits WHERE id = ?', [$id]);
        $problems = [];
        foreach (Format::json($row['problems']) as $code => $count) {
            if (isset(Problems::ALL[$code])) { // a rule may have been taken out since
                $problems[] = Problems::describe($code) + $count;
            }
        }
        $order = array_flip([Problems::HIGH, Problems::MEDIUM, Problems::LOW]);
        usort($problems, static fn (array $a, array $b): int => [$a['count'] === 0, $order[$a['severity']], $b['count']] <=> [$b['count'] === 0, $order[$b['severity']], $a['count']]);
        $site = Format::json($row['site']);
        return Response::json($audit + [
            'problems' => $problems,
            'sitemap' => ['ok' => $site['sitemap_ok'] ?? true, 'urls' => $site['sitemap_urls'] ?? 0],
            'before' => self::summaries("a.id < ? AND a.status = 'finished'", [$id], 1)[0] ?? null,
            'has_details' => Db::value('SELECT 1 FROM seo_audit_pages WHERE audit_id = ? LIMIT 1', [$id]) !== null,
        ]);
    }

    /** POST …/work: does the next piece and answers with the progress. Several open windows take turns. */
    public function work(Request $request, int $id): Response
    {
        self::one($id);
        set_time_limit(60);
        Audit::work($id, self::SLICE_SECONDS);
        return Response::json(self::one($id));
    }

    public function stop(Request $request, int $id): Response
    {
        self::one($id);
        Audit::stop($id);
        AuditLog::log($request, 'seo_audit.stop', 'seo_audit', $id, 'Stopped a site check');
        return Response::json(self::one($id));
    }

    /** SeoAuditPage[]; ?problem= one code, ?severity=, ?state=indexable|hidden|error|redirect|blocked, ?format=csv */
    public function pages(Request $request, int $id): Response
    {
        self::one($id);
        $problem = $request->enum('problem', array_keys(Problems::ALL));
        $severity = $request->enum('severity', array_keys(Problems::POINTS));
        $list = ListQuery::from($request)
            ->where('p.audit_id = ?', [$id])
            ->where("p.state <> 'waiting'")
            ->search('p.path', 'p.title')
            ->where(match ($request->query('state')) {
                'indexable' => 'p.indexable = 1',
                'hidden' => 'p.status = 200 AND p.indexable = 0',
                'redirect' => 'p.status BETWEEN 300 AND 399',
                'error' => 'p.status = 0 OR p.status >= 400',
                'blocked' => "p.state = 'blocked'",
                default => '1',
            });
        foreach ([$problem === null ? null : [$problem], $severity === null ? null : self::codes($severity)] as $codes) {
            if ($codes !== null) {
                $list->where('EXISTS (SELECT 1 FROM seo_audit_issues i WHERE i.page_id = p.id AND i.code IN (' . Db::in($codes) . '))', $codes);
            }
        }
        $list->sort([
            'worst' => 'p.score IS NULL, p.score, p.path', 'best' => 'p.score DESC, p.path', 'path' => 'p.path', 'links' => 'p.inlinks, p.path', 'links_desc' => 'p.inlinks DESC, p.path',
            'depth_desc' => 'p.depth DESC, p.path', 'depth' => 'p.depth IS NULL, p.depth, p.path', 'slow' => 'p.answer_ms DESC, p.path', 'fast' => 'p.answer_ms, p.path', 'heavy' => 'p.bytes DESC, p.path', 'words' => 'p.words, p.path',
        ], 'worst');
        $columns = 'p.*, (SELECT GROUP_CONCAT(DISTINCT i.code) FROM seo_audit_issues i WHERE i.page_id = p.id) AS codes';
        if ($request->query('format') === 'csv') {
            $header = ['Page', 'Status', 'Score', 'Title', 'Indexable', 'In sitemap', 'Clicks from homepage', 'Links to it', 'Words', 'Answer (ms)', 'HTML (KB)', 'Problems'];
            return $list->csv('site-check.csv', $header, $columns, 'seo_audit_pages p', static function (array $row): array {
                $page = self::page($row);
                return [
                    $page['path'], $page['status'], $page['score'], $page['title'], $page['indexable'] ? 'yes' : 'no', $page['in_sitemap'] ? 'yes' : 'no', $page['depth'], $page['inlinks'], $page['words'], $page['answer_ms'],
                    round($page['bytes'] / 1000), implode(' | ', array_map(static fn (string $code): string => Problems::ALL[$code][1], $page['problems'])),
                ];
            });
        }
        return $list->respond($columns, 'seo_audit_pages p', self::page(...));
    }

    /** SeoAuditPageDetail */
    public function pageDetail(Request $request, int $id, int $page): Response
    {
        $row = Db::one('SELECT p.*, NULL AS codes FROM seo_audit_pages p WHERE p.id = ? AND p.audit_id = ?', [$page, $id]) ?? throw ApiException::notFound('This page is not part of the check any more.');
        $facts = Format::json($row['facts']);
        $issues = Db::all('SELECT code, detail, is_new FROM seo_audit_issues WHERE page_id = ? ORDER BY id', [$page]);
        return Response::json(self::page(['codes' => implode(',', array_column($issues, 'code'))] + $row) + [
            'issues' => array_map(static fn (array $issue): array => Problems::describe($issue['code']) + ['detail' => $issue['detail'], 'is_new' => (bool) $issue['is_new']], $issues),
            'facts' => $facts === [] ? null : [
                'description' => $facts['description'],
                'canonical' => $facts['canonical'],
                'robots' => $facts['robots'],
                'headings' => $facts['headings'],
                'types' => $facts['types'],
                'findings' => $facts['findings'],
                'og' => (object) $facts['og'],
                'images' => $facts['images']['count'],
                'without_alt' => $facts['images']['without_alt'],
            ],
            // Links are only kept for the newest check.
            'linked_from' => Db::column("SELECT path FROM seo_audit_pages WHERE audit_id = ? AND JSON_CONTAINS(COALESCE(JSON_EXTRACT(facts, '$.links'), JSON_ARRAY()), JSON_QUOTE(?)) ORDER BY path LIMIT 20", [$id, $row['path']]),
        ]);
    }

    /** SeoAuditIssue[] of one ?code= */
    public function issues(Request $request, int $id): Response
    {
        self::one($id);
        $list = ListQuery::from($request)
            ->where('i.audit_id = ?', [$id])
            ->filter('i.code', $request->enum('code', array_keys(Problems::ALL)))
            ->where($request->bool('new') ? 'i.is_new = 1' : '1')
            ->search('p.path', 'i.detail')
            ->sort(['page' => 'p.path, i.id', 'newest' => 'i.is_new DESC, p.path, i.id'], 'newest');
        $from = 'seo_audit_issues i LEFT JOIN seo_audit_pages p ON p.id = i.page_id';
        if ($request->query('format') === 'csv') {
            return $list->csv('problems.csv', ['Problem', 'Severity', 'Page', 'Detail', 'New'], 'i.*, p.path', $from, static fn (array $row): array => [
                Problems::ALL[$row['code']][1], Problems::severity($row['code']), $row['path'] ?? 'Whole site', $row['detail'], $row['is_new'] ? 'yes' : 'no',
            ]);
        }
        return $list->respond('i.*, p.path', $from, static fn (array $row): array => [
            'id' => $row['id'], 'code' => $row['code'], 'page_id' => $row['page_id'], 'path' => $row['path'], 'detail' => $row['detail'], 'is_new' => (bool) $row['is_new'],
        ]);
    }

    /** PUT /admin/seo/audits/settings */
    public function settings(Request $request): Response
    {
        $input = $request->validate(['weekly' => 'bool', 'max_pages' => 'required|int|min:10|max:' . Audit::MAX_PAGES, 'delay_ms' => 'required|int|min:50|max:5000']);
        SeoSettings::save('audit', $input);
        AuditLog::log($request, 'seo_settings.update', 'seo_settings', 'audit', 'Changed the options of the site check', $input);
        return Response::json($input);
    }

    /** @return list<array> SeoAuditSummary[] */
    public static function summaries(string $condition, array $params, int $limit): array
    {
        return array_map(static fn (array $row): array => [
            'id' => $row['id'],
            'status' => $row['status'],
            'is_running' => in_array($row['status'], ['queued', 'crawling', 'images'], true),
            'started_by' => $row['name'],
            'max_pages' => $row['max_pages'],
            'pages_done' => $row['pages_done'],
            'pages_waiting' => $row['waiting'],
            'score' => $row['score'],
            'indexable' => $row['indexable'],
            'high' => $row['high'],
            'medium' => $row['medium'],
            'low' => $row['low'],
            'message' => $row['message'],
            'created_at' => Format::iso($row['created_at']),
            'finished_at' => Format::iso($row['finished_at']),
        ], Db::all(
            "SELECT a.*, u.name, IF(a.finished_at IS NULL, (SELECT COUNT(*) FROM seo_audit_pages p WHERE p.audit_id = a.id AND p.state = 'waiting'), 0) AS waiting
             FROM seo_audits a LEFT JOIN users u ON u.id = a.started_by WHERE $condition ORDER BY a.id DESC LIMIT $limit",
            $params,
        ));
    }

    private static function one(int $id): array
    {
        return self::summaries('a.id = ?', [$id], 1)[0] ?? throw ApiException::notFound('This site check no longer exists.');
    }

    /** @return list<string> */
    private static function codes(string $severity): array
    {
        return array_keys(array_filter(Problems::ALL, static fn (array $problem): bool => $problem[0] === $severity));
    }

    private static function page(array $row): array
    {
        return [
            'id' => $row['id'],
            'path' => $row['path'],
            'state' => $row['state'],
            'status' => $row['status'],
            'redirect_to' => $row['redirect_to'],
            'title' => $row['title'],
            'score' => $row['score'],
            'indexable' => (bool) $row['indexable'],
            'in_sitemap' => (bool) $row['in_sitemap'],
            'depth' => $row['depth'],
            'inlinks' => $row['inlinks'],
            'words' => $row['words'],
            'answer_ms' => $row['answer_ms'],
            'bytes' => $row['bytes'],
            'problems' => array_values(array_filter(explode(',', $row['codes'] ?? ''), static fn (string $code): bool => isset(Problems::ALL[$code]))),
        ];
    }
}
