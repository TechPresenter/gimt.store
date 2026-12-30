<?php
declare(strict_types=1);

use Gimt\Admin\Appearance\FeatureController;
use Gimt\Admin\Appearance\LookController;
use Gimt\Admin\Appearance\ScriptController;
use Gimt\Core\Response;
use Gimt\Core\Router;
use Gimt\Support\Auth;
use Gimt\Support\CustomScripts;

return static function (Router $r): void {
    $r->get('/scripts', static fn (): Response => Response::json(CustomScripts::active())->cachePublic());
    $r->get('/admin-look', [LookController::class, 'forEverybody']);

    $r->group('/admin/features', [Auth::requireAdmin('features')], static function (Router $r): void {
        $r->get('', [FeatureController::class, 'show']);
        $r->put('', [FeatureController::class, 'update']);
        $r->get('/history', [FeatureController::class, 'history']);
        $r->post('/history/{id:int}/undo', [FeatureController::class, 'undo']);
    });

    $r->group('/admin/scripts', [Auth::requireAdmin('appearance'), ScriptController::guard()], static function (Router $r): void {
        $r->get('', [ScriptController::class, 'index']);
        $r->post('', [ScriptController::class, 'store']);
        $r->put('/{id:int}', [ScriptController::class, 'update']);
        $r->delete('/{id:int}', [ScriptController::class, 'destroy']);
        $r->get('/{id:int}/versions', [ScriptController::class, 'versions']);
        $r->post('/{id:int}/versions/{version:int}/restore', [ScriptController::class, 'restore']);
    });

    $r->group('/admin/look', [Auth::requireAdmin()], static function (Router $r): void {
        $r->get('', [LookController::class, 'show']);
        $r->put('', [LookController::class, 'update']);
        $r->put('/mine', [LookController::class, 'mine']);
        $r->post('/history/{id:int}/restore', [LookController::class, 'restore']);
    });
};
