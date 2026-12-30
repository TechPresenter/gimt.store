<?php
declare(strict_types=1);

use Gimt\Admin\Integrations\CashfreeController;
use Gimt\Admin\Integrations\EmailController;
use Gimt\Admin\Integrations\WhatsAppController;
use Gimt\Core\Router;
use Gimt\Messaging\WebhookController;
use Gimt\Messaging\WhatsApp;
use Gimt\Support\Auth;

return static function (Router $r): void {
    WhatsApp::listen();

    $r->post('/webhooks/snapkio', [WebhookController::class, 'snapkio']);

    $r->group('/admin', [Auth::requireAdmin('settings')], static function (Router $r): void {
        $r->get('/settings/email', [EmailController::class, 'show']);
        $r->put('/settings/email', [EmailController::class, 'update']);
        $r->delete('/settings/email', [EmailController::class, 'destroy']);
        $r->post('/settings/email/check', [EmailController::class, 'check']);
        $r->get('/settings/email/dns', [EmailController::class, 'dns']);
        $r->get('/settings/email/queue', [EmailController::class, 'mails']);
        $r->post('/settings/email/queue/retry', [EmailController::class, 'retry']);

        $r->get('/settings/payments', [CashfreeController::class, 'show']);
        $r->put('/settings/payments', [CashfreeController::class, 'update']);
        $r->delete('/settings/payments', [CashfreeController::class, 'destroy']);
        $r->post('/settings/payments/check', [CashfreeController::class, 'check']);

        $r->put('/whatsapp/connection', [WhatsAppController::class, 'connect']);
        $r->delete('/whatsapp/connection', [WhatsAppController::class, 'disconnect']);
        $r->post('/whatsapp/check', [WhatsAppController::class, 'check']);
    });
    $r->group('/admin', [Auth::requireAdmin('marketing')], static function (Router $r): void {
        $r->get('/whatsapp', [WhatsAppController::class, 'show']);
        $r->get('/whatsapp/templates', [WhatsAppController::class, 'templates']);
        $r->get('/whatsapp/rules', [WhatsAppController::class, 'rules']);
        $r->put('/whatsapp/rules/{event}', [WhatsAppController::class, 'saveRule']);
        $r->post('/whatsapp/test', [WhatsAppController::class, 'test']);
        $r->get('/whatsapp/log', [WhatsAppController::class, 'log']);
        $r->post('/whatsapp/log/{id:int}/retry', [WhatsAppController::class, 'retry']);
        $r->get('/whatsapp/consents', [WhatsAppController::class, 'consents']);
        $r->get('/whatsapp/opt-outs', [WhatsAppController::class, 'optOuts']);
        $r->post('/whatsapp/opt-outs', [WhatsAppController::class, 'addOptOut']);
        $r->delete('/whatsapp/opt-outs/{phone}', [WhatsAppController::class, 'removeOptOut']);
    });
};
