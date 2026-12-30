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
use Gimt\Seo\Backlinks\Checker;
use Gimt\Seo\Backlinks\ImportFile;
use Gimt\Seo\Backlinks\Links;
use Gimt\Seo\Backlinks\WebException;
use Gimt\Seo\Misses;
use Gimt\Seo\Site;
use Gimt\Seo\Tables;
use Gimt\Support\Audit;
use Gimt\Support\Format;
use Gimt\Support\Uploads;

/** /admin/seo/backlinks: links on other websites that lead to the shop. */
final class BacklinkController
{
    private const STATES = ['waiting', 'live', 'lost', 'unreachable'];
    private const KINDS = ['follow', 'nofollow', 'sponsored', 'ugc'];
    private const SOURCES = ['google', 'bing', 'file', 'visits', 'hand'];
    private const TOP = 10;
    private const GROUPS = ['kinds' => 'kind', 'sources' => 'source', 'pages' => 'target', 'words' => 'anchor', 'top_websites' => 'domain'];
    private const WEEKS = 26;
    private const MAX_MB = 10;
    private const MAX_REFUSED = 50;
    /** The page of the shop is gone and nothing leads on from it. */
    public const MISSING = "state <> 'lost' AND target_status IN (404, 410) AND NOT EXISTS (SELECT 1 FROM redirects r WHERE r.from_path = target)";
    private const ALL = 'seo_backlinks l';

    /** SeoBacklinks */
    public function overview(Request $request): Response
    {
        $counts = Db::one(
            "SELECT COUNT(*) AS links, COUNT(DISTINCT domain) AS websites, SUM(state = 'live') AS live, SUM(state = 'waiting') AS waiting, SUM(state = 'unreachable') AS unreachable,
                SUM(first_seen_at >= NOW() - INTERVAL 30 DAY) AS new_30d, SUM(kind IS NOT NULL) AS seen, SUM(kind = 'follow') AS follow
             FROM seo_backlinks WHERE is_removed = 0 AND state <> 'lost'",
        );
        ['seen' => $seen, 'follow' => $follow] = $counts = array_map('intval', $counts);
        return Response::json(array_diff_key($counts, ['seen' => 1, 'follow' => 1]) + [
            'lost' => Db::value("SELECT COUNT(*) FROM seo_backlinks WHERE is_removed = 0 AND state = 'lost'"),
            'lost_30d' => Db::value("SELECT COUNT(*) FROM seo_backlinks WHERE is_removed = 0 AND state = 'lost' AND lost_at >= NOW() - INTERVAL 30 DAY"),
            'missing' => Db::value('SELECT COUNT(*) FROM ' . self::ALL . ' WHERE is_removed = 0 AND ' . self::MISSING),
            'follow_share' => $seen === 0 ? null : round(100 * $follow / $seen, 1),
        ] + self::groups() + [
            'series' => self::series(),
            'is_checking' => Site::isPublic(),
            'visits_known' => Tables::has('visit_sessions'),
            'limit' => Links::MAX,
        ]);
    }

    /** SeoBacklink[]; ?q= ?state=waiting|live|lost|unreachable|missing ?kind= ?source= ?domain= ?target= ?sort=newest|lost|website|page|checked */
    public function index(Request $request): Response
    {
        $list = ListQuery::from($request)
            ->where('is_removed = 0')
            ->search('url', 'target', 'anchor')
            ->filter('state', $request->enum('state', self::STATES))
            ->filter('kind', $request->enum('kind', self::KINDS))
            ->filter('source', $request->enum('source', self::SOURCES))
            ->filter('domain', $request->query('domain'))
            ->filter('target', $request->query('target'))
            ->sort(['newest' => 'first_seen_at DESC, id DESC', 'lost' => 'lost_at IS NULL, lost_at DESC, id DESC', 'website' => 'domain, id', 'page' => 'target, id', 'checked' => 'checked_at IS NULL, checked_at DESC, id'], 'newest');
        if ($request->query('state') === 'missing') {
            $list->where(self::MISSING);
        }
        if ($request->query('format') === 'csv') {
            return $list->csv('backlinks.csv', ['Page with the link', 'Website', 'Page of the shop', 'Words', 'Kind', 'State', 'First seen', 'Last seen', 'Lost since', 'Source', 'Note'], '*', self::ALL, static fn (array $row): array => [$row['url'], $row['domain'], $row['target'], $row['anchor'], $row['kind'], $row['state'], $row['first_seen_at'], $row['last_seen_at'], $row['lost_at'], $row['source'], $row['message']]);
        }
        return $list->page(self::shape($list->rows('*, ' . self::MISSING . ' AS is_missing', self::ALL)), $list->count(self::ALL));
    }

    /** POST {url, target?} */
    public function store(Request $request): Response
    {
        $input = $request->validate(['url' => 'required|string|max:500', 'target' => 'string|max:400']);
        try {
            $link = Links::clean(['url' => $input['url']]);
        } catch (WebException $e) {
            throw ApiException::validation(['url' => $e->getMessage()]);
        }
        try {
            $link = Links::clean($input);
        } catch (WebException $e) {
            throw ApiException::validation(['target' => $e->getMessage()]);
        }
        $result = Db::tx(static function () use ($request, $link): array {
            $result = Links::add([$link], 'hand');
            $result['added'] === 0 || Audit::log($request, 'seo_backlink.create', 'seo_backlink', null, "Added a link on {$link['domain']}");
            return $result;
        });
        if ($result['full'] > 0) {
            throw ApiException::conflict('The list is full. Delete links you do not need.');
        }
        $row = Db::one('SELECT id FROM seo_backlinks WHERE url_hash = ? AND is_removed = 0 ORDER BY target = ? DESC, id LIMIT 1', [$link['url_hash'], $link['target']]);
        return Response::json(self::one($row['id']), status: $result['added'] > 0 ? 201 : 200);
    }

    /**
     * POST …/import: multipart file (CSV, or ZIP with CSV files), source=google|bing|file, columns[url|target|anchor|seen] = name of
     * a column. ?dry_run=1 only shows what would happen. SeoBacklinkImport
     */
    public function import(Request $request): Response
    {
        $path = Uploads::checked($request->file('file') ?? throw ApiException::validation(['file' => 'Choose a CSV or ZIP file.']), self::MAX_MB);
        $input = $request->validate(['source' => 'in:google,bing,file|default:file', 'columns' => 'array', 'columns.url' => 'string', 'columns.target' => 'string', 'columns.anchor' => 'string', 'columns.seen' => 'string']);
        $isTest = $request->bool('dry_run');
        $file = ImportFile::read($path);
        $chosen = array_filter($input['columns'] ?? [], static fn (?string $name): bool => $name !== null);
        $columns = $file->columns($chosen);
        $problem = $columns['url'] !== null ? null : ($file->isSummary()
            ? 'This file only counts links and does not name the pages with the links. In Search Console choose "Export external links" and then "Latest links".'
            : 'Choose the column that holds the addresses of the pages with the links.');
        if ($problem !== null && !$isTest) {
            throw ApiException::validation(['columns.url' => $problem]);
        }
        ['links' => $links, 'rows' => $rows, 'refused' => $refused] = $file->links($chosen);
        $result = Db::tx(static function () use ($request, $links, $input, $isTest): array {
            $result = Links::add($links, $input['source'], $isTest);
            $isTest || Audit::log($request, 'seo_backlink.import', 'seo_backlink', null, "Imported links on other websites: {$result['added']} new, {$result['known']} known");
            return $result;
        });
        return Response::json([
            'is_test' => $isTest,
            'headers' => $file->headers(),
            'columns' => $columns,
            'sample' => $file->sample(),
            'problem' => $problem,
            'rows' => $rows,
            'refused' => array_slice($refused, 0, self::MAX_REFUSED),
            'refused_count' => count($refused),
        ] + $result);
    }

    /** POST …/{id}/check: opens the page with the link now */
    public function check(Request $request, int $id): Response
    {
        $row = self::find($id);
        if (!Site::isPublic()) {
            throw ApiException::conflict('Links can be checked as soon as the shop is online under its own address. On this computer the links lead to another address.');
        }
        RateLimiter::hit('seo-link', (string) $request->admin['id'], 30, 600);
        set_time_limit(60);
        (new Checker())->check($row);
        // The page may link to other pages of the shop than expected; then the row was joined with another one.
        $id = Db::value('SELECT id FROM seo_backlinks WHERE url_hash = ? AND is_removed = 0 ORDER BY id = ? DESC, id LIMIT 1', [$row['url_hash'], $id])
            ?? throw ApiException::notFound('This page links only to pages of the shop whose links you took off the list, so it is no longer on the list.');
        return Response::json(self::one($id));
    }

    public function destroy(Request $request, int $id): Response
    {
        $row = self::find($id);
        Write::run($request, 'seo_backlink.delete', $id, "Removed a link on {$row['domain']} from the list", static fn (): int => Db::update('seo_backlinks', ['is_removed' => 1], ['id' => $id]));
        return Response::json(['ok' => true]);
    }

    /** POST …/bulk {ids, action: delete|check}; check = with the next turn of the checker */
    public function bulk(Request $request): Response
    {
        $input = $request->validate(['ids' => 'required|array|max:500', 'ids.*' => 'required|int', 'action' => 'required|in:delete,check']);
        $isDelete = $input['action'] === 'delete';
        $changed = Db::tx(static function () use ($request, $input, $isDelete): int {
            $changed = Db::update('seo_backlinks', $isDelete ? ['is_removed' => 1] : ['next_check_at' => date('Y-m-d H:i:s')], ['id' => $input['ids'], 'is_removed' => 0]);
            Audit::log($request, $isDelete ? 'seo_backlink.delete' : 'seo_backlink.check', 'seo_backlink', null, $isDelete ? "Removed $changed links on other websites from the list" : 'Asked for a new check of ' . count($input['ids']) . ' links');
            return $changed;
        });
        return Response::json(['changed' => $changed]);
    }

    /**
     * The most frequent kinds, sources, pages, words and websites. Counted here in one pass: the database would sort all
     * links once for each of them.
     *
     * @return array<string, list<array{name: string, links: int, websites: int}>>
     */
    private static function groups(): array
    {
        $links = $websites = array_fill_keys(array_keys(self::GROUPS), []);
        foreach (Db::each("SELECT kind, source, target, anchor, domain FROM seo_backlinks WHERE is_removed = 0 AND state <> 'lost'") as $row) {
            foreach (self::GROUPS as $group => $column) {
                $name = $row[$column] ?? '';
                if ($name !== '') {
                    $links[$group][$name] = ($links[$group][$name] ?? 0) + 1;
                    $websites[$group][$name][$row['domain']] = true;
                }
            }
        }
        foreach ($links as $group => $counts) {
            arsort($counts);
            $names = array_keys(array_slice($counts, 0, self::TOP, true));
            $links[$group] = array_map(static fn (string|int $name): array => ['name' => (string) $name, 'links' => $counts[$name], 'websites' => count($websites[$group][$name])], $names);
        }
        return $links;
    }

    /** New and lost links by week, the week named by its Monday. */
    private static function series(): array
    {
        $first = date('Y-m-d', strtotime('monday this week -' . (self::WEEKS - 1) . ' weeks'));
        $count = static fn (string $column, string $condition): array => Db::pairs("SELECT DATE_FORMAT($column - INTERVAL WEEKDAY($column) DAY, '%Y-%m-%d') AS week, COUNT(*) FROM seo_backlinks WHERE is_removed = 0 AND $condition AND $column >= ? GROUP BY week", [$first]);
        [$new, $lost] = [$count('first_seen_at', '1'), $count('lost_at', "state = 'lost'")];
        return array_map(static function (int $i) use ($first, $new, $lost): array {
            $week = date('Y-m-d', strtotime("$first +$i weeks"));
            return ['week' => $week, 'new' => $new[$week] ?? 0, 'lost' => $lost[$week] ?? 0];
        }, range(0, self::WEEKS - 1));
    }

    private static function find(int $id): array
    {
        return Db::one('SELECT * FROM seo_backlinks WHERE id = ? AND is_removed = 0', [$id]) ?? throw ApiException::notFound('This link is no longer on the list.');
    }

    private static function one(int $id): array
    {
        return self::shape(Db::all('SELECT *, ' . self::MISSING . ' AS is_missing FROM ' . self::ALL . ' WHERE id = ?', [$id]))[0];
    }

    /** SeoBacklink[]; for pages that are gone, the page that was probably meant */
    private static function shape(array $rows): array
    {
        $gone = array_values(array_unique(array_column(array_filter($rows, static fn (array $row): bool => (bool) $row['is_missing']), 'target')));
        $suggestions = $gone === [] ? [] : Misses::suggestions($gone);
        return array_map(static fn (array $row): array => [
            'id' => $row['id'],
            'url' => $row['url'],
            'domain' => $row['domain'],
            'target' => $row['target'] === '' ? null : $row['target'],
            'anchor' => $row['anchor'],
            'kind' => $row['kind'],
            'state' => $row['state'],
            'source' => $row['source'],
            'message' => $row['message'],
            'first_seen_at' => Format::iso($row['first_seen_at']),
            'last_seen_at' => Format::iso($row['last_seen_at']),
            'lost_at' => Format::iso($row['lost_at']),
            'checked_at' => Format::iso($row['checked_at']),
            'is_missing' => (bool) $row['is_missing'],
            'suggestion' => $row['is_missing'] ? $suggestions[$row['target']] : null,
        ], $rows);
    }
}
