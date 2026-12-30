<?php
declare(strict_types=1);

namespace Gimt\Admin\Analytics;

use Gimt\Admin\Common\Write;
use Gimt\Analytics\Report\Dimension;
use Gimt\Analytics\Report\Filter;
use Gimt\Analytics\Report\Numbers;
use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Support\Format;

/** /admin/analytics/reports: reports the team put together. Everybody sees all of them. */
final class ReportController
{
    private const FIND = 'SELECT r.id, r.name, r.config, u.name AS created_by, r.updated_at FROM visit_reports r LEFT JOIN users u ON u.id = r.created_by';
    private const MOST = 100;

    /** SavedReport[] */
    public function index(Request $request): Response
    {
        return Response::json(array_map(self::shape(...), Db::all(self::FIND . ' ORDER BY r.name, r.id')));
    }

    public function store(Request $request): Response
    {
        if (Db::value('SELECT COUNT(*) FROM visit_reports') >= self::MOST) {
            throw ApiException::conflict('There are ' . self::MOST . ' saved reports already. Delete one you no longer need.');
        }
        $report = self::read($request) + ['created_by' => $request->admin['id']];
        $id = Write::run($request, 'visit_report.create', null, "Saved the report {$report['name']}", static fn (): int => Db::insert('visit_reports', $report));
        return Response::json(self::find($id), status: 201);
    }

    public function update(Request $request, int $id): Response
    {
        Write::find('visit_reports', $id, 'report');
        $report = self::read($request);
        Write::run($request, 'visit_report.update', $id, "Changed the report {$report['name']}", static fn (): int => Db::update('visit_reports', $report, ['id' => $id]));
        return Response::json(self::find($id));
    }

    public function destroy(Request $request, int $id): Response
    {
        $report = Write::find('visit_reports', $id, 'report');
        Write::run($request, 'visit_report.delete', $id, "Deleted the report {$report['name']}", static fn (): int => Db::delete('visit_reports', ['id' => $id]));
        return Response::json(['ok' => true]);
    }

    /** @return array{name: string, config: array} */
    private static function read(Request $request): array
    {
        $dimensions = implode(',', Dimension::names());
        $metrics = implode(',', Numbers::METRICS);
        ['name' => $name, 'config' => $config] = $request->validate([
            'name' => 'required|string|max:80',
            'config' => 'required|array',
            'config.by' => "required|in:$dimensions",
            'config.then' => "in:$dimensions",
            'config.metrics' => 'required|array|min:1|max:10',
            'config.metrics.*' => "in:$metrics",
            'config.filters' => 'array',
            'config.sort' => "required|in:$metrics",
            'config.chart' => 'required|in:none,bars,share,line',
        ]);
        $given = $request->body()['config'];
        $filters = [];
        foreach (Filter::NAMES as $filter) {
            $value = $given['filters'][$filter] ?? null;
            if (is_string($value) && $value !== '' && mb_check_encoding($value, 'UTF-8')) {
                $filters[$filter] = mb_substr($value, 0, 200);
            }
        }
        return ['name' => $name, 'config' => [
            'by' => $config['by'],
            'then' => $config['then'],
            'metrics' => array_values(array_unique($config['metrics'])),
            'filters' => (object) $filters,
            'sort' => $config['sort'],
            'period' => self::period($given['period'] ?? null),
            'chart' => $config['chart'],
        ]];
    }

    /** The name of a period that moves with the calendar, or fixed days. */
    private static function period(mixed $period): string|array
    {
        if (is_string($period) && preg_match('/^[a-z0-9-]{1,20}$/D', $period) === 1) {
            return $period;
        }
        $days = array_map(static fn (string $end): mixed => is_array($period) ? $period[$end] ?? null : null, ['from' => 'from', 'to' => 'to']);
        foreach ($days as $day) {
            if (!is_string($day) || preg_match('/^(\d{4})-(\d\d)-(\d\d)$/D', $day, $m) !== 1 || !checkdate((int) $m[2], (int) $m[3], (int) $m[1])) {
                throw ApiException::validation(['config.period' => 'Choose a period.']);
            }
        }
        return ['from' => min($days), 'to' => max($days)];
    }

    private static function find(int $id): array
    {
        return self::shape(Db::one(self::FIND . ' WHERE r.id = ?', [$id]));
    }

    private static function shape(array $row): array
    {
        $config = Format::json($row['config']);
        return ['config' => ['filters' => (object) $config['filters']] + $config, 'updated_at' => Format::iso($row['updated_at'])] + $row;
    }
}
