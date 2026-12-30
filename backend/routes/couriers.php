<?php
declare(strict_types=1);

use Gimt\Admin\Shipping\CourierController;
use Gimt\Admin\Shipping\PartnerController;
use Gimt\Core\Later;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Core\Router;
use Gimt\Courier\Bookings;
use Gimt\Courier\Partners;
use Gimt\Courier\WebhookController;
use Gimt\Seo\Tables;
use Gimt\Support\Auth;
use Gimt\Support\Hooks;

return static function (Router $r): void {
    // A cancelled order must not leave a parcel behind. The partner is asked after the answer, so nobody waits for it.
    Hooks::on('order.status', static function (array $order, string $from, string $to): void {
        if ($to === 'cancelled') {
            Later::add(static fn () => Bookings::withdraw($order['id']));
        }
    });

    foreach (Partners::HOOKS as $name => $path) {
        $r->post("/webhooks/$path", static fn (Request $request): Response => (new WebhookController())->receive($request, $name));
        $r->post("/webhooks/$path/{token}", static fn (Request $request, string $token): Response => (new WebhookController())->receive($request, $name, $token));
    }

    $needTables = static fn (Request $request, callable $next): Response => Tables::need($request, $next, 'courier_bookings');

    $r->group('/admin/shipping/partners', [Auth::requireAdmin('settings'), $needTables], static function (Router $r): void {
        $r->get('', [PartnerController::class, 'index']);
        $r->put('/{name}', [PartnerController::class, 'update']);
        $r->delete('/{name}', [PartnerController::class, 'destroy']);
        $r->post('/{name}/check', [PartnerController::class, 'check']);
    });
    $r->group('/admin', [Auth::requireAdmin('orders'), $needTables], static function (Router $r): void {
        $r->get('/orders/{id:int}/courier', [CourierController::class, 'desk']);
        $r->post('/orders/{id:int}/courier/rates', [CourierController::class, 'rates']);
        $r->post('/orders/{id:int}/courier/book', [CourierController::class, 'book']);
        $r->post('/courier-bookings/{id:int}/refresh', [CourierController::class, 'refresh']);
        $r->post('/courier-bookings/{id:int}/cancel', [CourierController::class, 'cancel']);
        $r->post('/courier-bookings/{id:int}/pickup', [CourierController::class, 'pickup']);
        $r->post('/courier-bookings/{id:int}/shipped', [CourierController::class, 'shipped']);
        $r->get('/courier-bookings/{id:int}/label', [CourierController::class, 'label']);
    });
    $r->group('/admin', [Auth::requireAdmin('shipping'), $needTables], static function (Router $r): void {
        $r->get('/courier-bookings', [CourierController::class, 'index']);
    });
};
