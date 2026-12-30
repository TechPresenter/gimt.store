<?php
declare(strict_types=1);

/**
 * A small Shipway for "php -S": writes down every request, keeps the orders in a file, and answers with the documented
 * shapes and HTTP codes, also the odd ones: most refusals come with HTTP 200 and "yes" has many forms.
 * The .mode file holds words, separated by commas, for what goes wrong; the .tracks file holds tracking_details by AWB.
 * Where nobody knows the sentence of Shipway, the text here only has the words that others have seen in it.
 */
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$method = $_SERVER['REQUEST_METHOD'];
$auth = array_change_key_case(getallheaders())['authorization'] ?? '';
$body = json_decode((string) file_get_contents('php://input'), true);
$log = getenv('STUB_LOG');
file_put_contents($log, json_encode(['method' => $method, 'path' => $path, 'query' => $_GET, 'address' => $_SERVER['REQUEST_URI'], 'auth' => $auth, 'body' => $body]) . "\n", FILE_APPEND);
$modes = explode(',', trim((string) @file_get_contents("$log.mode")));
$is = static fn (string $mode): bool => in_array($mode, $modes, true);
$orders = json_decode((string) @file_get_contents("$log.orders"), true) ?? [];
$keep = static function (array $orders) use ($log): void {
    file_put_contents("$log.orders", json_encode($orders));
};

$say = static function (int $status, mixed $answer): never {
    http_response_code($status);
    header('Content-Type: application/json');
    exit(json_encode($answer, JSON_THROW_ON_ERROR));
};
/** The connection ends in the middle of the answer. */
$hangUp = static function (): never {
    header('Content-Length: 500');
    exit('{"succ');
};

/** The couriers of the account; the price list knows others, too. */
const CARRIERS = [
    ['id' => '3411', 'name' => 'Ecom Express', 'reverse_status' => true, 'ndr_status' => true, 'aggregator_carrier' => false, 'carrier_title' => 'Ecom main'],
    ['id' => '345', 'name' => 'Xpressbees', 'reverse_status' => true, 'ndr_status' => false, 'aggregator_carrier' => false, 'carrier_title' => 'Xpress own contract'],
    ['id' => '7377', 'name' => 'Shipway Bluedart Express', 'reverse_status' => false, 'ndr_status' => false, 'aggregator_carrier' => true, 'carrier_title' => 'Bluedart 0.5'],
    ['id' => '7449', 'name' => 'Shipway Delhivery', 'reverse_status' => true, 'ndr_status' => true, 'aggregator_carrier' => true, 'carrier_title' => 'Delhivery'],
];
const CASH_CARRIERS = ['3411', '7449'];
const WAREHOUSES = ['6430', '6431'];

if ($auth !== 'Basic ' . base64_encode('owner@example.com:LICENCE-KEY-1')) {
    $say(401, ['message' => 'Unauthorized', 'status' => 401]); // also for addresses that do not exist
}
match (true) {
    $is('down') => (static function (): never { http_response_code(503); exit('<html>Service unavailable</html>'); })(),
    $is('busy') => (static function () use ($say): never { header('Retry-After: 120'); $say(429, ['message' => 'Too many requests']); })(),
    $is('forbidden') => $say(403, ['message' => 'API access is switched off for LICENCE-KEY-1', 'status' => 403]),
    $is('broken') => exit('{"success":1,"message":[{"id"'),
    default => null,
};

/** What Shipway demands of a new order; null = nothing is wrong. */
$fault = static function (array $order): ?string {
    $missing = array_filter(['order_id', 'products', 'payment_type', 'shipping_country', 'shipping_phone', 'shipping_zipcode'], static fn (string $field): bool => ($order[$field] ?? '') === '' || $order[$field] === []);
    $faults = array_map(static fn (string $field): string => "Field $field is mandatory.", $missing);
    if (!in_array($order['payment_type'] ?? '', ['P', 'C'], true)) {
        $faults[] = 'payment_type should be C or P only.';
    }
    if (!ctype_digit($order['shipping_zipcode'] ?? '')) {
        $faults[] = 'shipping_zipcode should be numeric.';
    }
    foreach (['warehouse_id', 'return_warehouse_id'] as $field) {
        if (isset($order[$field]) && !in_array((string) $order[$field], WAREHOUSES, true)) {
            $faults[] = "$field not exists.";
        }
    }
    return $faults === [] ? null : implode(', ', $faults);
};
/** An order in the list of /getorders. */
$row = static fn (string $id, array $order): array => [
    'order_id' => $id, 'order_total' => $order['total'], 'payment_method' => $order['type'] === 'C' ? 'Cash on Delivery (COD)' : 'Pre Paid', 'status' => $order['status'],
] + ($order['awb'] === null ? ['name' => null, 'carrier_title' => null, 'tracking_number' => '', 'shipment_status' => '0'] : [
    'name' => $order['carrier']['name'], 'carrier_title' => $order['carrier']['carrier_title'], 'tracking_number' => $order['awb'], 'shipment_status' => 'SCH', 'shipment_status_name' => 'Shipment Booked',
]);

switch ("$method $path") {
    case 'GET /getwarehouses':
        $place = static fn (string $id, string $title, string $default, string $second): array => [
            'user_id' => null, 'warehouse_id' => $id, 'default' => $default, 'title' => $title, 'contact_person_name' => 'Test Name', 'email' => 'contact@example.com', 'phone' => '+91-9999999999',
            'address_1' => 'Spaze Tech Park', 'address_2' => $second, 'city' => 'Gurgaon', 'state' => 'HR', 'country' => 'IN', 'pincode' => '122001', 'status' => '0', 'assigned_users' => 0,
        ];
        $say(200, ['success' => 1, 'error' => '', 'message' => $is('no_warehouses') ? 'No warehouse found' : ['6430' => $place('6430', 'Main warehouse', '1', '10 Floor'), '6431' => $place('6431', 'Second <b>warehouse</b>', '0', '')]]);

    case 'GET /getcarrier':
        $say(200, ['success' => '1', 'error' => '', 'message' => $is('no_carriers') ? 'No carrier found' : CARRIERS]);

    case 'GET /pincodeserviceable':
        if (($_GET['pincode'] ?? '') === '797001') {
            $say(200, ['success' => 1, 'error' => '', 'message' => 'No Carrier found for pincode serviceability']);
        }
        $list = [];
        foreach (CARRIERS as $carrier) {
            foreach (in_array($carrier['id'], CASH_CARRIERS, true) ? ['C', 'P'] : ['P'] as $type) { // the filter is not reliable
                $list[] = ['carrier_id' => $carrier['id'], 'name' => $carrier['name'], 'carrier_title' => $carrier['carrier_title'], 'payment_type' => $type];
            }
        }
        $say(200, ['success' => 1, 'error' => '', 'message' => $list]);

    case 'GET /getshipwaycarrierrates':
        if ($is('no_prices')) {
            $say(200, ['success' => 'success', 'rate_card' => 'No rates found']);
        }
        if ($is('prices_fail')) {
            $say(200, ['success' => false, 'error' => 'Rate card is not active', 'message' => '']);
        }
        $card = static fn (int $id, string $name, int|float|string $price): array => ['carrier_id' => $id, 'courier_name' => $name, 'delivery_charge' => $price, 'rto_charge' => 50, 'charged_weight' => 0.5, 'zone' => 1];
        $say(200, ['success' => 'success', 'rate_card' => [
            $card(7377, 'Shipway Bluedart Express (0.5kg)', 82.5), $card(7449, 'Shipway Delhivery Surface (0.5kg)', '46.20'), $card(9001, 'Shipway Not Switched On (0.5kg)', 12), $card(3411, 'Ecom Express (0.5kg)', 61),
        ]]);

    case 'POST /v2orders':
        $problem = $fault((array) $body);
        if ($problem !== null) {
            $say(200, ['success' => false, 'message' => $problem]);
        }
        $id = $body['order_id'];
        if ($is('status_flag')) {
            $say(200, ['status' => false, 'message' => 'Carrier is not active for this account']);
        }
        if (isset($orders[$id]['awb'])) {
            $say(200, ['success' => false, 'message' => 'Order already exists']);
        }
        if ($is('lost')) {
            $hangUp();
        }
        $carrier = array_values(array_filter(CARRIERS, static fn (array $c): bool => $c['id'] === ($is('other_carrier') ? '3411' : (string) ($body['carrier_id'] ?? '7449'))))[0] ?? null;
        $why = match (true) { // the order is stored, but gets no number
            $is('wallet') => ['Insufficient shipping balance for carrier id ' . $carrier['id']],
            $is('unserved') => ["Delivery pincode is not serviceable ({$body['shipping_zipcode']})", 'LICENCE-KEY-1'],
            $is('in_progress') => 'AWB assignment is in progress, please have patience.',
            $is('no_reason') => true,
            $is('no_awb_response'), $is('stored') => '',
            default => null,
        };
        $awb = $why === null ? (string) (1333110020164 + count($orders)) : null;
        $orders[$id] = ['status' => $awb === null ? 'O' : 'A', 'awb' => $awb, 'type' => $body['payment_type'], 'total' => $body['order_total'], 'carrier' => $carrier];
        $keep($orders);
        $done = ['success' => true, 'message' => 'Order has been added successfully.'];
        $label = "https://app.shipway.com/shipping_labels/{$awb}_thermal.pdf";
        match (true) {
            $is('hang_up'), $is('stored') => $hangUp(),
            $is('late_error') => $say(500, ['message' => 'Internal server error', 'status' => 500]),
            $is('no_awb_response') => $say(201, $done),
            $is('text_with_awb') => $say(201, $done + ['awb_response' => $awb]),
            $is('text_with_error') => $say(201, $done + ['awb_response' => 'No courier could be assigned']),
            $is('empty_awb') => $say(201, $done + ['awb_response' => ['success' => true, 'message' => 'AWB No. assigned Successfully', 'AWB' => '']]),
            $why !== null => $say(201, $done + ['awb_response' => ['success' => false, 'error' => $why]]),
            default => $say(201, $done + ['awb_response' => ['success' => true, 'message' => 'AWB No. assigned Successfully', 'AWB' => $awb, 'carrier_id' => $carrier['id'], 'shipping_url' => $is('no_label') ? '' : $label]]),
        };

    case 'GET /getorders':
        $list = [];
        foreach ($orders as $id => $order) {
            if (str_starts_with((string) $id, $_GET['orderid'] ?? '')) { // finds more than asked for
                array_unshift($list, $row((string) $id, $order));
            }
        }
        $say(200, ['success' => 1, 'error' => '', 'message' => $list === [] ? 'No order found' : $list]);

    case 'POST /Createmanifest/':
        $id = $body['order_ids'][0];
        if (($orders[$id]['status'] ?? '') !== 'A') {
            $say(200, ['order ids' => $body['order_ids'], 'error' => true, 'success' => false, 'message' => 'Order ids not found']);
        }
        $orders[$id]['status'] = 'E';
        $keep($orders);
        $say(200, ['status' => true, 'message' => 'Manifest created successfully.', $is('old_manifest') ? 'manifest ids' : 'manifest_ids' => '5732701', 'error_response' => []]);

    case 'POST /createpickup/':
        $order = $orders[$body['order_ids'][0]] ?? null;
        $isWarehouse = in_array($body['warehouse_id'], WAREHOUSES, true) && in_array($body['return_warehouse_id'], WAREHOUSES, true);
        if (!$isWarehouse || !in_array($order['status'] ?? '', ['A', 'E'], true) || $order['type'] !== $body['payment_type'] || $order['carrier']['id'] !== $body['carrier_id'] || $is('no_pickup')) {
            $say(200, ['success' => '', 'error' => 1, 'message' => ($isWarehouse ? '' : 'warehouse Id does not exists, ') . 'Order Ids may be not match with payment type OR Order Ids may be not in (Processing or manifested) OR Order Ids may be not found OR Order Ids may not belong to carrier id']);
        }
        $say(200, ['success' => 1, 'error' => '', 'message' => 'Pickup has been generated']); // nobody has seen the real one

    case 'POST /Cancelorders/':
        $id = $body['order_ids'][0];
        $isNew = ($orders[$id]['status'] ?? '') === 'O' && !$is('stuck');
        if ($isNew) {
            $orders[$id]['status'] = 'X';
            $keep($orders);
        }
        $say(200, [['order_id' => $id, 'error' => !$isNew, 'success' => $isNew, 'message' => $isNew ? 'Order has marked cancelled successfully.' : 'Order is not found']]);

    case 'POST /Cancel/':
        $awb = $body['awb_number'][0];
        foreach ($orders as $id => $order) {
            if ($order['awb'] === $awb && in_array($order['status'], ['A', 'E'], true) && !$is('moving')) {
                $orders[$id] = ['status' => 'O', 'awb' => null] + $order;
                $keep($orders);
                $is('cancel_lost') && $hangUp();
                $say(200, ['error' => false, 'success' => true, 'message' => 'Selected orders have been unassigned for 1 out of 1 successfully..', 'invalid_tracking_numbers' => '', 'shipment_success_tracking_numbers' => $awb, 'shipment_failed_tracking_numbers' => '']);
            }
        }
        if ($is('half_cancel')) {
            $say(200, ['error' => false, 'success' => true, 'message' => 'Selected orders have been unassigned for 0 out of 1 successfully..', 'invalid_tracking_numbers' => '', 'shipment_success_tracking_numbers' => '', 'shipment_failed_tracking_numbers' => $awb]);
        }
        $say(201, ['error' => true, 'success' => false, 'message' => 'Please select processing, manifested orders to unassign them.', 'invalid_tracking_numbers' => $awb]);

    case 'GET /tracking':
        if (($_GET['awb_numbers'] ?? '') === '' || $is('not_tracked')) {
            $say(200, ['message' => 'awb_numbers is required']);
        }
        $tracks = json_decode((string) @file_get_contents("$log.tracks"), true) ?? [];
        $list = [];
        foreach (explode(',', $_GET['awb_numbers']) as $awb) {
            $list[] = ['awb' => ctype_digit($awb) ? ltrim($awb, '0') : $awb] + (isset($tracks[$awb]) ? ['tracking_details' => $tracks[$awb]] : ['error' => 'AWB not found']);
        }
        header('Content-Type: application/json');
        exit(preg_replace('/"awb":"(\d+)"/', '"awb":$1', json_encode($list))); // AWBs of digits come back as numbers

    default:
        $say(401, ['message' => 'Unauthorized', 'status' => 401]);
}
