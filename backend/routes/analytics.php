<?php
declare(strict_types=1);

use Gimt\Admin\Analytics\CountingController;
use Gimt\Admin\Analytics\ReportController;
use Gimt\Admin\Analytics\TrafficController;
use Gimt\Analytics\Setup;
use Gimt\Analytics\VisitController;
use Gimt\Core\Router;
use Gimt\Support\Auth;

return static function (Router $r): void {
    $r->post('/visits', [VisitController::class, 'store']);

    // The speed that visitors felt belongs to both.
    $r->get('/admin/analytics/vitals', [TrafficController::class, 'vitals'], [Auth::requireAdmin(['analytics', 'seo']), Setup::check()]);

    $r->group('/admin/analytics', [Auth::requireAdmin('analytics'), Setup::check()], static function (Router $r): void {
        $r->get('/overview', [TrafficController::class, 'overview']);
        $r->get('/live', [TrafficController::class, 'live']);
        $r->get('/table', [TrafficController::class, 'table']);
        $r->get('/page', [TrafficController::class, 'page']);
        $r->get('/behaviour', [TrafficController::class, 'behaviour']);
        $r->get('/conversions', [TrafficController::class, 'conversions']);
        $r->get('/report', [TrafficController::class, 'report']);

        $r->get('/reports', [ReportController::class, 'index']);
        $r->post('/reports', [ReportController::class, 'store']);
        $r->put('/reports/{id:int}', [ReportController::class, 'update']);
        $r->delete('/reports/{id:int}', [ReportController::class, 'destroy']);

        // Everything below except the switches is for a Super Admin; the controller checks it.
        $r->get('/settings', [CountingController::class, 'show']);
        $r->put('/settings', [CountingController::class, 'update']);
        $r->post('/location', [CountingController::class, 'upload']);
        $r->post('/location/fetch', [CountingController::class, 'fetch']);
        $r->delete('/location', [CountingController::class, 'deleteLocation']);
        $r->delete('/visits', [CountingController::class, 'clear']);
    });
};