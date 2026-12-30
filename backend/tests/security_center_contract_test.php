<?php
declare(strict_types=1);

require_once __DIR__ . '/integrations_fixtures.php';

use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Support\Auth;

test('every answer of the Security Center has the shape of its interface in security.ts', static function (): void {
    $password = 'Correct horse 42';
    $owner = signIn('super_admin', values: ['password_hash' => Auth::hash($password)]);
    Db::insert('sign_ins', ['email' => 'x@ops.test', 'result' => 'failed']);
    $owner->send('POST', '/admin/security/incidents', ['title' => 'Strange call', 'severity' => 'low']);
    $incident = '/admin/security/incidents/' . Db::value('SELECT MAX(id) FROM security_incidents');
    $owner->send('POST', '/admin/security/backups');
    $backup = '/admin/security/backups/' . Db::value('SELECT MAX(id) FROM backups');
    $owner->send('POST', '/admin/roles', ['label' => 'Packer', 'permissions' => ['orders' => 'edit']]);
    $role = '/admin/roles/' . Db::value('SELECT name FROM staff_roles');
    Db::exec('UPDATE audit_logs SET created_at = created_at - INTERVAL 1 HOUR');

    $frontend = strtr(dirname(__DIR__, 2), '\\', '/') . '/frontend';
    $code = "import type * as S from '$frontend/src/types/security';\nimport type { PageMeta } from '$frontend/src/types/api';\n";
    foreach ([
        ['GET', '/admin/security/overview', 'SecurityOverview'],
        ['POST', '/admin/security/checks', 'SecurityOverview'],
        ['POST', '/admin/security/checks/accept-code', 'SecurityOverview', null, ['password' => $password]],
        ['GET', '/admin/security/incidents?state=open', 'SecurityIncident[]', 'PageMeta'],
        ['POST', '/admin/security/incidents', 'SecurityIncident', null, ['title' => 'Another one', 'text' => 'Text', 'severity' => 'high']],
        ['PATCH', $incident, 'SecurityIncident', null, ['state' => 'resolved', 'note' => 'Done']],
        ['GET', '/admin/security/alerts', 'SecurityAlerts'],
        ['PUT', '/admin/security/alerts', 'SecurityAlerts', null, ['from' => 'never', 'emails' => ['a@shop.test']]],
        ['GET', '/admin/security/backups', 'Backups'],
        ['POST', '/admin/security/backups', 'Backups'],
        ['POST', "$backup/check", 'Backups'],
        ['PUT', '/admin/security/backups/schedule', 'Backups', null, ['every_days' => 0, 'keep' => 1, 'password' => $password]],
        ['GET', '/admin/security/connections', 'SecurityConnection[]'],
        ['GET', '/admin/roles', 'StaffRole[]'],
        ['PUT', $role, 'StaffRole[]', null, ['label' => 'Packers', 'permissions' => ['orders' => 'view']]],
        ['POST', '/admin/roles/support/reset', 'StaffRole[]'],
        ['DELETE', $role, 'StaffRole[]'],
        ['GET', '/admin/audit', 'AuditDetail[]', 'PageMeta & S.AuditMeta'],
        ['POST', "$backup/restore", null, null, ['password' => $password, 'confirm' => 'RESTORE']],
        ['DELETE', $backup, 'Backups', null, ['password' => $password]],
    ] as $n => $row) {
        [$method, $path, $type, $meta, $body] = $row + [3 => null, 4 => null];
        $answer = $owner->send($method, $path, $body);
        check($answer['status'] < 300, "$method $path: {$answer['status']} " . json_encode($answer['error']));
        check($answer['data'] !== [], "$method $path has something to compare");
        $code .= "// $method $path\nexport const r$n: { data: " . ($type === null ? '{ restored_at: string }' : "S.$type") . '; meta: ' . ($meta ?? 'Record<string, never>') . " } = {$answer['response']->content()};\n";
    }
    $file = Config::storage('security-contract.ts');
    file_put_contents($file, $code);
    exec('node ' . escapeshellarg("$frontend/node_modules/typescript/bin/tsc") . ' --noEmit --strict --skipLibCheck --types "" --module esnext --moduleResolution bundler ' . escapeshellarg($file) . ' 2>&1', $output, $exit);
    check($exit === 0, "tsc:\n" . implode("\n", array_slice($output, 0, 30)));
});
