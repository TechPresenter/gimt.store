<?php
declare(strict_types=1);

namespace Gimt\Courier;

use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\Later;
use Gimt\Core\Logger;
use Gimt\Store\Checkout\OrderService;
use Gimt\Store\Orders\Shipments;
use Gimt\Support\Notifier;
use Throwable;

/**
 * Follows booked parcels: asks the partners what has happened and moves shipments and orders with it. Cron does it, the
 * button "Ask again" and, as a hint only, a message of the partner. Everything also works when no message ever comes.
 */
final class Following
{
    private const HOUR = 3600;
    private const AFTER_ERROR = 1800;
    /** After trouble with the account. */
    private const LATER = 6 * self::HOUR;
    /** What became of a booking without an answer is asked after 1 minute, and then after these times. */
    private const RECOVER_AFTER = [300, 900, self::HOUR];
    /** A message or a click asks again only after this time. */
    private const PAUSE = 20;
    private const PAUSE_UNCLEAR = 30;
    private const GIVE_UP_DAYS = 60;
    /** Status of the shipment for each state. Picked up = "shipped", which it is already. */
    private const SHIPMENT = [
        'in_transit' => 'in_transit', 'out_for_delivery' => 'out_for_delivery', 'delivered' => 'delivered',
        'failed' => 'failed', 'coming_back' => 'failed', 'returned' => 'returned', 'lost' => 'failed',
    ];
    /** With these the parcel is on its way to the customer, who gets the tracking number now if not before. */
    private const TO_CUSTOMER = [State::PickedUp, State::InTransit, State::OutForDelivery, State::Delivered, State::Failed];

    // ── Who asks ────────────────────────────────────────────

    /** Cron: everything that is due, for so many seconds at most. @return int parcels asked about */
    public static function run(int $seconds): int
    {
        $until = time() + $seconds;
        self::giveUp();
        $asked = 0;
        while (time() < $until && ($first = self::due(1)[0] ?? null) !== null) {
            try {
                if (in_array($first['status'], Bookings::ASKED, true)) {
                    $asked++;
                    self::recover($first);
                } else {
                    $bookings = self::due(Partner::MAX_TRACKED, " AND partner = ? AND status NOT IN ('booking', 'unclear')", [$first['partner']]);
                    $asked += count($bookings);
                    self::track($bookings);
                }
            } catch (CourierException) {
                // The time of the next question is set. The other partners are asked all the same.
            } catch (Throwable $e) {
                Logger::exception($e, ['booking' => $first['id']]);
            }
        }
        return $asked;
    }

    /** The button "Ask again". @throws ApiException conflict when the partner does not answer */
    public static function refresh(int $id): void
    {
        $booking = Bookings::find($id);
        if ($booking['closed_at'] !== null) {
            return;
        }
        $isUnclear = in_array($booking['status'], Bookings::ASKED, true);
        $since = time() - strtotime($booking['checked_at'] ?? $booking['created_at']);
        if ($isUnclear && $since < ($booking['status'] === 'booking' ? Bookings::BOOKING_SECONDS : self::PAUSE_UNCLEAR)) {
            throw ApiException::conflict(Partners::label($booking['partner']) . ' needs a moment. Please ask again in a minute.');
        }
        if ($isUnclear) {
            Bookings::ask(static fn () => self::recover($booking));
        } elseif ($booking['checked_at'] === null || $since >= self::PAUSE) {
            Bookings::ask(static fn () => self::track([$booking]));
        }
    }

    /** A partner says that something has happened to a parcel: it is asked at once, or by the next cron run. */
    public static function news(string $partner, string $awb): void
    {
        $booking = Db::one("SELECT * FROM courier_bookings WHERE partner = ? AND awb = ? AND closed_at IS NULL AND status NOT IN ('booking', 'unclear')", [$partner, $awb]);
        if ($booking === null) {
            return;
        }
        Db::update('courier_bookings', ['next_check_at' => date('Y-m-d H:i:s')], ['id' => $booking['id']]);
        if ($booking['checked_at'] === null || strtotime($booking['checked_at']) <= time() - self::PAUSE) {
            Later::add(static function () use ($booking): void {
                try {
                    self::track([$booking]);
                } catch (CourierException) {
                    // cron asks again
                }
            });
        }
    }

    // ── Asking ──────────────────────────────────────────────

    /** Bookings whose time has come, the longest waiting first. Asking gives each a new time, so none comes twice. */
    private static function due(int $limit, string $which = '', array $params = []): array
    {
        return Db::all("SELECT * FROM courier_bookings WHERE next_check_at <= NOW() AND closed_at IS NULL$which ORDER BY next_check_at, id LIMIT $limit", $params);
    }

    /** @throws CourierException */
    private static function recover(array $booking): void
    {
        self::claim([$booking]);
        try {
            Bookings::recover($booking);
        } catch (CourierException $e) {
            self::postpone([$booking], $e);
            throw $e;
        }
    }

    /** @param non-empty-list<array> $bookings of one partner, at most Partner::MAX_TRACKED @throws CourierException */
    private static function track(array $bookings): void
    {
        self::claim($bookings);
        try {
            $found = Partners::get($bookings[0]['partner'])->track(array_column($bookings, 'awb'));
        } catch (CourierException $e) {
            self::postpone($bookings, $e);
            throw $e;
        }
        foreach ($bookings as $booking) {
            try {
                self::apply($booking['id'], $found[$booking['awb']] ?? new Tracking(null, '', ''));
                self::after(Bookings::find($booking['id']));
            } catch (Throwable $e) { // one parcel does not stop the others
                Logger::exception($e, ['booking' => $booking['id']]);
            }
        }
    }

    /** Nobody else asks about the same parcels while an answer is on its way, and a crash does not stop the asking. */
    private static function claim(array $bookings): void
    {
        Db::exec('UPDATE courier_bookings SET checked_at = NOW(), next_check_at = NOW() + INTERVAL ? SECOND WHERE closed_at IS NULL AND id IN (' . Db::in($bookings) . ')', [self::AFTER_ERROR, ...array_column($bookings, 'id')]);
    }

    private static function postpone(array $bookings, CourierException $e): void
    {
        foreach ($bookings as $booking) {
            $seconds = match (true) {
                in_array($booking['status'], Bookings::ASKED, true) => self::RECOVER_AFTER[$booking['failures']] ?? self::LATER,
                $e->kind === 'account' => self::LATER,
                default => max(self::AFTER_ERROR, $e->retryAfter ?? 0),
            };
            Db::exec('UPDATE courier_bookings SET failures = LEAST(failures + 1, 200), next_check_at = NOW() + INTERVAL ? SECOND WHERE id = ? AND closed_at IS NULL', [$seconds, $booking['id']]);
        }
        if ($e->kind === 'account') {
            $label = Partners::label($bookings[0]['partner']);
            Notifier::daily('order', "The shop cannot follow its parcels with $label", $e->getMessage(), '/admin/shipping/partners');
        }
    }

    // ── What an answer means ────────────────────────────────

    private static function apply(int $id, Tracking $tracking): void
    {
        Bookings::locked($id, static function (array $order, array $booking) use ($tracking): void {
            if ($booking['closed_at'] !== null || in_array($booking['status'], Bookings::ASKED, true)) {
                return;
            }
            $isNewAttempt = self::remember($booking['id'], $tracking->events) && $booking['status'] === 'failed' && $tracking->state === State::Failed;
            $state = self::step($booking['status'], $tracking->state);
            $isLateCancel = $state === null && $tracking->state === State::Cancelled && $booking['status'] !== 'coming_back';
            $text = Bookings::cut($tracking->text, 300);
            $label = Partners::label($booking['partner']);
            $changes = [
                'last_text' => $text ?? $booking['last_text'],
                'eta' => $tracking->eta ?? $booking['eta'],
                'tracking_url' => $booking['tracking_url'] ?? (strlen($tracking->trackingUrl ?? '') > 300 ? null : $tracking->trackingUrl),
                'failures' => 0,
                'problem' => Bookings::cut(match (true) {
                    $isLateCancel => "$label calls this parcel cancelled, although the courier has it. Please ask $label.",
                    $tracking->warning !== null => $tracking->warning,
                    // A note about the pickup stays until the parcel is collected; on the way each news replaces the one before.
                    $state !== null || (!in_array($booking['status'], ['booked', 'cancelling'], true) && $text !== null && $text !== $booking['last_text']) => null,
                    default => $booking['problem'],
                }),
                'next_check_at' => self::nextCheck($booking, $state),
            ];
            if ($state !== null) {
                $changes = ($state->isFinal() ? Bookings::end($state->value, $changes['problem']) : ['status' => $state->value]) + $changes;
            }
            Db::update('courier_bookings', $changes, ['id' => $booking['id']]);
            if (!Bookings::movesOrder($order, $booking)) {
                return;
            }
            $now = $changes + $booking;
            if ($state !== null) {
                self::moveOrder($order, $now, $state);
                self::tell($order, $now, $state, $booking['status']);
            } elseif ($isNewAttempt) {
                self::tell($order, $now, State::Failed, $booking['status']);
            } elseif ($isLateCancel && $changes['problem'] !== $booking['problem']) {
                self::notify($order, "The parcel of {$order['order_number']} is marked as cancelled", $changes['problem']);
            }
        });
    }

    /** The new state, or null when nothing changes. A parcel never goes back to "booked", and on its way back only the end counts. */
    private static function step(string $from, ?State $to): ?State
    {
        $isNews = $to !== null && $to->value !== $from && match ($from) {
            'booked', 'cancelling' => $to !== State::Booked,
            'coming_back' => in_array($to, [State::Returned, State::Delivered, State::Lost], true),
            default => $to->hasLeft() && $to !== State::PickedUp,
        };
        return $isNews ? $to : null;
    }

    private static function nextCheck(array $booking, ?State $state): string
    {
        $now = date('Y-m-d H:i:s');
        if ($booking['next_check_at'] !== null && $booking['next_check_at'] <= $now) {
            return $now; // a message came while the partner was asked: the answer may be older
        }
        return date('Y-m-d H:i:s', time() + (($state->value ?? $booking['status']) === 'out_for_delivery' ? self::HOUR : Bookings::NEXT_CHECK));
    }

    /**
     * Stores what the partner tells about the way of the parcel, once.
     *
     * @param list<array{code: string, text: string, location: string, at: string, state: ?State}> $events
     * @return bool is there an attempt to deliver that failed on a later day than the last one?
     */
    private static function remember(int $bookingId, array $events): bool
    {
        $known = array_flip(Db::column('SELECT event_key FROM courier_events WHERE booking_id = ?', [$bookingId]));
        $last = substr((string) Db::value("SELECT MAX(happened_at) FROM courier_events WHERE booking_id = ? AND state = 'failed'", [$bookingId]), 0, 10);
        $isLater = false;
        foreach ($events as $event) {
            $key = sha1("{$event['at']}|{$event['code']}|{$event['text']}");
            if (isset($known[$key])) {
                continue;
            }
            $known[$key] = true;
            Db::exec('INSERT IGNORE INTO courier_events (booking_id, event_key, code, text, location, state, happened_at) VALUES (?, ?, ?, ?, ?, ?, ?)', [
                $bookingId, $key, mb_substr($event['code'], 0, 40), mb_substr($event['text'], 0, 300), Bookings::cut($event['location'], 120), $event['state']?->value, $event['at'],
            ]);
            $isLater = $isLater || ($event['state'] === State::Failed && substr($event['at'], 0, 10) > $last);
        }
        return $isLater;
    }

    /** Shipment and order follow the parcel as if staff had entered it. An order that somebody has moved by hand stays where it is. */
    private static function moveOrder(array $order, array $booking, State $state): void
    {
        if ($state === State::Cancelled) {
            Bookings::takeBack($order, $booking, null);
            return;
        }
        if (in_array($state, self::TO_CUSTOMER, true) && Bookings::canShip($order, $booking)) {
            $booking['shipment_id'] = Bookings::ship($order, $booking, null);
            $order = OrderService::lock($order['id']);
        }
        $status = self::SHIPMENT[$state->value] ?? null;
        if ($status !== null && $booking['shipment_id'] !== null && Shipments::canChange($order)) {
            Shipments::move($order, $booking['shipment_id'], $status, null);
        }
    }

    // ── What staff have to know ─────────────────────────────

    /** @param array $before the order before the parcel moved it @param string $from status of the booking before */
    private static function tell(array $before, array $booking, State $state, string $from): void
    {
        $number = $before['order_number'];
        $label = Partners::label($booking['partner']);
        $words = "$label: " . rtrim($booking['last_text'] ?? 'no details', '. ') . '.';
        $status = str_replace('_', ' ', Db::value('SELECT status FROM orders WHERE id = ?', [$before['id']]));
        $wasCancelled = $before['status'] === 'cancelled';
        $isLeaving = in_array($from, ['booked', 'cancelling'], true);
        [$title, $text] = match (true) {
            $state === State::Cancelled => $from === 'cancelling' || $wasCancelled ? [null, null] : ["$label cancelled the parcel of $number", 'The order is packed. Book it again.'],
            $state === State::Returned => ["The parcel of $number came back", match (true) {
                $wasCancelled => 'The order was cancelled before.',
                $status === 'cancelled' => 'It was a cash order, so it is cancelled now and its stock is back.',
                $status === 'packed' => 'Send it again, or cancel the order and refund the customer.',
                default => "The order is $status. Please look at it.",
            }],
            $state === State::Lost => ["The parcel of $number is lost or damaged", "$words Ask $label about compensation, and the customer about a new parcel or a refund."],
            $state === State::ComingBack => ["$number is on its way back", "$words Nothing changes until it has arrived."],
            $wasCancelled && ($isLeaving || $state === State::Delivered) => ["The parcel of the cancelled order $number has left", "$words Ask $label to bring it back."],
            $state === State::Failed => ["$number could not be delivered", "$words The courier usually tries again."],
            $state === State::Delivered && $status !== 'delivered' => ["The parcel of $number was delivered", "The order is $status. Please look at it."],
            $from === 'cancelling' => ["The courier has collected the parcel of $number", "$label was asked to cancel it, but too late."],
            default => [null, null],
        };
        $title === null || self::notify($before, $title, $text);
    }

    private static function notify(array $order, string $title, string $text): void
    {
        Notifier::add('order', $title, $text, "/admin/orders/{$order['id']}");
    }

    // ── What is left to do ──────────────────────────────────

    /** Second tries for a parcel that is still in the shop: the label, and a cancelled order whose parcel could not be cancelled. */
    private static function after(array $booking): void
    {
        if ($booking['status'] !== 'booked') {
            return;
        }
        if (Db::value('SELECT status FROM orders WHERE id = ?', [$booking['order_id']]) === 'cancelled') {
            Bookings::withdraw($booking['order_id']);
        } elseif ($booking['label_file'] === null) {
            Labels::fetch($booking);
        }
    }

    /** Parcels without an end after a long time are not asked about any more. */
    private static function giveUp(): void
    {
        $old = Db::all('SELECT b.*, o.order_number FROM courier_bookings b JOIN orders o ON o.id = b.order_id WHERE b.next_check_at <= NOW() AND COALESCE(b.booked_at, b.created_at) < NOW() - INTERVAL ' . self::GIVE_UP_DAYS . ' DAY');
        foreach ($old as $booking) {
            $text = Partners::label($booking['partner']) . ' has not told the end of this parcel in ' . self::GIVE_UP_DAYS . ' days, so the shop no longer asks. Please ask there.';
            Db::update('courier_bookings', ['next_check_at' => null, 'problem' => $text], ['id' => $booking['id']]);
            Notifier::daily('order', "What happened to the parcel of {$booking['order_number']}?", $text, "/admin/orders/{$booking['order_id']}");
        }
    }
}
