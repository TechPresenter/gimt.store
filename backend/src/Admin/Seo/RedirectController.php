<?php
declare(strict_types=1);

namespace Gimt\Admin\Seo;

use Gimt\Admin\Common\ListQuery;
use Gimt\Admin\Common\Write;
use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Core\Validator;
use Gimt\Support\Audit;
use Gimt\Support\Counter;
use Gimt\Support\Csv;
use Gimt\Support\Uploads;

/** /admin/seo/redirects. A redirect always leads straight to its page: loops and chains are refused. */
final class RedirectController
{
    private const MAX_ROWS = 5000;
    private const CODES = ['301', '302', '307', '308'];
    private const KEYS = ['uq_redirects_from' => ['from_path', 'This address already has a redirect.']];

    public function index(Request $request): Response
    {
        $list = ListQuery::from($request)
            ->search('from_path', 'to_path')
            ->sort(['newest' => 'id DESC', 'hits' => 'hits DESC, id DESC', 'path' => 'from_path'], 'newest');
        return $request->query('format') === 'csv'
            ? $list->csv('redirects.csv', ['from_path', 'to_path', 'code', 'hits'], '*', 'redirects', static fn (array $row): array => [$row['from_path'], $row['to_path'], $row['code'], $row['hits']])
            : $list->respond('*', 'redirects', self::shape(...));
    }

    /**
     * POST …/import: a CSV with from_path, to_path and code, like the export. ?dry_run=1 only checks it. Lines with a
     * problem are left out, the others are added or replace the redirect of the same address.
     */
    public function import(Request $request): Response
    {
        $file = Uploads::checked($request->file('file') ?? throw ApiException::validation(['file' => 'Choose a CSV file.']), 2);
        $isTest = $request->bool('dry_run');
        $result = Db::tx(function () use ($request, $file, $isTest): array {
            Counter::next('redirect_changes');
            $map = array_change_key_case(Db::pairs('SELECT from_path, to_path FROM redirects'));
            $codes = array_change_key_case(Db::pairs('SELECT from_path, code FROM redirects'));
            $result = ['added' => 0, 'changed' => 0, 'unchanged' => 0, 'errors' => []];
            foreach (Csv::rows($file, ['from_path', 'to_path']) as $line => $row) {
                if ($line > self::MAX_ROWS + 1) {
                    throw ApiException::validation(['file' => 'The file has more than ' . number_format(self::MAX_ROWS) . ' lines. Split it.']);
                }
                try {
                    $row = self::clean(['code' => ($row['code'] ?? '') === '' ? '301' : $row['code']] + $row);
                    self::refuse($row, $map);
                } catch (ApiException $e) {
                    $hints = ['code' => 'The code must be ' . implode(', ', self::CODES) . ' or empty.'];
                    $result['errors'][] = ['line' => $line, 'message' => implode(' ', array_intersect_key($hints, $e->fields) + $e->fields)];
                    continue;
                }
                $key = strtolower($row['from_path']);
                $result[match (true) {
                    !isset($map[$key]) => 'added',
                    $map[$key] === $row['to_path'] && (int) $codes[$key] === $row['code'] => 'unchanged',
                    default => 'changed',
                }]++;
                [$map[$key], $codes[$key]] = [$row['to_path'], $row['code']];
                if (!$isTest) {
                    Db::exec('INSERT INTO redirects (from_path, to_path, code) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE to_path = VALUES(to_path), code = VALUES(code)', array_values($row));
                    Db::delete('seo_misses', ['path' => $row['from_path']]);
                }
            }
            if (!$isTest) {
                Audit::log($request, 'redirect.import', 'redirect', null, "Imported redirects: {$result['added']} new, {$result['changed']} changed");
            }
            return $result;
        });
        return Response::json($result + ['is_test' => $isTest]);
    }

    public function store(Request $request): Response
    {
        $row = $this->input($request);
        $id = Write::unique(self::KEYS, fn (): int => Write::run($request, 'redirect.create', null, $this->summary($row), function () use ($row): int {
            $this->refuseChains($row, 0);
            Db::delete('seo_misses', ['path' => $row['from_path']]);
            return Db::insert('redirects', $row);
        }));
        return Response::json(self::shape(Write::find('redirects', $id, 'redirect')), status: 201);
    }

    public function update(Request $request, int $id): Response
    {
        Write::find('redirects', $id, 'redirect');
        $row = $this->input($request);
        Write::unique(self::KEYS, fn (): int => Write::run($request, 'redirect.update', $id, $this->summary($row), function () use ($row, $id): int {
            $this->refuseChains($row, $id);
            Db::delete('seo_misses', ['path' => $row['from_path']]);
            return Db::update('redirects', $row, ['id' => $id]);
        }));
        return Response::json(self::shape(Write::find('redirects', $id, 'redirect')));
    }

    public function destroy(Request $request, int $id): Response
    {
        $row = Write::find('redirects', $id, 'redirect');
        Write::run($request, 'redirect.delete', $id, "Removed the redirect from {$row['from_path']}", static fn (): int => Db::delete('redirects', ['id' => $id]));
        return Response::json(['ok' => true]);
    }

    private function input(Request $request): array
    {
        return self::clean($request->body());
    }

    /** @return array{from_path: string, to_path: string, code: int} */
    private static function clean(array $row): array
    {
        $input = Validator::check($row, ['from_path' => 'required|string', 'to_path' => 'required|string', 'code' => 'in:' . implode(',', self::CODES) . '|default:301']);
        $input = [
            'from_path' => SitePath::clean($input['from_path'], 'from_path'),
            'to_path' => SitePath::clean($input['to_path'], 'to_path', allowQuery: true),
            'code' => (int) $input['code'],
        ];
        if ($input['from_path'] === '/') {
            throw ApiException::validation(['from_path' => 'The homepage cannot be redirected.']);
        }
        return $input;
    }

    private function refuseChains(array $row, int $id): void
    {
        Counter::next('redirect_changes'); // holds a row lock until commit, so two people cannot build a loop together
        self::refuse($row, array_change_key_case(Db::pairs('SELECT from_path, to_path FROM redirects WHERE id <> ?', [$id])));
    }

    /** @param array<string, string> $others target by address in lower case */
    private static function refuse(array $row, array $others): void
    {
        $from = strtolower($row['from_path']);
        $page = static fn (string $target): string => strtolower(rtrim(strtok($target, '?#'), '/') ?: '/');
        $target = $page($row['to_path']);
        if ($target === $from) {
            throw ApiException::validation(['to_path' => 'A redirect cannot lead to itself.']);
        }
        if (isset($others[$target])) {
            throw ApiException::validation(['to_path' => strtok($row['to_path'], '?#') . " is itself redirected to {$others[$target]}. Enter {$others[$target]} instead."]);
        }
        $previous = array_search($from, array_map($page, $others), true);
        if ($previous !== false) {
            throw ApiException::validation(['from_path' => "$previous already redirects to {$row['from_path']}. Change that redirect to {$row['to_path']} first."]);
        }
    }

    private function summary(array $row): string
    {
        return "Redirect from {$row['from_path']} to {$row['to_path']}";
    }

    /** AdminRedirect */
    private static function shape(array $row): array
    {
        return ['id' => $row['id'], 'from_path' => $row['from_path'], 'to_path' => $row['to_path'], 'code' => $row['code'], 'hits' => $row['hits']];
    }
}
