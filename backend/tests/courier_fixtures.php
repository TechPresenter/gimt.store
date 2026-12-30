<?php
declare(strict_types=1);

require_once __DIR__ . '/integrations_fixtures.php';

use Gimt\Core\Db;
use Gimt\Courier\CourierException;
use Gimt\Courier\Parcel;
use Gimt\Courier\Partner;
use Gimt\Courier\Partners;
use Gimt\Courier\State;
use Gimt\Courier\Tracking;
use Gimt\Support\Integrations;
use Gimt\Support\Settings;

/** A shipping partner that does what a test tells it. An exception in place of an answer is thrown. */
final class FakePartner implements Partner
{
    /** @var list<string> what it was asked, in order */
    public array $calls = [];
    /** @var list<Parcel> */
    public array $parcels = [];
    /** @var array<string, Tracking> */
    public array $news = [];
    public ?CourierException $silence = null;
    public ?CourierException $refusal = null;
    /** Runs in the middle of a booking, after the AWB is saved. */
    public ?Closure $midway = null;
    public bool|CourierException $isKnown = true;
    public string|Throwable|null $pickup = null;
    public string|CourierException|null $label = null;
    public array|CourierException $cancelled = ['is_done' => true, 'note' => null];
    public array $rates = [
        ['courier_id' => '10', 'courier_name' => 'Delhivery Surface', 'price' => 6250, 'days' => 4, 'note' => null],
        ['courier_id' => '20', 'courier_name' => 'Blue Dart', 'price' => 11800, 'days' => 2, 'note' => 'Fast'],
    ];
    public array $places = [['id' => 'Noida', 'name' => 'Noida', 'address' => 'Sector 62', 'pincode' => '201309', 'is_default' => true]];
    public bool $isTest = false;

    public function check(): array
    {
        $this->calls[] = 'check';
        return $this->silence === null ? ['ok' => true, 'message' => 'It works.'] : ['ok' => false, 'message' => $this->silence->getMessage()];
    }

    public function pickups(): array
    {
        $this->calls[] = 'pickups';
        return $this->silence === null ? $this->places : throw $this->silence;
    }

    public function rates(Parcel $parcel): array
    {
        $this->calls[] = 'rates';
        return $this->silence === null ? $this->rates : throw $this->silence;
    }

    public function book(Parcel $parcel, ?string $courierId, Closure $save): void
    {
        $this->calls[] = 'book';
        $this->parcels[] = $parcel;
        if ($this->refusal !== null) {
            throw $this->refusal;
        }
        $save(['partner_order_id' => '77', 'awb' => "AWB-$parcel->reference"]);
        if ($this->midway !== null) {
            ($this->midway)();
        }
    }

    public function recover(array $booking, Closure $save): bool
    {
        $this->calls[] = 'recover';
        if ($this->isKnown instanceof CourierException) {
            throw $this->isKnown;
        }
        $save(['awb' => $this->isKnown ? "AWB-{$booking['reference']}" : null]);
        return $this->isKnown;
    }

    public function requestPickup(array $booking, ?string $date, Closure $save): ?string
    {
        $this->calls[] = 'pickup ' . ($date ?? 'soon');
        if ($this->pickup instanceof Throwable) {
            throw $this->pickup;
        }
        $save(['pickup_at' => ($date ?? date('Y-m-d')) . ' 15:00:00']);
        return $this->pickup;
    }

    public function labelUrl(array $booking): ?string
    {
        $this->calls[] = 'label';
        return $this->label instanceof CourierException ? throw $this->label : $this->label;
    }

    public function isLabelHost(string $host): bool
    {
        return $host === '127.0.0.1';
    }

    public function cancel(array $booking): array
    {
        $this->calls[] = 'cancel';
        return is_array($this->cancelled) ? $this->cancelled : throw $this->cancelled;
    }

    public function track(array $awbs): array
    {
        $this->calls[] = 'track ' . count($awbs);
        return $this->silence === null ? array_intersect_key($this->news, array_flip($awbs)) : throw $this->silence;
    }

    public function awbOf(array $payload): ?string
    {
        return is_string($payload['awb'] ?? null) ? $payload['awb'] : null;
    }

    public function trackingUrl(string $awb): ?string
    {
        return "https://track.test/$awb";
    }

    public function isTest(): bool
    {
        return $this->isTest;
    }

    /** What track() says about a parcel from now on. @param list<array{0: string, 1: State}> $events time and state */
    public function tells(string $awb, ?State $state, string $text = 'Scan', ?string $warning = null, array $events = []): void
    {
        $this->news[$awb] = new Tracking($state, 'C1', $text, $warning, '2027-01-05', null, array_map(
            static fn (array $event): array => ['code' => $event[1]->value, 'text' => $text, 'location' => 'Delhi', 'at' => $event[0], 'state' => $event[1]],
            $events,
        ));
    }
}

/** A partner with stored keys and a pickup address, played by a FakePartner. */
function fakePartner(string $name = 'shiprocket', array $config = [], bool $isActive = true): FakePartner
{
    $partner = new FakePartner();
    Partners::use($name, $partner);
    $account = Partners::hasPickups($name) ? ['email' => 'api@shop.test', 'pickup_id' => 'Noida', 'pickup_name' => 'Noida', 'pickup_pincode' => '201309'] : [];
    Integrations::save($name, $config + $account + ['mode' => 'live'], ['secret' => 'partner-secret-0123456789', 'webhook_token' => str_repeat('ab12', 10)], $isActive);
    return $partner;
}

/** Shop address a courier can find. */
function dispatchFrom(string $pincode = '201309'): void
{
    Settings::update(['dispatch' => ['name' => 'GIMT', 'phone' => '9876543210', 'line1' => 'Level 3', 'line2' => 'Sector 62', 'city' => 'Noida', 'state' => 'Uttar Pradesh', 'pincode' => $pincode]]);
}

/** An order with two books of 100 rupees, its payment and its stock taken. @return array{int, int} order, product */
function parcelOrder(array $values = [], bool $isPaid = false): array
{
    static $buyer = null;
    $buyer ??= Db::insert('users', ['name' => 'Asha Buyer', 'email' => 'asha@couriers.test', 'phone' => '9876543210', 'password_hash' => '!']);
    $product = makeProduct(['stock_qty' => 8, 'price' => '100.00', 'weight_grams' => 400]);
    $id = makeOrder($buyer, [[$product, '100.00', 2, '18', '4901', '60.00', '0']], $values + ['status' => 'processing'] + ($isPaid ? ['payment_method' => 'cashfree', 'payment_status' => 'paid'] : []), '40');
    Db::insert('payments', ['order_id' => $id, 'gateway' => $isPaid ? 'simulator' : 'cod', 'gateway_order_id' => "PARCEL-$id", 'amount' => '240.00', 'status' => $isPaid ? 'success' : 'pending']);
    return [$id, $product];
}

function bookingOf(int $orderId): array
{
    return Db::one('SELECT * FROM courier_bookings WHERE order_id = ? ORDER BY id DESC LIMIT 1', [$orderId]);
}

/** The open booking of an order is asked about by the next Following::run(). */
function makeDue(int $orderId): void
{
    Db::update('courier_bookings', ['next_check_at' => date('Y-m-d H:i:s'), 'checked_at' => null], ['open_order_id' => $orderId]);
}

const BOX = ['weight_grams' => 850, 'length_cm' => 25, 'breadth_cm' => 20, 'height_cm' => 5];
