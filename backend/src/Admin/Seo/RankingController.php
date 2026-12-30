<?php
declare(strict_types=1);

namespace Gimt\Admin\Seo;

use Gimt\Admin\Common\Write;
use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Seo\Google\Google;
use Gimt\Seo\Google\GoogleException;
use Gimt\Seo\Google\SearchConsole;
use Gimt\Seo\Google\SearchReport;
use Gimt\Seo\Job;
use Gimt\Seo\Rankings\Board;
use Gimt\Seo\Site;
use Gimt\Support\Audit;
use PDOException;

/** /admin/seo/rankings: the search words the owner follows, and their places in Google. */
final class RankingController
{
    private const DAYS = [30, 90, 365];
    private const STATES = ['top3', 'top10', 'top20', 'top100', 'not_found', 'near', 'warning', 'better', 'worse'];
    private const MAX_PHRASE = 190;
    private const MAX_TAG = 40;
    private const MAX_PAGE = 255;
    private const SUGGESTION_DAYS = 28;

    /** SeoRankings; ?days=30|90|365 */
    public function overview(Request $request): Response
    {
        $days = $request->int('days', 90);
        return Response::json([
            'is_connected' => SearchConsole::connected() !== null,
            'sync' => Job::find('rankings')->describe(),
            'until' => Board::until(),
            'words' => Db::value('SELECT COUNT(*) FROM seo_keywords'),
            'waiting' => Db::value('SELECT COUNT(*) FROM seo_keywords WHERE filled_until IS NULL'),
            'limit' => Board::LIMIT,
            'tags' => Db::all("SELECT tag, COUNT(*) AS words FROM seo_keywords WHERE tag <> '' GROUP BY tag ORDER BY tag"),
        ] + Board::summary(in_array($days, self::DAYS, true) ? $days : 90));
    }

    /** SeoKeyword[]; ?q= ?tag= ?state= ?sort=position|change|clicks|impressions|phrase|newest */
    public function index(Request $request): Response
    {
        $state = $request->enum('state', self::STATES);
        $tag = $request->query('tag');
        $words = mb_strtolower($request->query('q') ?? '');
        $rows = array_values(array_filter(Board::words(), static fn (array $row): bool => ($tag === null || mb_strtolower($row['tag']) === mb_strtolower($tag))
            && ($words === '' || str_contains($row['phrase'], $words) || str_contains((string) ($row['page'] ?? $row['wanted_page']), $words))
            && self::matches($row, $state)));
        $last = static fn (?float $place): float => $place ?? 1000.0; // words without a place stand at the end
        usort($rows, match ($request->enum('sort', ['position', 'change', 'clicks', 'impressions', 'phrase', 'newest'], 'position')) {
            'change' => static fn (array $a, array $b): int => [abs($b['change_7d'] ?? 0), $b['impressions']] <=> [abs($a['change_7d'] ?? 0), $a['impressions']],
            'clicks' => static fn (array $a, array $b): int => [$b['clicks'], $b['impressions']] <=> [$a['clicks'], $a['impressions']],
            'impressions' => static fn (array $a, array $b): int => $b['impressions'] <=> $a['impressions'],
            'phrase' => static fn (array $a, array $b): int => strnatcmp($a['phrase'], $b['phrase']),
            'newest' => static fn (array $a, array $b): int => $b['id'] <=> $a['id'],
            default => static fn (array $a, array $b): int => [$last($a['position']), $b['impressions']] <=> [$last($b['position']), $a['impressions']],
        });
        if ($request->query('format') === 'csv') {
            return Response::csv('rankings.csv', ['Search word', 'Tag', 'Place', 'Change in 7 days', 'Change in 28 days', 'Best place', 'Clicks (28 days)', 'Impressions (28 days)', 'CTR %', 'Page found', 'Wanted page'], array_map(
                static fn (array $row): array => [$row['phrase'], $row['tag'], $row['position'], $row['change_7d'], $row['change_28d'], $row['best']['position'] ?? null, $row['clicks'], $row['impressions'], $row['ctr'], $row['page'], $row['wanted_page']],
                $rows,
            ));
        }
        return self::page($request, $rows);
    }

    /** SeoKeywordDetail; ?days=30|90|365 */
    public function show(Request $request, int $id): Response
    {
        $row = self::word($id);
        $days = $request->int('days', 90);
        $until = Board::until();
        $range = [$id, $until, $until, in_array($days, self::DAYS, true) ? $days : 90];
        return Response::json($row + [
            'days' => $until === null ? [] : array_map(static fn (array $day): array => ['position' => round((float) $day['position'], 1)] + $day, Db::all('SELECT day, position, clicks, impressions, page FROM seo_keyword_days WHERE keyword_id = ? AND day <= ? AND day > ? - INTERVAL ? DAY ORDER BY day', $range)),
            'pages' => $until === null ? [] : array_map(
                static fn (array $page): array => ['days' => (int) $page['days'], 'last_day' => $page['last_day'], 'page' => $page['page']],
                Db::all("SELECT page, COUNT(*) AS days, MAX(day) AS last_day FROM seo_keyword_days WHERE keyword_id = ? AND day <= ? AND day > ? - INTERVAL ? DAY AND page <> '' GROUP BY page ORDER BY days DESC, page LIMIT 10", $range),
            ),
        ]);
    }

    /**
     * POST {text, tag?}: one word per line. A tab may be followed by the page that should be found, and another one by a tag,
     * as a table copied from Excel has it. "word, /page" works as well.
     */
    public function store(Request $request): Response
    {
        $input = $request->validate(['text' => 'required|text|max:50000', 'tag' => 'string|max:' . self::MAX_TAG]);
        $save = static function () use ($request, $input): array {
            $result = ['added' => 0, 'known' => 0, 'refused' => []];
            $known = array_flip(Db::column('SELECT phrase FROM seo_keywords FOR UPDATE'));
            $rows = [];
            foreach (preg_split('/\R/u', $input['text']) as $line => $text) {
                if (trim($text) === '') {
                    continue;
                }
                try {
                    $row = self::line($text, $input['tag'] ?? '');
                } catch (ApiException $e) {
                    $result['refused'][] = ['line' => $line + 1, 'text' => mb_substr(trim($text), 0, 100), 'message' => implode(' ', $e->fields)];
                    continue;
                }
                if (isset($known[$row['phrase']])) {
                    $result['known']++;
                } elseif (count($known) >= Board::LIMIT) {
                    $result['refused'][] = ['line' => $line + 1, 'text' => $row['phrase'], 'message' => 'You already follow ' . Board::LIMIT . ' words. Remove one first.'];
                } else {
                    $known[$row['phrase']] = true;
                    $rows[] = $row;
                }
            }
            Db::insertMany('seo_keywords', $rows);
            $result['added'] = count($rows);
            if ($rows !== []) {
                Audit::log($request, 'seo_keyword.create', 'seo_keyword', null, 'Follows ' . count($rows) . ' new search words: ' . mb_strimwidth(implode(', ', array_column($rows, 'phrase')), 0, 150, '…'));
            }
            return $result;
        };
        try {
            $result = Db::tx($save);
        } catch (PDOException $e) { // somebody saved one of the words at the same moment: now it is known
            $result = Db::isDuplicate($e) ? Db::tx($save) : throw $e;
        }
        return Response::json($result + ['words' => Db::value('SELECT COUNT(*) FROM seo_keywords'), 'limit' => Board::LIMIT], status: 201);
    }

    /** PATCH {wanted_page?, tag?} */
    public function update(Request $request, int $id): Response
    {
        $row = Write::find('seo_keywords', $id, 'search word');
        $input = $request->validate(['wanted_page' => 'string|max:400', 'tag' => 'string|max:' . self::MAX_TAG], partial: true);
        $change = (array_key_exists('wanted_page', $input) ? ['page' => self::wanted($input['wanted_page'])] : []) + (array_key_exists('tag', $input) ? ['tag' => $input['tag'] ?? ''] : []);
        Write::run($request, 'seo_keyword.update', $id, "Changed the search word \"{$row['phrase']}\"", static fn (): int => Db::update('seo_keywords', $change, ['id' => $id]));
        return Response::json(self::word($id));
    }

    public function destroy(Request $request, int $id): Response
    {
        $row = Write::find('seo_keywords', $id, 'search word');
        Write::run($request, 'seo_keyword.delete', $id, "Stopped following \"{$row['phrase']}\"", static fn (): int => Db::delete('seo_keywords', ['id' => $id]));
        return Response::json(['ok' => true]);
    }

    /** POST …/bulk {ids, action: delete|tag, tag?} */
    public function bulk(Request $request): Response
    {
        $input = $request->validate(['ids' => 'required|array|max:' . Board::LIMIT, 'ids.*' => 'required|int', 'action' => 'required|in:delete,tag', 'tag' => 'string|max:' . self::MAX_TAG]);
        $isDelete = $input['action'] === 'delete';
        $changed = Db::tx(static function () use ($request, $input, $isDelete): int {
            $changed = $isDelete ? Db::delete('seo_keywords', ['id' => $input['ids']]) : Db::update('seo_keywords', ['tag' => $input['tag'] ?? ''], ['id' => $input['ids']]);
            Audit::log($request, $isDelete ? 'seo_keyword.delete' : 'seo_keyword.update', 'seo_keyword', null, $isDelete ? "Stopped following $changed search words" : "Gave $changed search words the tag \"{$input['tag']}\"");
            return $changed;
        });
        return Response::json(['changed' => $changed]);
    }

    /** SeoKeywordSuggestion[]: what people already find the shop with; words close to the top first, by impressions */
    public function suggestions(Request $request): Response
    {
        $console = SearchConsole::connected() ?? throw ApiException::conflict('Connect Google Search Console first. Until then you can type in the words yourself.');
        try {
            $rows = (new SearchReport($console, Google::account()['site'], self::SUGGESTION_DAYS))->table('query');
        } catch (GoogleException $e) {
            throw ApiException::conflict($e->getMessage());
        }
        $known = array_flip(Db::column('SELECT phrase FROM seo_keywords'));
        $words = mb_strtolower($request->query('q') ?? '');
        $rows = array_map(static fn (array $row): array => ['phrase' => $row['key'], 'clicks' => $row['clicks'], 'impressions' => $row['impressions'], 'ctr' => $row['ctr'], 'position' => $row['position'], 'is_near' => Board::isNear($row['position'])], array_filter(
            $rows,
            static fn (array $row): bool => !isset($known[$row['key']]) && mb_strlen($row['key']) <= self::MAX_PHRASE && ($words === '' || str_contains($row['key'], $words)),
        ));
        usort($rows, static fn (array $a, array $b): int => [$b['is_near'], $b['impressions']] <=> [$a['is_near'], $a['impressions']]);
        return self::page($request, $rows);
    }

    /** A search word as Search Console writes it, with its page and tag. @return array{phrase: string, page: ?string, tag: string} */
    private static function line(string $text, string $tag): array
    {
        $parts = str_contains($text, "\t") ? explode("\t", $text) : (preg_match('#^(.*?)\s*[,;]\s*((?:/|https?://)[^\s,;]*)\s*(?:[,;]\s*(.*))?$#u', $text, $m) ? array_slice($m, 1) : [$text]);
        $parts = array_map(static fn (string $part): string => preg_replace('/^[\s"\x{A0}]+|[\s"\x{A0}]+$/u', '', $part), $parts);
        $phrase = mb_strtolower(preg_replace('/\s+/u', ' ', $parts[0]));
        if ($phrase === '' || mb_strlen($phrase) > self::MAX_PHRASE) {
            throw ApiException::validation(['phrase' => 'Enter a word or phrase of at most ' . self::MAX_PHRASE . ' letters.']);
        }
        return ['phrase' => $phrase, 'page' => self::wanted($parts[1] ?? null), 'tag' => mb_substr(($parts[2] ?? '') === '' ? $tag : $parts[2], 0, self::MAX_TAG)];
    }

    private static function wanted(?string $page): ?string
    {
        if ($page === null || $page === '') {
            return null;
        }
        $path = SitePath::clean(Site::path($page) ?? throw ApiException::validation(['wanted_page' => 'Enter a page of this shop, such as /exam/upsc.']), 'wanted_page');
        return mb_strlen($path) <= self::MAX_PAGE ? $path : throw ApiException::validation(['wanted_page' => 'This address is too long.']);
    }

    private static function matches(array $row, ?string $state): bool
    {
        return match ($state) {
            null => true,
            'not_found' => $row['position'] === null && !$row['is_waiting'],
            'near' => Board::isNear($row['position']),
            'warning' => $row['warning'] !== null,
            'better' => ($row['change_7d'] ?? 0) > 0,
            'worse' => ($row['change_7d'] ?? 0) < 0,
            default => $row['position'] !== null && $row['position'] < (int) substr($state, 3) + 0.5,
        };
    }

    private static function word(int $id): array
    {
        return array_column(Board::words(), null, 'id')[$id] ?? throw ApiException::notFound('This search word no longer exists.');
    }

    private static function page(Request $request, array $rows): Response
    {
        $perPage = $request->perPage(20, 100);
        return Response::paginated(array_slice($rows, ($request->page() - 1) * $perPage, $perPage), count($rows), $request->page(), $perPage);
    }
}
