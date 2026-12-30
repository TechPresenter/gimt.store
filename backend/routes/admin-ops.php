<?php
declare(strict_types=1);

use Gimt\Admin\Bulk\QuoteController;
use Gimt\Admin\Cms\FaqController;
use Gimt\Admin\Cms\PageController;
use Gimt\Admin\Cms\PostController;
use Gimt\Admin\Customers\CustomerController;
use Gimt\Admin\Customers\MessageController;
use Gimt\Admin\Marketing\SubscriberController;
use Gimt\Admin\Offers\CouponController;
use Gimt\Admin\Offers\DealController;
use Gimt\Admin\Orders\OrderController;
use Gimt\Admin\Orders\ReturnController;
use Gimt\Admin\Payments\PaymentController;
use Gimt\Admin\Payments\PayoutController;
use Gimt\Admin\Reports\ExpenseController;
use Gimt\Admin\Reports\ReportController;
use Gimt\Admin\Reviews\ReviewController;
use Gimt\Admin\Settings\SettingsController;
use Gimt\Admin\Shipping\MethodController;
use Gimt\Admin\Shipping\PincodeController;
use Gimt\Admin\Shipping\ShipmentController;
use Gimt\Admin\Staff\AuditController;
use Gimt\Admin\Staff\StaffController;
use Gimt\Core\Router;
use Gimt\Support\Auth;

return static function (Router $r): void {
    /** index, store, update and destroy of one kind of record. */
    $crud = static function (Router $r, string $path, string $controller): void {
        $r->get($path, [$controller, 'index']);
        $r->post($path, [$controller, 'store']);
        $r->put("$path/{id:int}", [$controller, 'update']);
        $r->delete("$path/{id:int}", [$controller, 'destroy']);
    };

    $r->group('/admin', [Auth::requireAdmin('orders')], static function (Router $r): void {
        $r->get('/orders', [OrderController::class, 'index']);
        $r->post('/orders/bulk-status', [OrderController::class, 'bulkStatus']);
        $r->get('/orders/{id:int}', [OrderController::class, 'show']);
        $r->patch('/orders/{id:int}', [OrderController::class, 'note']);
        $r->post('/orders/{id:int}/status', [OrderController::class, 'status']);
        $r->post('/orders/{id:int}/ship', [OrderController::class, 'ship']);
        $r->post('/orders/{id:int}/cancel', [OrderController::class, 'cancel']);
        $r->get('/orders/{id:int}/invoice', [OrderController::class, 'invoice']);
        $r->get('/returns', [ReturnController::class, 'index']);
        $r->post('/returns/{id:int}', [ReturnController::class, 'update']);
    });
    $r->group('/admin', [Auth::requireAdmin('payments')], static function (Router $r): void {
        $r->post('/orders/{id:int}/refund', [OrderController::class, 'refund']);
        $r->get('/payments', [PaymentController::class, 'index']);
        $r->post('/payments/{id:int}/sync', [PaymentController::class, 'sync']);
        $r->get('/refunds', [PaymentController::class, 'refunds']);
        $r->get('/payouts', [PayoutController::class, 'index']);
        $r->post('/payouts', [PayoutController::class, 'store']);
        $r->delete('/payouts/{id:int}', [PayoutController::class, 'destroy']);
    });
    $r->group('/admin', [Auth::requireAdmin('customers')], static function (Router $r): void {
        $r->get('/customers', [CustomerController::class, 'index']);
        $r->get('/customers/{id:int}', [CustomerController::class, 'show']);
        $r->patch('/customers/{id:int}', [CustomerController::class, 'update']);
        $r->get('/messages', [MessageController::class, 'index']);
        $r->patch('/messages/{id:int}', [MessageController::class, 'update']);
    });
    $r->group('/admin', [Auth::requireAdmin('reviews')], static function (Router $r): void {
        $r->get('/reviews', [ReviewController::class, 'index']);
        $r->patch('/reviews/{id:int}', [ReviewController::class, 'update']);
        $r->delete('/reviews/{id:int}', [ReviewController::class, 'destroy']);
    });
    $r->group('/admin', [Auth::requireAdmin('marketing')], static function (Router $r): void {
        $r->get('/subscribers', [SubscriberController::class, 'index']);
        $r->delete('/subscribers/{id:int}', [SubscriberController::class, 'destroy']);
    });
    $r->group('/admin', [Auth::requireAdmin('offers')], static function (Router $r) use ($crud): void {
        $crud($r, '/coupons', CouponController::class);
        $crud($r, '/deals', DealController::class);
    });
    $r->group('/admin', [Auth::requireAdmin('bulk_orders')], static function (Router $r): void {
        $r->get('/bulk-quotes', [QuoteController::class, 'index']);
        $r->get('/bulk-quotes/{id:int}', [QuoteController::class, 'show']);
        $r->patch('/bulk-quotes/{id:int}', [QuoteController::class, 'update']);
        $r->post('/bulk-quotes/{id:int}/send', [QuoteController::class, 'send']);
    });
    $r->group('/admin', [Auth::requireAdmin('reports')], static function (Router $r): void {
        $r->get('/reports/sales', [ReportController::class, 'sales']);
        $r->get('/reports/tax', [ReportController::class, 'tax']);
        $r->get('/reports/accounting', [ReportController::class, 'accounting']);
        $r->get('/reports/search', [ReportController::class, 'search']);
        $r->get('/expenses', [ExpenseController::class, 'index']);
        $r->post('/expenses', [ExpenseController::class, 'store']);
        $r->delete('/expenses/{id:int}', [ExpenseController::class, 'destroy']);
    });
    $r->group('/admin', [Auth::requireAdmin('shipping')], static function (Router $r) use ($crud): void {
        $crud($r, '/shipping/methods', MethodController::class);
        $crud($r, '/shipping/pincodes', PincodeController::class);
        $r->get('/shipments', [ShipmentController::class, 'index']);
        $r->patch('/shipments/{id:int}', [ShipmentController::class, 'update']);
    });
    $r->group('/admin/cms', [Auth::requireAdmin('cms')], static function (Router $r) use ($crud): void {
        $crud($r, '/pages', PageController::class);
        $crud($r, '/posts', PostController::class);
        $crud($r, '/faqs', FaqController::class);
    });
    $r->group('/admin', [Auth::requireAdmin('settings')], static function (Router $r): void {
        $r->get('/settings', [SettingsController::class, 'show']);
        $r->put('/settings', [SettingsController::class, 'update']);
        $r->post('/settings/search-reindex', [SettingsController::class, 'reindex']);
        $r->post('/settings/test-email', [SettingsController::class, 'testEmail']);
    });
    $r->group('/admin', [Auth::requireAdmin('staff')], static function (Router $r): void {
        $r->get('/staff', [StaffController::class, 'index']);
        $r->post('/staff', [StaffController::class, 'store']);
        $r->put('/staff/{id:int}', [StaffController::class, 'update']);
        $r->delete('/staff/{id:int}', [StaffController::class, 'destroy']);
        $r->post('/staff/{id:int}/invite', [StaffController::class, 'reinvite']);
        $r->get('/audit', [AuditController::class, 'index']);
    });
};
