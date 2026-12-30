<?php
declare(strict_types=1);

namespace Gimt\Admin\Clarity;

use DateTimeImmutable;
use Gimt\Admin\Common\DateRange;
use Gimt\Clarity\ClarityException;
use Gimt\Clarity\Fetch;
use Gimt\Clarity\Numbers;
use Gimt\Core\ApiException;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Support\Audit;

/** /admin/analytics/clarity: what Microsoft Clarity counted, from the shop's own history. */
final class ReportController
{
    /** ClarityReport; ?from= ?to= */
    public function show(Request $request): Response
    {
        return Response::json(['state' => State::show($request)] + (new Report(DateRange::fromRequest($request)))->toArray());
    }

    /** ClarityPage[]; ?from= ?to= ?q= ?sort= ?page= ?per_page= ?format=csv */
    public function pages(Request $request): Response
    {
        $report = new Report(DateRange::fromRequest($request));
        $words = preg_split('/\s+/u', mb_strtolower($request->query('q') ?? ''), flags: PREG_SPLIT_NO_EMPTY);
        $pages = array_values(array_filter($report->pages(), static function (array $page) use ($words): bool {
            $text = mb_strtolower("{$page['path']} {$page['title']}");
            return array_filter($words, static fn (string $word): bool => !str_contains($text, $word)) === [];
        }));
        $order = self::order($request->enum('sort', ['trouble', 'sessions', 'scroll', 'path', ...Numbers::TROUBLE], 'trouble'));
        usort($pages, static fn (array $a, array $b): int => [$order($a), $b['sessions'], $a['path']] <=> [$order($b), $a['sessions'], $b['path']]);
        if ($request->query('format') === 'csv') {
            return self::csv($pages);
        }
        $perPage = $request->perPage(20, 100);
        return Response::paginated(array_slice($pages, ($request->page() - 1) * $perPage, $perPage), count($pages), $request->page(), $perPage, $report->pagesMeta());
    }

    /** POST …/fetch: ClarityFetched, the last 24 hours. Costs one of the ten requests of the day. */
    public function fetch(Request $request): Response
    {
        $token = Fetch::token();
        if ($token === '') {
            throw ApiException::conflict('Enter the token of Clarity first.');
        }
        try {
            Fetch::latest($token, 'latest', new DateTimeImmutable());
        } catch (ClarityException $e) {
            throw ApiException::conflict($e->getMessage());
        }
        Audit::log($request, 'clarity.fetch', 'integration', 'clarity', 'Fetched the last 24 hours from Microsoft Clarity');
        return Response::json(['latest' => Report::latest(), 'state' => State::show($request)]);
    }

    /** Smallest first. Trouble is sorted by the visits it happened in, not by its percentage: a page with a single visit easily has 100. */
    private static function order(string $sort): callable
    {
        $visits = static fn (array $page, string $kind): float => $page['sessions'] * ($page['trouble'][$kind]['share'] ?? 0);
        return match ($sort) {
            'path' => static fn (array $page): string => $page['path'],
            'sessions' => static fn (array $page): int => -$page['sessions'],
            'scroll' => static fn (array $page): float => $page['scroll'] ?? 101,
            'trouble' => static fn (array $page): float => -array_sum(array_map(static fn (string $kind): float => $visits($page, $kind), Numbers::TROUBLE)),
            default => static fn (array $page): float => -$visits($page, $sort),
        };
    }

    private static function csv(array $pages): Response
    {
        $header = ['Page', 'Title', 'Visits', 'Average scroll depth %'];
        foreach (['Rage clicks', 'Dead clicks', 'Quick returns', 'Excessive scrolling', 'Script errors', 'Click errors'] as $name) {
            array_push($header, $name, "Visits with it %: $name");
        }
        return Response::csv('clarity-pages.csv', $header, array_map(
            static fn (array $page): array => [$page['path'], $page['title'], $page['sessions'], $page['scroll'], ...array_merge(...array_map('array_values', array_values($page['trouble'])))],
            $pages,
        ));
    }
}
