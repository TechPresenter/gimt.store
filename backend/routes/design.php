<?php
declare(strict_types=1);

use Gimt\Admin\Design\BlockController;
use Gimt\Admin\Design\DesignController;
use Gimt\Admin\Design\ThemeController;
use Gimt\Core\Router;
use Gimt\Store\Content\DesignController as PublicDesign;
use Gimt\Support\Auth;

return static function (Router $r): void {
    $r->get('/landing/{slug}', [PublicDesign::class, 'page']);
    $r->post('/popups/{id}/event', [PublicDesign::class, 'popupEvent']);

    $r->group('/admin/design', [Auth::requireAdmin('appearance')], static function (Router $r): void {
        $r->get('', [DesignController::class, 'show']);
        $r->put('', [DesignController::class, 'save']);
        $r->post('/publish', [DesignController::class, 'publish']);
        $r->post('/discard', [DesignController::class, 'discard']);
        $r->post('/reset', [DesignController::class, 'reset']);
        $r->get('/export', [DesignController::class, 'export']);
        $r->post('/import', [DesignController::class, 'import']);
        $r->get('/versions', [DesignController::class, 'versions']);
        $r->get('/versions/{id:int}', [DesignController::class, 'version']);
        $r->post('/versions/{id:int}/restore', [DesignController::class, 'restore']);
        $r->get('/popup-stats', [DesignController::class, 'popupStats']);
        $r->get('/blocks', [BlockController::class, 'index']);
        $r->post('/blocks', [BlockController::class, 'store']);
        $r->put('/blocks/{id:int}', [BlockController::class, 'update']);
        $r->delete('/blocks/{id:int}', [BlockController::class, 'destroy']);
        $r->get('/themes', [ThemeController::class, 'index']);
        $r->post('/themes', [ThemeController::class, 'store']);
        $r->patch('/themes/{id:int}', [ThemeController::class, 'rename']);
        $r->delete('/themes/{id:int}', [ThemeController::class, 'destroy']);
    });
    $r->group('/admin/design', [Auth::requireAdmin('appearance', 'view')], static fn (Router $r) => $r->post('/resolve', [DesignController::class, 'resolve']));
};
