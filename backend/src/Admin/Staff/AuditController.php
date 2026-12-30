<?php
declare(strict_types=1);

namespace Gimt\Admin\Staff;

use Gimt\Admin\Common\ListQuery;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Security\AuditSeal;
use Gimt\Support\Audit;
use Gimt\Support\Format;

/** /admin/audit: who changed what, with old and new values, and whether the log itself is untouched. */
final class AuditController
{
    private const FROM = 'audit_logs a LEFT JOIN users u ON u.id = a.user_id';
    private const COLUMNS = 'a.id, a.action, a.entity, a.entity_id, a.summary, a.data, a.ip, a.created_at, u.name';

    public function index(Request $request): Response
    {
        $module = $request->query('module');
        $list = ListQuery::from($request)
            ->search('a.action', 'a.summary', 'u.name', 'a.ip')
            ->filter('a.action', $request->query('action'))
            ->filter('a.entity', $request->query('entity'))
            ->filter('a.entity_id', $request->query('entity_id'))
            ->filter('a.user_id', $request->int('user') ?? $request->int('user_id'))
            ->dates('a.created_at')
            ->sort(['newest' => 'a.id DESC'], 'newest');
        if ($module !== null) {
            $list->where('a.action LIKE ?', [addcslashes($module, '%_\\') . '.%']);
        }
        if ($request->query('format') === 'csv') {
            return $list->csv('audit-log.csv', ['Time', 'Person', 'Action', 'Kind', 'ID', 'Summary', 'Changes', 'Address'], self::COLUMNS, self::FROM, static fn (array $row): array => [
                $row['created_at'], $row['name'], $row['action'], $row['entity'], $row['entity_id'], $row['summary'],
                implode("\n", array_map(static fn (array $change): string => "{$change['field']}: " . ($change['from'] ?? '(empty)') . ' → ' . ($change['to'] ?? '(empty)'), Audit::readable($row['data']))),
                $row['ip'],
            ]);
        }
        $actions = Db::column('SELECT DISTINCT action FROM audit_logs ORDER BY action');
        return $list->respond(self::COLUMNS, self::FROM, self::shape(...), [
            'modules' => array_values(array_unique(array_map(static fn (string $action): string => explode('.', $action)[0], $actions))),
            'actions' => $actions,
            'seal' => AuditSeal::state(),
        ]);
    }

    /** AuditDetail; also for the activity of one person on "My profile". */
    public static function shape(array $row): array
    {
        return [
            'id' => $row['id'],
            'user' => $row['name'],
            'action' => $row['action'],
            'entity' => $row['entity'],
            'entity_id' => $row['entity_id'],
            'summary' => $row['summary'],
            'ip' => $row['ip'],
            'created_at' => Format::iso($row['created_at']),
            'changes' => Audit::readable($row['data']),
        ];
    }
}
