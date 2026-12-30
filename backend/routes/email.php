<?php
declare(strict_types=1);

use Gimt\Admin\Email\CampaignController;
use Gimt\Admin\Email\FlowController;
use Gimt\Admin\Email\LogController;
use Gimt\Admin\Email\SegmentController;
use Gimt\Admin\Email\StudioController;
use Gimt\Admin\Email\TemplateController;
use Gimt\Core\Router;
use Gimt\Email\Flows\Triggers;
use Gimt\Email\PublicController;
use Gimt\Support\Auth;

return static function (Router $r): void {
    Triggers::listen();

    $r->get('/email/c/{token}', [PublicController::class, 'click']);
    $r->get('/email/o/{file}', [PublicController::class, 'open']);
    $r->get('/email/unsubscribe', [PublicController::class, 'show']);
    $r->post('/email/unsubscribe', [PublicController::class, 'unsubscribe']);
    $r->post('/email/resubscribe', [PublicController::class, 'resubscribe']);
    $r->get('/webhooks/unsubscribe/{token}', [PublicController::class, 'openPage']);
    $r->post('/webhooks/unsubscribe/{token}', [PublicController::class, 'oneClick']);

    $r->group('/admin/email', [Auth::requireAdmin('marketing')], static function (Router $r): void {
        $r->get('/schema', [StudioController::class, 'schema']);
        $r->get('/overview', [StudioController::class, 'overview']);
        $r->get('/brand', [StudioController::class, 'brand']);
        $r->put('/brand', [StudioController::class, 'saveBrand']);
        $r->get('/rules', [StudioController::class, 'rules']);
        $r->put('/rules', [StudioController::class, 'saveRules']);
        $r->get('/tags', [StudioController::class, 'tags']);
        $r->post('/test', [StudioController::class, 'test']);
        $r->get('/log', [LogController::class, 'index']);
        $r->get('/log/{id:int}', [LogController::class, 'show']);

        $r->get('/templates', [TemplateController::class, 'index']);
        $r->get('/templates/{key}', [TemplateController::class, 'show']);
        $r->put('/templates/{key}', [TemplateController::class, 'update']);
        $r->delete('/templates/{key}', [TemplateController::class, 'destroy']);
        $r->get('/templates/{key}/versions', [TemplateController::class, 'versions']);
        $r->post('/templates/{key}/versions/{id:int}/restore', [TemplateController::class, 'restore']);

        $r->get('/segments', [SegmentController::class, 'index']);
        $r->post('/segments', [SegmentController::class, 'store']);
        $r->put('/segments/{id:int}', [SegmentController::class, 'update']);
        $r->delete('/segments/{id:int}', [SegmentController::class, 'destroy']);

        $r->get('/flow-presets', [FlowController::class, 'presets']);
        $r->get('/flows', [FlowController::class, 'index']);
        $r->post('/flows', [FlowController::class, 'store']);
        $r->get('/flows/{id:int}', [FlowController::class, 'show']);
        $r->put('/flows/{id:int}', [FlowController::class, 'update']);
        $r->delete('/flows/{id:int}', [FlowController::class, 'destroy']);
        $r->post('/flows/{id:int}/activate', [FlowController::class, 'activate']);
        $r->post('/flows/{id:int}/pause', [FlowController::class, 'pause']);
        $r->post('/flows/{id:int}/duplicate', [FlowController::class, 'duplicate']);
        $r->get('/flows/{id:int}/stats', [FlowController::class, 'stats']);
        $r->get('/flows/{id:int}/people', [FlowController::class, 'people']);
        $r->get('/flows/{id:int}/people/{run:int}', [FlowController::class, 'journey']);
        $r->post('/flows/{id:int}/people/{run:int}/stop', [FlowController::class, 'stop']);

        $r->get('/campaign-starters', [CampaignController::class, 'starters']);
        $r->get('/campaigns', [CampaignController::class, 'index']);
        $r->post('/campaigns', [CampaignController::class, 'store']);
        $r->get('/campaigns/{id:int}', [CampaignController::class, 'show']);
        $r->put('/campaigns/{id:int}', [CampaignController::class, 'update']);
        $r->delete('/campaigns/{id:int}', [CampaignController::class, 'destroy']);
        $r->post('/campaigns/{id:int}/schedule', [CampaignController::class, 'schedule']);
        $r->post('/campaigns/{id:int}/pause', [CampaignController::class, 'pause']);
        $r->post('/campaigns/{id:int}/resume', [CampaignController::class, 'resume']);
        $r->post('/campaigns/{id:int}/cancel', [CampaignController::class, 'cancel']);
        $r->post('/campaigns/{id:int}/duplicate', [CampaignController::class, 'duplicate']);
        $r->get('/campaigns/{id:int}/stats', [CampaignController::class, 'stats']);
        $r->get('/campaigns/{id:int}/recipients', [CampaignController::class, 'recipients']);
    });
    // They only calculate, so staff who may look can use them too.
    $r->group('/admin/email', [Auth::requireAdmin('marketing', 'view')], static function (Router $r): void {
        $r->post('/preview', [StudioController::class, 'preview']);
        $r->post('/audience', [SegmentController::class, 'audience']);
        $r->post('/trial', [FlowController::class, 'trial']);
    });
};
