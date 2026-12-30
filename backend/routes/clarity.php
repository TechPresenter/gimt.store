<?php
declare(strict_types=1);

use Gimt\Admin\Clarity\ConnectionController;
use Gimt\Admin\Clarity\ReportController;
use Gimt\Core\Router;
use Gimt\Support\Auth;

return static function (Router $r): void {
    $r->group('/admin/analytics/clarity', [Auth::requireAdmin('analytics')], static function (Router $r): void {
        $r->get('', [ReportController::class, 'show']);
        $r->get('/pages', [ReportController::class, 'pages']);
        $r->post('/fetch', [ReportController::class, 'fetch']);
        $r->get('/connection', [ConnectionController::class, 'show']);
    });
    $r->group('/admin/analytics/clarity', [Auth::requireAdmin('settings')], static function (Router $r): void {
        $r->put('/connection', [ConnectionController::class, 'update']);
        $r->delete('/connection', [ConnectionController::class, 'destroy']);
        $r->post('/check', [ConnectionController::class, 'check']);
    });
};
