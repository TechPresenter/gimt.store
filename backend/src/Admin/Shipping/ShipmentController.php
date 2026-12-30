<?php
declare(strict_types=1);

namespace Gimt\Admin\Shipping;

use Gimt\Admin\Common\ListQuery;
use Gimt\Admin\Common\Write;
use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Courier\Bookings;
use Gimt\Store\Checkout\OrderService;
use Gimt\Store\Orders\Shipments;
use Gimt\Support\Format;

/** /admin/shipments */
final class ShipmentController
{
    private const COLUMNS = 's.*, o.order_number, o.contact_name, o.ship_city';
    private const FROM = 'shipments s JOIN orders o ON o.id = s.order_id';

    public function index(Request $request): Response
    {
        return ListQuery::from($request)
            ->search('o.order_number', 'o.contact_name', 's.tracking_number', 's.courier', 'o.ship_city')
            ->filter('s.status', $request->enum('status', Shipments::STATUSES))
            ->sort(['newest' => 's.id DESC'], 'newest')
            ->respond(self::COLUMNS, self::FROM, self::shape(...));
    }

    public function update(Request $request, int $id): Response
    {
        ['status' => $status] = $request->validate(['status' => 'required|in:' . implode(',', Shipments::STATUSES)]);
        $shipment = $this->find($id);
        $summary = "Shipment {$shipment['tracking_number']} of {$shipment['order_number']}: " . str_replace('_', ' ', $status);
        Write::run($request, 'shipment.update', $id, $summary, function () use ($request, $id, $status, $shipment): void {
            $order = OrderService::lock($shipment['order_id']);
            if (!Shipments::canChange($order)) {
                throw ApiException::conflict("Order {$order['order_number']} is " . str_replace('_', ' ', $order['status']) . ', so its shipment can no longer change.');
            }
            Shipments::move($order, $id, $status, $request->admin['id']);
            if ($status === 'returned') {
                Bookings::isBack($id);
            }
        });
        return Response::json(self::shape($this->find($id)));
    }

    private function find(int $id): array
    {
        return Db::one('SELECT ' . self::COLUMNS . ' FROM ' . self::FROM . ' WHERE s.id = ?', [$id]) ?? throw ApiException::notFound('This shipment no longer exists.');
    }

    /** AdminShipmentRow */
    private static function shape(array $row): array
    {
        return [
            'id' => $row['id'],
            'order_id' => $row['order_id'],
            'order_number' => $row['order_number'],
            'customer_name' => $row['contact_name'],
            'city' => $row['ship_city'],
            'courier' => $row['courier'],
            'tracking_number' => $row['tracking_number'],
            'tracking_url' => $row['tracking_url'],
            'status' => $row['status'],
            'eta' => $row['eta'],
            'shipped_at' => Format::iso($row['shipped_at']),
            'delivered_at' => Format::iso($row['delivered_at']),
        ];
    }
}
