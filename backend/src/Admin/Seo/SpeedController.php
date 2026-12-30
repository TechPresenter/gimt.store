<?php
declare(strict_types=1);

namespace Gimt\Admin\Seo;

use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\RateLimiter;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Seo\FieldData;
use Gimt\Seo\Google\Google;
use Gimt\Seo\Job;
use Gimt\Seo\Site;
use Gimt\Seo\SpeedTests;
use Gimt\Support\Audit;
use Gimt\Support\Format;

/** /admin/seo/speed: PageSpeed results of one page of each kind, with their history. /admin/seo/vitals: what visitors measured. */
final class SpeedController
{
    private const HISTORY = 12;
    private const TEST_SECONDS = 180;

    /** SeoSpeed */
    public function show(Request $request): Response
    {
        SpeedTests::dropLost();
        return Response::json([
            'has_key' => Google::pageSpeedKey() !== '',
            'is_public' => Site::isPublic(),
            'pages' => array_map(static fn (array $page): array => $page + ['mobile' => self::results($page['path'], 'mobile'), 'desktop' => self::results($page['path'], 'desktop')], SpeedTests::pages()),
        ]);
    }

    /** SeoVitals: from the Chrome UX Report, fetched once a day */
    public function vitals(Request $request): Response
    {
        $rows = [];
        foreach (Db::all('SELECT * FROM seo_field_data') as $row) {
            $rows[$row['path']][$row['device']] = ['checked_at' => Format::iso($row['checked_at'])]
                + ($row['numbers'] === null ? ['from' => null, 'to' => null, 'metrics' => []] : Format::json($row['numbers']))
                + ['history' => Format::json($row['history'])];
        }
        return Response::json([
            'has_key' => Google::pageSpeedKey() !== '',
            'is_public' => Site::isPublic(),
            'sync' => Job::find('vitals')->describe(),
            'pages' => array_map(static fn (array $page): array => $page + ['phone' => $rows[$page['path']]['phone'] ?? null, 'computer' => $rows[$page['path']]['computer'] ?? null], FieldData::pages()),
        ]);
    }

    /** POST {path, strategy}: queues a test; the page then asks …/run to do it */
    public function store(Request $request): Response
    {
        $input = $request->validate(['path' => 'required|string|max:400', 'strategy' => 'in:mobile,desktop|default:mobile']);
        $path = SitePath::clean($input['path'], 'path');
        if (!Site::isPublic()) {
            throw ApiException::conflict('Google tests the page over the internet, so this works as soon as the shop is online. On your own computer Google cannot reach it.');
        }
        RateLimiter::hit('seo-speed', (string) $request->admin['id'], 60, 3600);
        $id = SpeedTests::queue($path, $input['strategy']);
        Audit::log($request, 'seo_speed.test', 'seo_speed', $id, "Tested the speed of $path ({$input['strategy']})");
        return Response::json(self::test($id), status: 201);
    }

    /** POST …/{id}/run: takes up to two minutes. The page may stop waiting and look at the test instead. */
    public function run(Request $request, int $id): Response
    {
        self::test($id);
        set_time_limit(self::TEST_SECONDS);
        ignore_user_abort(true);
        SpeedTests::run($id);
        return Response::json(self::test($id));
    }

    public function find(Request $request, int $id): Response
    {
        SpeedTests::dropLost();
        return Response::json(self::test($id));
    }

    /** @return array{latest: ?array, history: list<array{at: string, score: int}>} */
    private static function results(string $path, string $strategy): array
    {
        $rows = Db::all('SELECT * FROM seo_speed_tests WHERE path = ? AND strategy = ? ORDER BY id DESC LIMIT ' . self::HISTORY, [$path, $strategy]);
        $done = array_reverse(array_values(array_filter($rows, static fn (array $row): bool => $row['status'] === 'done')));
        return [
            'latest' => $rows === [] ? null : self::shape($rows[0]),
            'result' => $done === [] ? null : self::shape(end($done)),
            'history' => array_map(static fn (array $row): array => ['at' => Format::iso($row['finished_at']), 'score' => $row['score']], $done),
        ];
    }

    private static function test(int $id): array
    {
        return self::shape(Db::one('SELECT * FROM seo_speed_tests WHERE id = ?', [$id]) ?? throw ApiException::notFound('This test no longer exists.'));
    }

    /** SeoSpeedTest */
    private static function shape(array $row): array
    {
        return [
            'id' => $row['id'],
            'path' => $row['path'],
            'strategy' => $row['strategy'],
            'status' => $row['status'],
            'score' => $row['score'],
            'metrics' => $row['metrics'] === null ? null : Format::json($row['metrics']),
            'message' => $row['message'],
            'created_at' => Format::iso($row['created_at']),
            'finished_at' => Format::iso($row['finished_at']),
        ];
    }
}
