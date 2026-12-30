<?php
declare(strict_types=1);

namespace Gimt\Admin\Shipping;

use Gimt\Admin\Common\ListQuery;
use Gimt\Admin\Orders\OrderDetails;
use Gimt\Core\ApiException;
use Gimt\Core\RateLimiter;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Courier\BookingRows;
use Gimt\Courier\Bookings;
use Gimt\Courier\Following;
use Gimt\Courier\Labels;
use Gimt\Courier\OrderParcel;
use Gimt\Courier\Partners;
use Gimt\Courier\Rates;
use Gimt\Support\Audit;
use Gimt\Support\Money;

/** Parcels booked with a shipping partner: /admin/orders/{id}/courier and /admin/courier-bookings */
final class CourierController
{
    private const PARCEL = [
        'partner' => 'required|string',
        'weight_grams' => 'required|int|min:1|max:' . OrderParcel::MAX_GRAMS,
        'length_cm' => 'required|int|min:1|max:150',
        'breadth_cm' => 'required|int|min:1|max:150',
        'height_cm' => 'required|int|min:1|max:150',
    ];
    private const PICKUP_DAYS = 7; // Shiprocket takes no later day

    public function index(Request $request): Response
    {
        $status = $request->enum('status', [...BookingRows::STATUSES, ...array_keys(BookingRows::GROUPS)]);
        $list = self::filtered($request)->sort(['newest' => 'b.id DESC'], 'newest');
        $list = isset(BookingRows::GROUPS[$status ?? '']) ? $list->where(BookingRows::GROUPS[$status]) : $list->filter('b.status', $status);
        return $list->respond(BookingRows::COLUMNS, BookingRows::FROM, BookingRows::shape(...), ['status_counts' => self::statusCounts($request)]);
    }

    /** GET /orders/{id}/courier */
    public function desk(Request $request, int $orderId): Response
    {
        return Response::json(BookingRows::desk(OrderDetails::row($orderId)));
    }

    /** POST /orders/{id}/courier/rates */
    public function rates(Request $request, int $orderId): Response
    {
        [$name, $size] = self::parcel($request->validate(self::PARCEL));
        $order = OrderDetails::row($orderId);
        Bookings::partnerFor($order, $name);
        RateLimiter::hit('courier-rates', (string) $request->admin['id'], 60, 600);
        $rates = Bookings::ask(static fn (): array => Rates::of($name, $order, $size));
        return Response::json(array_map(static fn (array $rate): array => ['price' => $rate['price'] === null ? null : Money::rupees($rate['price'])] + $rate, $rates));
    }

    /** POST /orders/{id}/courier/book */
    public function book(Request $request, int $orderId): Response
    {
        $input = $request->validate(self::PARCEL + ['courier_id' => 'string|max:20', 'pickup_date' => 'date']);
        [$name, $size] = self::parcel($input);
        self::checkDay('pickup_date', $input['pickup_date']);
        $order = OrderDetails::row($orderId);
        RateLimiter::hit('book-courier', (string) $request->admin['id'], 30, 600);
        $booking = Bookings::book($order, $name, $input['courier_id'], $size, $input['pickup_date'], $request->admin['id']);
        $label = Partners::label($name);
        Audit::log($request, 'courier_booking.create', 'courier_booking', $booking['id'], match ($booking['status']) {
            'refused' => "$label did not book a parcel for {$order['order_number']}",
            'unclear' => "Sent a parcel for {$order['order_number']} to $label, without a clear answer",
            default => "Booked a parcel for {$order['order_number']} with $label: {$booking['awb']}",
        });
        if ($booking['status'] === 'refused') {
            throw ApiException::conflict($booking['problem']);
        }
        return $this->desk($request, $orderId);
    }

    public function refresh(Request $request, int $id): Response
    {
        Following::refresh($id);
        return $this->changed($request, $id, 'refresh', 'Asked about');
    }

    public function cancel(Request $request, int $id): Response
    {
        Bookings::cancel($id, $request->admin['id']);
        return $this->changed($request, $id, 'cancel', 'Cancelled');
    }

    /** POST …/{id}/pickup {date} */
    public function pickup(Request $request, int $id): Response
    {
        ['date' => $date] = $request->validate(['date' => 'date']);
        self::checkDay('date', $date);
        Bookings::requestPickup($id, $date);
        return $this->changed($request, $id, 'pickup', 'Ordered the pickup of');
    }

    public function shipped(Request $request, int $id): Response
    {
        Bookings::markShipped($id, $request->admin['id']);
        return $this->changed($request, $id, 'shipped', 'Marked as shipped:');
    }

    /** GET …/{id}/label */
    public function label(Request $request, int $id): Response
    {
        $booking = Bookings::find($id);
        if (in_array($booking['status'], ['cancelled', 'cancelling'], true)) {
            throw ApiException::conflict('This booking is cancelled. Do not hand over a parcel with its label.');
        }
        $path = Labels::path($booking) ?? throw ApiException::notFound('There is no label for this parcel yet. Press “Ask again” on the order.');
        return Response::file($request, $path, "label-{$booking['reference']}.pdf", 'application/pdf', inline: true);
    }

    // ── Internals ───────────────────────────────────────────

    private function changed(Request $request, int $id, string $what, string $done): Response
    {
        $booking = Bookings::find($id);
        Audit::log($request, "courier_booking.$what", 'courier_booking', $id, "$done parcel {$booking['reference']} with " . Partners::label($booking['partner']));
        return $this->desk($request, $booking['order_id']);
    }

    /** @return array{string, array{weight_grams: int, length_cm: int, breadth_cm: int, height_cm: int}} */
    private static function parcel(array $input): array
    {
        if (!in_array($input['partner'], Partners::NAMES, true)) {
            throw ApiException::validation(['partner' => 'Choose a shipping partner.']);
        }
        return [$input['partner'], array_intersect_key($input, ['weight_grams' => 1, 'length_cm' => 1, 'breadth_cm' => 1, 'height_cm' => 1])];
    }

    private static function checkDay(string $field, ?string $date): void
    {
        if ($date !== null && ($date < date('Y-m-d') || $date > date('Y-m-d', time() + self::PICKUP_DAYS * 86400))) {
            throw ApiException::validation([$field => 'Choose a day within the next ' . self::PICKUP_DAYS . ' days.']);
        }
    }

    /** Every list filter except the status. */
    private static function filtered(Request $request): ListQuery
    {
        return ListQuery::from($request)
            ->search('o.order_number', 'o.contact_name', 'b.awb', 'b.courier_name', 'o.ship_city')
            ->filter('b.partner', $request->enum('partner', Partners::NAMES));
    }

    /** @return array<string, int> */
    private static function statusCounts(Request $request): array
    {
        $conditions = BookingRows::GROUPS;
        foreach (BookingRows::STATUSES as $status) {
            $conditions[$status] = "b.status = '$status'";
        }
        $columns = 'COUNT(*) AS `all`';
        foreach ($conditions as $name => $condition) {
            $columns .= ", COALESCE(SUM($condition), 0) AS `$name`";
        }
        // A request without page numbers: the counts are one row, whatever page of the list is open.
        $all = new Request('GET', $request->path, ['q' => $request->query('q'), 'partner' => $request->query('partner')]);
        return array_map('intval', self::filtered($all)->rows($columns, BookingRows::FROM)[0]);
    }
}
