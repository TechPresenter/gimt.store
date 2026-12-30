<?php
declare(strict_types=1);

namespace Gimt\Admin\Seo;

use Gimt\Core\ApiException;
use Gimt\Core\RateLimiter;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Seo\Google\Google;
use Gimt\Seo\Google\GoogleException;
use Gimt\Seo\Google\SearchConsole;
use Gimt\Seo\Google\SearchReport;
use Gimt\Seo\Indexing\Inspector;
use Gimt\Support\Audit;

/** /admin/seo/search: what Google Search Console knows about the shop. */
final class SearchController
{
    private const DAYS = [7, 28, 90];
    private const VIEWS = ['all', 'winners', 'losers', 'chances'];

    /** SeoSearchOverview; ?days= and a filter: ?query= ?page_url= ?country= ?device= ?ai=1 */
    public function show(Request $request): Response
    {
        return $this->ask(static function (SearchConsole $console, SearchReport $report): Response {
            return Response::json(['range' => $report->range()] + $report->overview());
        }, $request);
    }

    /** SeoSearchRow[]; ?dimension= ?view= ?q= */
    public function table(Request $request): Response
    {
        $dimension = $request->enum('dimension', SearchReport::DIMENSIONS, 'query');
        $view = $request->enum('view', self::VIEWS, 'all');
        return $this->ask(static function (SearchConsole $console, SearchReport $report) use ($request, $dimension, $view): Response {
            $rows = $report->table($dimension, $view);
            $words = mb_strtolower(trim($request->query('q') ?? ''));
            if ($words !== '') {
                $rows = array_values(array_filter($rows, static fn (array $row): bool => str_contains(mb_strtolower($row['key']), $words)));
            }
            if ($request->query('format') === 'csv') {
                return Response::csv("search-$dimension.csv", [ucfirst($dimension), 'Clicks', 'Impressions', 'CTR %', 'Position', 'Clicks before', 'Change'], array_map(
                    static fn (array $row): array => [$row['key'], $row['clicks'], $row['impressions'], $row['ctr'], $row['position'], $row['before']['clicks'] ?? 0, $row['change']],
                    $rows,
                ));
            }
            $perPage = $request->perPage(20, 100);
            return Response::paginated(array_slice($rows, ($request->page() - 1) * $perPage, $perPage), count($rows), $request->page(), $perPage);
        }, $request);
    }

    /** POST /search/inspect {path}: is this page in Google's index? */
    public function inspect(Request $request): Response
    {
        ['path' => $path] = $request->validate(['path' => 'required|string|max:400']);
        $path = SitePath::clean($path, 'path');
        RateLimiter::hit('seo-inspect', 'all', Inspector::BY_HAND_PER_DAY, 86400);
        return $this->ask(static function (SearchConsole $console) use ($path): Response {
            $url = $console->pageUrl($path);
            $result = $console->inspect($url);
            Inspector::remember($path, $result);
            return Response::json(['url' => $url] + $result);
        });
    }

    /** SeoSentSitemap[] with the address of this shop's sitemap as meta */
    public function sitemaps(Request $request): Response
    {
        return $this->ask(static fn (SearchConsole $console): Response => Response::json($console->sitemaps(), ['own' => $console->pageUrl('/sitemap.xml')]));
    }

    public function submitSitemap(Request $request): Response
    {
        return $this->ask(static function (SearchConsole $console) use ($request): Response {
            $url = $console->pageUrl('/sitemap.xml');
            $console->submitSitemap($url);
            Audit::log($request, 'seo_sitemap.submit', 'seo_sitemap', null, "Submitted $url to Google");
            return Response::json($console->sitemaps(), ['own' => $url]);
        });
    }

    /** @param callable(SearchConsole, ?SearchReport): Response $answer */
    private function ask(callable $answer, ?Request $request = null): Response
    {
        $console = SearchConsole::connected() ?? throw ApiException::conflict('Connect Google Search Console first.');
        try {
            return $answer($console, $request === null ? null : $this->report($console, $request));
        } catch (GoogleException $e) {
            throw ApiException::conflict($e->getMessage());
        }
    }

    private function report(SearchConsole $console, Request $request): SearchReport
    {
        $days = $request->int('days', 28);
        $filters = array_filter([
            'query' => $request->query('query'),
            'page' => $request->query('page_url'),
            'country' => $request->query('country'),
            'device' => $request->enum('device', SearchReport::DEVICES),
        ], static fn (?string $value): bool => $value !== null && $value !== '');
        return new SearchReport($console, Google::account()['site'], in_array($days, self::DAYS, true) ? $days : 28, $filters, $request->bool('ai'));
    }
}
