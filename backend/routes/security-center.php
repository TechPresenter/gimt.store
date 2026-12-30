<?php
declare(strict_types=1);

use Gimt\Admin\Security\BackupController;
use Gimt\Admin\Security\ConnectionController;
use Gimt\Admin\Security\IncidentController;
use Gimt\Admin\Security\OverviewController;
use Gimt\Admin\Security\RoleController;
use Gimt\Core\Router;
use Gimt\Security\Security;
use Gimt\Support\Auth;

/** The Security Center and the roles. Signing in, people, addresses and emergency are in routes/security.php. */
return static function (Router $r): void {
    $r->group('/admin/security', [Auth::requireAdmin('staff'), Security::need(...)], static function (Router $r): void {
        $r->get('/overview', [OverviewController::class, 'show']);
        $r->post('/checks', [OverviewController::class, 'run']);
        $r->post('/checks/accept-code', [OverviewController::class, 'acceptCode']);
        $r->get('/incidents', [IncidentController::class, 'index']);
        $r->post('/incidents', [IncidentController::class, 'store']);
        $r->patch('/incidents/{id:int}', [IncidentController::class, 'update']);
        $r->get('/alerts', [IncidentController::class, 'alerts']);
        $r->put('/alerts', [IncidentController::class, 'saveAlerts']);
        $r->get('/backups', [BackupController::class, 'index']);
        $r->post('/backups', [BackupController::class, 'store']);
        $r->put('/backups/schedule', [BackupController::class, 'schedule']);
        $r->post('/backups/{id:int}/check', [BackupController::class, 'check']);
        $r->post('/backups/{id:int}/restore', [BackupController::class, 'restore']);
        $r->delete('/backups/{id:int}', [BackupController::class, 'destroy']);
        $r->get('/connections', [ConnectionController::class, 'index']);
    });
    // A copy of all data leaves the server here, so looking at the list is not enough.
    $r->group('/admin/security', [Auth::requireAdmin('staff', 'edit'), Security::need(...)], static function (Router $r): void {
        $r->get('/backups/{id:int}/download', [BackupController::class, 'download']);
    });
    $r->group('/admin/roles', [Auth::requireAdmin('staff'), Security::need(...)], static function (Router $r): void {
        $r->get('', [RoleController::class, 'index']);
        $r->post('', [RoleController::class, 'store']);
        $r->put('/{key}', [RoleController::class, 'update']);
        $r->delete('/{key}', [RoleController::class, 'destroy']);
        $r->post('/{key}/reset', [RoleController::class, 'reset']);
    });
};
