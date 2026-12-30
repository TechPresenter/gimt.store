<?php
declare(strict_types=1);

/**
 * A small Shadowfax for "php -S": writes down every request, keeps orders and unused numbers in a file, and answers with
 * the documented shapes, also the odd ones: most refusals come with HTTP 200. The .mode file makes something go wrong.
 */
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$headers = array_change_key_case(getallheaders());
$body = json_decode((string) file_get_contents('php://input'), true);
$log = getenv('STUB_LOG');
file_put_contents($log, json_encode(['method' => $_SERVER['REQUEST_METHOD'], 'path' => $path, 'query' => $_GET, 'headers' => $headers, 'body' => $body]) . "\n", FILE_APPEND);
$mode = trim((string) @file_get_contents("$log.mode"));
$state = json_decode((string) @file_get_contents("$log.state"), true) ?? ['orders' => [], 'unused' => [], 'next' => 10000001];

/** Tiers by PIN code. "Large" and "Slotted" belong to services the shop does not use. */
const PLACES = [
    '110001' => ['Regular', 'Marketplace', 'RTS', 'Large'],
    '560008' => ['Regular', 'marketplace', 'RTS', 'Surface', 'Surface_Mkt', 'Surface_RTS'],
    '400001' => ['Regular', 'RTS'],          // delivered to, but not collected from
    '122001' => ['Marketplace', 'Slotted'],  // collected from, but nothing is brought back
    '744101' => ['Regular'],                 // no rate for it
    '781001' => ['SURFACE'],
];
const TIERS = ['customer_delivery' => ['regular', 'surface', 'large', 'slotted'], 'seller_pickup' => ['marketplace', 'surface_mkt'], 'seller_delivery' => ['rts', 'surface_rts']];
const BEFORE_PICKUP = ['new', 'assigned_for_seller_pickup', 'ofp', 'seller_not_contactable', 'pickup_not_attempted', 'pickup_on_hold', 'cid', 'nc', 'na', 'on_hold'];
const OVER = ['delivered', 'rts_d', 'rto_d', 'lost', 'cancelled_by_customer'];

$serves = static fn (string $pincode, string $service): array => array_values(array_filter(PLACES[$pincode] ?? [], static fn (string $tier): bool => in_array(strtolower($tier), TIERS[$service], true)));
$failure = static fn (string|array $errors, int $status = 200, array $more = []): array => [$status, ['message' => 'Failure', 'errors' => $errors] + $more];
/** An order as booking and tracking show it. */
$shown = static fn (array $order): array => array_diff_key($order, ['tracking_details' => 1]);

/** What the documentation demands of a new order; null = nothing is wrong. */
$fault = static function (?array $order) use ($serves): string|array|null {
    ['order_details' => $details, 'customer_details' => $customer, 'pickup_details' => $pickup, 'return_details' => $return, 'product_details' => $products] = (array) $order + array_fill_keys(['order_details', 'customer_details', 'pickup_details', 'return_details', 'product_details'], []);
    $isNumber = static fn (mixed $value): bool => is_int($value) || is_float($value);
    foreach (['customer' => [$customer, 14], 'pickup' => [$pickup, 13], 'return' => [$return, 13]] as $who => [$person, $digits]) {
        if (!is_int($person['pincode'] ?? null) || $person['pincode'] < 100000 || $person['pincode'] > 999999) {
            return ["{$who}_details" => ['pincode' => ['A valid integer is required.']]];
        }
        if (!is_string($person['contact'] ?? null) || preg_match("/^[0-9+]{10,$digits}$/", $person['contact']) !== 1) {
            return ["{$who}_details" => ['contact' => ['Enter a valid contact number.']]];
        }
        if (($person['name'] ?? '') === '' || mb_strlen($person['name']) > 100 || ($person['address_line_1'] ?? '') === '' || mb_strlen($person['city'] ?? '') > 50) {
            return ["Name, address or city of $who is not valid"];
        }
    }
    return match (true) {
        ($details['client_order_id'] ?? '') === '' || mb_strlen($details['client_order_id']) > 100 => 'Client Order Id is Required',
        !in_array($details['payment_mode'] ?? null, ['prepaid', 'cod'], true) => 'Payment Mode is Required',
        !$isNumber($details['cod_amount'] ?? null) || ($details['payment_mode'] === 'cod') !== ($details['cod_amount'] > 0) => 'COD amount is not valid for this payment mode',
        !$isNumber($details['product_value'] ?? null) => 'Product Value is Required',
        $details['product_value'] >= 50000 => 'E-Way Bill is mandatory for orders with value >= Rs. 50,000',
        isset($details['actual_weight']) && !$isNumber($details['actual_weight']) => 'Actual Weight is not valid',
        isset($details['order_service']) && !in_array($details['order_service'], ['Regular', 'Surface'], true) => 'Order Service is not valid',
        ($pickup['pickup_type'] ?? '') !== 'seller' || ($return['return_type'] ?? '') !== 'seller' => 'Pickup type or return type is not valid',
        $products === [] || array_filter($products, static fn (array $p): bool => ($p['sku_name'] ?? '') === '' || ($p['sku_id'] ?? '') === '' || !$isNumber($p['price'] ?? null)) !== [] => 'Product Details are Required',
        $serves((string) $pickup['pincode'], 'seller_pickup') === [] => "Invalid Pickup Pincode. Pickup pincode {$pickup['pincode']} is not serviceable",
        $serves((string) $customer['pincode'], 'customer_delivery') === [] => "Invalid Drop Pincode. Drop pincode {$customer['pincode']} is not serviceable",
        default => null,
    };
};

$create = static function () use ($body, $mode, $fault, $failure, $shown, &$state): array {
    if ($mode === 'wallet') {
        return $failure('Insufficient wallet balance to hold the order amount', 400);
    }
    if ($mode === 'kyc') {
        return $failure("You've reached the order limit for accounts with pending business KYC."); // the words of their panel; those of the API are not documented
    }
    if (($errors = $fault($body)) !== null) {
        return $failure($errors);
    }
    $reference = $body['order_details']['client_order_id'];
    $awb = $body['order_details']['awb_number'] ?? 'SF' . $state['next']++;
    foreach ($state['orders'] as $order) {
        if ($order['client_order_id'] === $reference) {
            return $failure("Order for COID : $reference is already created with AWB : {$order['awb_number']}", more: ['COID' => $reference, 'AWB' => $order['awb_number']]);
        }
    }
    if (isset($state['orders'][$awb])) {
        return $failure("AWB $awb is already in use"); // the real words are not documented
    }
    $state['unused'] = array_values(array_diff($state['unused'], [$awb]));
    $state['orders'][$awb] = [
        'id' => 123456, 'client_name' => 'GIMT', 'client_order_id' => $reference, 'awb_number' => $awb, 'product_value' => $body['order_details']['product_value'], 'cod_amount' => $body['order_details']['cod_amount'],
        'payment_mode' => $body['order_details']['payment_mode'], 'order_date' => '2026-12-30', 'promised_delivery_date' => '2027-01-02T18:30:00Z', 'status' => 'new', 'status_display' => 'New',
        'tracking_details' => [['created' => '2026-12-30T04:30:00Z', 'location' => '', 'status_id' => 'new', 'status' => 'New', 'remarks' => '', 'awb_number' => $awb]],
    ];
    return [200, ['message' => 'Success', 'data' => $shown($state['orders'][$awb]), 'errors' => null]];
};

$numbers = static function () use ($body, &$state): array {
    $count = $body['count'] ?? 10;
    if (!is_int($count) || $count < 1) {
        return [400, ['message' => 'count must be a positive integer']];
    }
    while (count($state['unused']) < $count) {
        $state['unused'][] = 'SF' . $state['next']++;
    }
    return [200, ['message' => 'Success', 'awb_numbers' => array_slice($state['unused'], 0, $count)]]; // unused ones come again
};

$rate = static function () use ($body, $headers, $mode): array {
    foreach (['origin_pincode', 'destination_pincode'] as $field) {
        if (!is_int($body[$field] ?? null) || !isset(PLACES[$body[$field]])) {
            return [400, ['message' => "$field: Invalid Pincode " . ($body[$field] ?? '')]];
        }
    }
    $kilograms = $body['weight'] ?? 1;
    $rupees = $kilograms <= 2 ? 69 : ($kilograms <= 5 ? 139 : 189 + 39 * max(0, ceil($kilograms - 10)));
    return match (true) {
        str_ends_with($headers['authorization'], 'postpaid') => [400, ['message' => 'Failure', 'errors' => 'Not available for this client']], // not documented
        $mode === 'no rates' => [503, ['message' => 'Unable to fetch rates. Please try again.']],
        $body['destination_pincode'] === 744101 => [200, ['message' => 'Rate not available for this origin and destination', 'zone' => null, 'shipping_rate' => null, 'gst' => null]],
        default => [200, ['message' => 'Success', 'zone' => 'E', 'shipping_rate' => sprintf('%.2F', $rupees), 'gst' => sprintf('%.2F', $rupees * 0.18)]],
    };
};

$label = static function () use ($body, &$state): array {
    $order = $state['orders'][$body['awb_number'] ?? ''] ?? null;
    return match (true) {
        $order === null || ($body['file_type'] ?? '') !== 'pdf' => [400, ['message' => 'Invalid AWB Number']],
        !in_array($order['status'], BEFORE_PICKUP, true) => [400, ['message' => 'Label can not be requested if order is picked/cancelled']],
        default => [200, ['message' => 'Success', 'data' => ['label_url' => "https://storage.googleapis.com/example-labels/{$order['awb_number']}_label.pdf"]]],
    };
};

$cancel = static function () use ($body, &$state): array {
    $say = static fn (int $code, string $words): array => [$code, ['responseMsg' => $words, 'responseCode' => $code]];
    $id = $body['request_id'] ?? '';
    $status = $state['orders'][$id]['status'] ?? null;
    if ($id === '' || $status === null || in_array($status, OVER, true)) {
        return $say(400, $id === '' ? 'request_id is required' : ($status === null ? 'Please enter a valid AWB Number' : 'Order is in terminal status and cannot be cancelled'));
    }
    $state['orders'][$id]['status'] = 'cancelled_by_customer';
    return $say(200, in_array($status, BEFORE_PICKUP, true) ? 'Pickup request is cancelled successfully' : 'Request has been marked as cancelled');
};

$served = static function () use ($serves): array {
    if (!isset(TIERS[$_GET['service'] ?? ''])) {
        return [400, ['message' => 'Failure', 'errors' => ['service' => ['This is not a valid service.']]]];
    }
    $list = [];
    foreach (explode(',', $_GET['pincodes'] ?? '') as $pincode) {
        $tiers = $serves($pincode, $_GET['service']);
        if ($tiers !== []) {
            $list[] = ['code' => (int) $pincode, 'services' => $tiers];
        }
    }
    return [200, $list];
};

$track = static function (string $awb) use (&$state, $shown): array {
    $order = $state['orders'][$awb] ?? null;
    return $order === null ? [400, ['message' => 'Invalid AWB Number']] : [200, ['message' => 'Success', 'order_details' => $shown($order), 'tracking_details' => $order['tracking_details']]];
};

$trackMany = static fn (): array => count($body['awb_numbers']) > 50
    ? [400, ['message' => 'Number of AWBs exceeded. Max count allowed is 50']]
    : [200, ['message' => 'Success', 'data' => array_values(array_intersect_key($state['orders'], array_flip($body['awb_numbers'])))]]; // unknown ones are left out without a word

$token = $headers['authorization'] ?? '';
$refused = static fn (string $words): array => [401, ['status' => 'FAILED', 'errorCode' => $words, 'message' => $words]];
$isBooking = $path === '/api/v3/clients/orders/';
[$status, $answer] = match (true) {
    $token === '' => $refused('Authentication credentials not provided'),
    !str_starts_with($token, 'Token good-') => $refused('Invalid token.'),
    str_ends_with($token, 'inactive') => $failure('Your account is not activated yet. Please contact support.', 403),
    $mode === 'busy' => [429, ['responseMsg' => 'Request Blocked Temporarily', 'responseCode' => 429]],
    $mode === 'down', $mode === 'booking down' && $isBooking => [503, ['message' => 'Service unavailable']],
    $mode === 'echo' => $failure(['order_details' => ['client_order_id' => ["<b>Not</b> valid\n for $token"]], 'customer_details' => ['pincode' => ['Invalid Pincode 12345']]]),
    default => match ("{$_SERVER['REQUEST_METHOD']} $path") {
        'GET /api/v1/clients/serviceability/' => $served(),
        'POST /api/v1/clients/rate_calculator/' => $rate(),
        'POST /api/v3/clients/generate_marketplace_awb/' => $numbers(),
        'POST /api/v3/clients/orders/' => $create(),
        'POST /api/client/generate_label/' => $label(),
        'POST /api/v3/clients/orders/cancel/' => $cancel(),
        'POST /api/v4/clients/bulk_track/' => $trackMany(),
        default => preg_match('#^/api/v4/clients/orders/(\w+)/track/$#', $path, $m) === 1 ? $track($m[1]) : [404, ['message' => 'Not found']],
    },
};
if ($isBooking && $mode === 'no number') {
    $answer['data']['awb_number'] = null;
}
if ($isBooking && $mode === 'twice') {
    [$status, $answer] = $create(); // something between the shop and Shadowfax sent the request again
}
file_put_contents("$log.state", json_encode($state));
http_response_code($status);
header('Content-Type: application/json');
if (($isBooking && $mode === 'line cut') || ($mode === 'cancel cut' && str_ends_with($path, '/cancel/'))) {
    header('Content-Length: 500'); // it is done, but the answer never arrives
}
echo $isBooking && $mode === 'page' ? '<html>Bad gateway</html>' : json_encode($answer);
