<?php
declare(strict_types=1);

namespace Gimt\Store\Orders;

use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\RateLimiter;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Store\Cart\CartService;
use Gimt\Store\Checkout\OrderService;
use Gimt\Store\Payments\PaymentService;
use Gimt\Support\Phone;
use Gimt\Support\Settings;

/** The customer's own orders. Somebody else's order number answers exactly like one that does not exist. */
final class OrderController
{
    private const STATUSES = ['pending_payment', 'placed', 'processing', 'packed', 'shipped', 'out_for_delivery', 'delivered', 'cancelled', 'returned'];

    /** GET /account/orders?status=placed,processing&page= */
    public function index(Request $request): Response
    {
        [$page, $perPage] = [$request->page(), $request->perPage(10, 50)];
        $statuses = array_values(array_intersect($request->csv('status'), self::STATUSES));
        $where = 'user_id = ?' . ($statuses === [] ? '' : ' AND status IN (' . Db::in($statuses) . ')');
        $params = [$request->user['id'], ...$statuses];
        $rows = Db::all("SELECT * FROM orders WHERE $where ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?", [...$params, $perPage, ($page - 1) * $perPage]);
        return Response::paginated(OrderView::cards($rows), Db::value("SELECT COUNT(*) FROM orders WHERE $where", $params), $page, $perPage);
    }

    public function show(Request $request, string $number): Response
    {
        return Response::json(OrderView::detail(self::own($request, $number)));
    }

    public function invoice(Request $request, string $number): Response
    {
        return Response::json(OrderView::invoice(self::own($request, $number)));
    }

    public function cancel(Request $request, string $number): Response
    {
        $order = self::own($request, $number);
        ['reason' => $reason] = $request->validate(['reason' => 'required|string|max:255']);
        OrderService::cancel($order['id'], $reason, $request->user['id']);
        return $this->show($request, $number);
    }

    public function reorder(Request $request, string $number): Response
    {
        $order = self::own($request, $number);
        $quantities = Db::pairs('SELECT product_id, MAX(qty) FROM order_items WHERE order_id = ? AND product_id IS NOT NULL GROUP BY product_id', [$order['id']]);
        // The cart keeps its products until an order is placed, so those of an order that was never paid are still in it.
        if (!CartService::addAvailable($request, $quantities, onTop: $order['placed_at'] !== null)) {
            throw ApiException::outOfStock('None of these products are available right now.');
        }
        return Response::json(CartService::show(CartService::ofUser($request->user['id']), $request->user['id']));
    }

    /** POST /account/orders/{number}/returns */
    public function requestReturn(Request $request, string $number): Response
    {
        $order = self::own($request, $number);
        $input = $request->validate([
            'order_item_id' => 'required|int|min:1',
            'qty' => 'required|int|min:1',
            'reason' => 'required|string|max:80',
            'details' => 'text|max:500',
        ]);
        return Response::json(ReturnService::create($order['id'], $request->user['id'], $input), status: 201);
    }

    /** POST /orders/{number}/pay */
    public function pay(Request $request, string $number): Response
    {
        $order = self::own($request, $number);
        RateLimiter::hit('pay', (string) $request->user['id'], 30, 600);
        return Response::json(PaymentService::start($order['id']));
    }

    /** POST /orders/{number}/verify-payment */
    public function verifyPayment(Request $request, string $number): Response
    {
        $order = self::own($request, $number);
        RateLimiter::hit('verify-payment', (string) $request->user['id'], 120, 600);
        PaymentService::syncOrder($order['id']);
        return $this->paymentState($order['id']);
    }

    /** POST /orders/{number}/simulate-payment: development only */
    public function simulatePayment(Request $request, string $number): Response
    {
        if (!Settings::paymentSimulator()) {
            throw ApiException::notFound('This address does not exist.');
        }
        $order = self::own($request, $number);
        ['outcome' => $outcome] = $request->validate(['outcome' => 'required|in:success,failed']);
        PaymentService::simulate($order, $outcome);
        return $this->paymentState($order['id']);
    }

    /** POST /orders/track: for people who are not logged in */
    public function track(Request $request): Response
    {
        $input = $request->validate(['order_number' => 'required|string|max:20', 'contact' => 'required|string|max:190']);
        RateLimiter::hit('track-ip', $request->ip(), 20, 600);
        RateLimiter::hit('track-order', $input['order_number'], 20, 600);
        $order = Db::one('SELECT * FROM orders WHERE order_number = ?', [ltrim($input['order_number'], '# ')]);
        if ($order === null || !self::isContact($order, $input['contact'])) {
            throw ApiException::notFound('We could not find an order with these details. Please check the order number and the phone number or e-mail address used for it.');
        }
        return Response::json(OrderView::tracking($order));
    }

    private function paymentState(int $orderId): Response
    {
        $row = Db::one('SELECT payment_status, status FROM orders WHERE id = ?', [$orderId]);
        return Response::json(['status' => $row['payment_status'], 'order_status' => $row['status']]);
    }

    private static function own(Request $request, string $number): array
    {
        return Db::one('SELECT * FROM orders WHERE order_number = ? AND user_id = ?', [$number, $request->user['id']])
            ?? throw ApiException::notFound('We could not find this order.');
    }

    private static function isContact(array $order, string $contact): bool
    {
        if (str_contains($contact, '@')) {
            return hash_equals(mb_strtolower($order['contact_email']), mb_strtolower($contact));
        }
        return Phone::isSame($order['contact_phone'], $contact);
    }
}
