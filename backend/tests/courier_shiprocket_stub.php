<?php
declare(strict_types=1);

/**
 * A small Shiprocket for "php -S": writes down every request, remembers its orders and answers with the documented shapes,
 * failures inside HTTP 200 included. The file .mode next to the log chooses what goes wrong: {"assign": "wallet"}.
 */
$log = getenv('STUB_LOG');
$method = $_SERVER['REQUEST_METHOD'];
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$body = json_decode((string) file_get_contents('php://input'), true);
$token = getallheaders()['Authorization'] ?? '';
file_put_contents($log, json_encode(['call' => "$method $path", 'query' => $_GET, 'auth' => $token, 'body' => $body]) . "\n", FILE_APPEND);

$modes = json_decode((string) @file_get_contents("$log.mode"), true) ?? [];
$mode = static fn (string $step): mixed => $modes[$step] ?? '';
$state = json_decode((string) @file_get_contents("$log.state"), true) ?? ['logins' => 0, 'failures' => 0, 'user' => '', 'orders' => []];

$say = static function (int $status, array|object|string $answer, array $headers = []) use (&$state, $log): never {
    file_put_contents("$log.state", json_encode($state));
    http_response_code($status);
    header('Content-Type: ' . (is_string($answer) ? 'text/html' : 'application/json'));
    array_map(header(...), $headers);
    exit(is_string($answer) ? $answer : json_encode($answer));
};
/** The work is done, but the connection breaks before the answer has arrived. */
$breakOff = static fn (): never => $say(200, '{', ['Content-Length: 500']);
$refuse = static fn (string $message, int $status = 400): never => $say($status, ['message' => $message, 'status_code' => $status]);
$invalid = static fn (array $errors): never => $say(422, ['message' => 'Oops! Invalid Data.', 'errors' => $errors, 'status_code' => 422]);

if ($path === '/auth/login') {
    match (true) {
        $mode('login') === 'busy' => $say(429, ''),
        !str_contains($body['email'], '@') => $say(422, ['message' => 'Error in input', 'errors' => ['email' => ['The email must be a valid email address.']], 'status_code' => 422]),
        $state['failures'] >= 3 => $refuse('Too many failed login attempts. Please try after half an hour.'),
        $body['password'] === 'inactive' => $refuse('Inactive User'),
        str_starts_with($body['password'], 'wrong') => (static function () use (&$state, $refuse): never {
            $state['failures']++;
            $refuse('Invalid email and password combination');
        })(),
        default => null,
    };
    $state['logins']++;
    $state['user'] = $body['password'];
    $say(200, ['id' => 1234567, 'first_name' => 'Asha', 'email' => $body['email'], 'company_id' => 123456, 'token' => "eyJhbGciOiJIUzI1NiJ9.token-{$state['logins']}"]);
}
if ($token !== "Bearer eyJhbGciOiJIUzI1NiJ9.token-{$state['logins']}" || $state['logins'] <= (int) $mode('revoked')) {
    $refuse('Token has expired', 401);
}
if ($state['user'] === 'limited' && preg_match('~^/(courier/(?!serviceability)|settings)~', $path)) {
    $refuse('Unauthorized. You do not have permission for this action.', 403);
}
match ($mode('all')) {
    'busy' => $say(429, '', ['Retry-After: 45']),
    'down' => $say(503, '<html>Service unavailable</html>'),
    'unpaid' => $refuse('Sorry! You will not be able to ship your orders due to non payment of SaaS invoice.'),
    default => null,
};

/** Key of the order that has this value in this field, or null. */
$find = static fn (string $field, mixed $value): ?string => array_keys(array_filter($state['orders'], static fn (array $order): bool => $order[$field] === $value))[0] ?? null;
$giveAwb = static function (string $key, int $courier) use (&$state): array {
    $state['orders'][$key] = ['awb' => '32105570' . $state['orders'][$key]['shipment'] % 10000, 'courier' => $courier, 'shipment_status' => 1] + $state['orders'][$key];
    return $state['orders'][$key];
};
$name = static fn (?int $courier): ?string => $courier === null ? null : ([43 => 'Delhivery Surface', 10 => 'Xpressbees Air'][$courier] ?? 'Another Courier');

switch ("$method " . preg_replace('~^/(shipments|orders/show|courier/track/awb)/\w+$~', '/$1/{id}', $path)) {
    case 'GET /account/details/wallet-balance':
        $say(200, ['data' => ['balance_amount' => $mode('wallet') ?: '1520.40']]);

    case 'GET /courier/track/awb/{id}':
        $say(200, ['tracking_data' => ['track_status' => 0, 'error' => 'Aahh! There is no activities found in our DB. Please have some patience it will be updated soon.']]);

    case 'GET /settings/company/pickup':
        $place = ['id' => 1234567, 'pickup_location' => 'Main Store', 'address' => '42, Sector 18', 'address_2' => 'Near City Park', 'city' => 'Gurgaon', 'state' => 'Haryana', 'country' => 'India', 'pin_code' => '122003', 'phone' => '9876543216', 'status' => 2, 'phone_verified' => 1, 'is_primary_location' => 1];
        $say(200, ['data' => ['shipping_address' => $mode('pickups') === 'none' ? [] : [['pickup_location' => 'Godown', 'address_2' => null, 'pin_code' => 122004, 'phone_verified' => 0, 'is_primary_location' => 0] + $place, $place], 'allow_more' => 'true', 'company_name' => 'Example Store']]);

    case 'GET /courier/serviceability/':
        match ($mode('rates')) {
            'none' => $say(200, ['status' => 404, 'message' => 'No Courier Serviceable']),
            'invalid' => $say(422, ['message' => 'Invalid Delivery Pincode', 'status_code' => 422]),
            default => null,
        };
        $courier = static fn (int $id, int|float|string $rate, string $days, int|float $back): array => ['courier_company_id' => $id, 'courier_name' => $name($id), 'rate' => $rate, 'freight_charge' => $rate, 'cod_charges' => 0, 'rto_charges' => $back, 'charge_weight' => 0.5, 'cod' => 1, 'estimated_delivery_days' => $days, 'etd' => 'Jan 04, 2027'];
        $say(200, ['status' => 200, 'currency' => 'INR', 'data' => ['recommended_courier_company_id' => 43, 'shiprocket_recommended_courier_id' => 43,
            'available_courier_companies' => [$courier(10, 91.5, '2', 0), $courier(43, 54, '4', 54), $courier(33, 'N/A', '3', 40)], 'blocked_courier_companies' => []]]);

    case 'POST /orders/create/adhoc':
        if ($mode('create') === 'down') {
            $say(503, '<html>Service unavailable</html>');
        }
        $known = $state['orders'][$body['order_id']] ?? null;
        if ($known === null) {
            if ($body['pickup_location'] !== 'Main Store') {
                $say(200, ['message' => 'Wrong pickup location', 'data' => [['pickup_location' => 'Main Store', 'pin_code' => '122003']]]);
            }
            if (str_contains($body['billing_email'], 'listed')) {
                $refuse('["Customer city is invalid","Customer Address is invalid"]');
            }
            $errors = array_filter([
                'billing_phone' => preg_match('/^\d{10}$/D', $body['billing_phone']) ? [] : ['Phone number is in invalid format'],
                'billing_pincode' => $body['billing_pincode'] === '999999' ? ['The billing pincode is invalid.'] : [],
                'billing_email' => str_contains($body['billing_email'], '@') ? [] : ['The billing email must be a valid email address.'],
                'order_items' => count(array_unique(array_column($body['order_items'], 'sku'))) === count($body['order_items']) ? [] : ['The same sku appears twice.'],
            ]);
            if ($errors !== []) {
                $invalid($errors);
            }
            $n = count($state['orders']);
            $state['orders'][$body['order_id']] = ['order' => 16161616 + $n, 'shipment' => 15151515 + $n, 'total' => $body['sub_total'], 'status' => 'NEW', 'shipment_status' => null, 'awb' => null, 'courier' => null, 'pickup' => false, 'reads' => 0];
            $known = $mode('create') === 'auto' ? $giveAwb($body['order_id'], 10) : $state['orders'][$body['order_id']];
        }
        match ($mode('create')) {
            'lost' => $breakOff(),
            'broken' => $say(502, '<html>Bad gateway</html>'),
            'auto_failed' => $say(400, ['message' => 'Courier could not be assigned', 'order_id' => $known['order'], 'shipment_id' => $known['shipment'], 'awb_assign_error' => 'Oops! no courier in your priority list', 'status_code' => 400]),
            default => $say(200, ['order_id' => $known['order'], 'channel_order_id' => $body['order_id'], 'shipment_id' => $mode('create') === 'no_shipment' ? null : $known['shipment'], 'status' => $known['status'], 'status_code' => $known['status'] === 'CANCELED' ? 5 : 1, 'onboarding_completed_now' => false, 'awb_code' => $known['awb'], 'courier_company_id' => $known['courier'], 'courier_name' => $name($known['courier']), 'new_channel' => false, 'packaging_box_error' => '']),
        };

    case 'POST /courier/assign/awb':
        $key = $find('shipment', $body['shipment_id'] ?? null) ?? $say(404, ['status' => 'Failed', 'message' => 'Shipment not found', 'errors' => '{}', 'status_code' => 404]);
        if ($state['orders'][$key]['status'] === 'CANCELED') {
            $refuse('AWB can not be assigned as the order is canceled.');
        }
        match ($mode('assign')) {
            'wallet' => $say(200, ['awb_assign_status' => 0, 'message' => 'Please recharge your ShipRocket wallet. The minimum required balance is not there', 'status_code' => 350]),
            'wallet_500' => $say(500, ['message' => 'Insufficient wallet balance', 'status_code' => 500]),
            'refused' => $say(200, ['awb_assign_status' => 0, 'response' => ['data' => ['courier_id' => '43', 'awb_assign_error' => 'Pincode is not serviceable for <b>this</b> courier']]]),
            'not_served' => $refuse('No Courier serviceable for entered pincodes.'),
            'courier_down' => $say(500, ['message' => '500 Internal Server Error', 'status_code' => 500]),
            'already_untrue' => $say(500, ['message' => 'AWB is already assigned with awb -  and status - ', 'status_code' => 500]),
            default => null,
        };
        $order = $giveAwb($key, $body['courier_id'] ?? 43);
        $state['orders'][$key]['reads'] = $mode('assign') === 'late' ? 1 : 0;
        match ($mode('assign')) {
            'lost' => $breakOff(),
            'working', 'late' => $say(200, '{"success" => true, "message" => "We are processing your request"}'),
            'already' => $say(500, ['message' => "AWB is already assigned with awb - {$order['awb']} and status - AWB ASSIGNED", 'status_code' => 500]),
            default => $say(200, ['awb_assign_status' => 1, 'response' => ['data' => ['courier_company_id' => $order['courier'], 'awb_code' => $order['awb'], 'cod' => 1, 'order_id' => $order['order'], 'shipment_id' => $order['shipment'], 'awb_code_status' => 1, 'assigned_date_time' => ['date' => '2026-12-30 11:35:52.878599', 'timezone_type' => 3, 'timezone' => 'Asia/Kolkata'], 'applied_weight' => 0.5, 'courier_name' => $name($order['courier']), 'pickup_scheduled_date' => $mode('assign') === 'with_pickup' ? '2026-12-30 14:00:00' : '', 'routing_code' => '']]]),
        };

    case 'GET /shipments/{id}':
        if ($mode('shipment') === 'down') {
            $say(500, ['message' => '500 Internal Server Error', 'status_code' => 500]);
        }
        $key = $find('shipment', (int) basename($path)) ?? $say(200, new stdClass());
        $order = $state['orders'][$key];
        $isLate = $order['reads'] > 0; // the number is not there at the first look
        $state['orders'][$key]['reads'] = max(0, $order['reads'] - 1);
        $say(200, ['data' => ['id' => $order['shipment'], 'awb' => $isLate ? null : $order['awb'], 'courier' => $isLate ? null : $name($order['courier']), 'status' => $order['shipment_status'], 'label_url' => null, 'charges' => ['freight_charges' => 'N/A', 'cod_charges' => 'N/A']]]);

    case 'GET /shipments':
        $say(200, ['data' => []]);

    case 'GET /orders/show/{id}':
        $order = $state['orders'][$find('order', (int) basename($path))] ?? $refuse('Order ID not found');
        $total = number_format($order['total'] + ($mode('total') === 'higher' ? 49 : 0), 2, '.', '');
        $mode('total') === 'down' ? $say(503, '<html>Service unavailable</html>') : $say(200, ['data' => ['id' => $order['order'], 'status' => $order['status'], 'total' => $total, 'net_total' => $total, 'cod' => 1]]);

    case 'GET /orders':
        $search = $_GET['search'] ?? '';
        $found = array_filter($state['orders'], static fn (array $order, string $key): bool => $search === '' || str_starts_with($key, $search) || $order['awb'] === $search, ARRAY_FILTER_USE_BOTH);
        $rows = array_map(static fn (string $key, array $order): array => ['id' => $order['order'], 'channel_order_id' => $key, 'status' => $order['status'], 'shipments' => [['id' => $order['shipment'], 'awb' => (string) $order['awb']]]], array_keys($found), $found);
        $say(200, $mode('search') === 'strange' ? ['message' => 'ok'] : ['data' => array_reverse($rows), 'meta' => ['pagination' => ['total' => count($rows)]]]);

    case 'POST /courier/generate/pickup':
        $key = $find('shipment', $body['shipment_id'][0] ?? null) ?? $refuse('Invalid shipment id');
        $order = &$state['orders'][$key];
        $day = $body['pickup_date'][0] ?? null;
        match (true) {
            $mode('pickup') === 'duplicate' => $say(500, ['message' => 'Duplicate request for pickup generation']),
            $mode('pickup') === 'refused' => $say(200, ['pickup_status' => 0, 'response' => ['data' => 'Pickup is not available at this address']]),
            $mode('pickup') === 'refused_later' => $say(200, ['Status' => false, 'Message' => 'Pickup cannot be scheduled for this day', 'Booked_date' => $day]),
            $order['status'] === 'CANCELED' => $refuse('Order is already canceled'),
            $order['awb'] === null => $say(400, ['message' => 'Awb not Assigned']),
            ($body['status'] ?? '') === 'retry' => $say(200, ['message' => 'Bulk Pickup Schedule in progress']),
            $order['pickup'] => $say(400, ['message' => 'Already in Pickup Queue.']),
            $day !== null && $day < date('Y-m-d') => $refuse('Pickup date can not be in the past'),
            default => null,
        };
        $order['pickup'] = true;
        $order['shipment_status'] = 3;
        $day !== null && $day > date('Y-m-d', strtotime('tomorrow'))
            ? $say(200, ['Status' => true, 'Message' => 'Pickup is scheduled', 'Booked_date' => $day])
            : $say(200, ['pickup_status' => 1, 'response' => ['pickup_scheduled_date' => '2026-12-31 12:39:54', 'pickup_token_number' => 'Reference No: 194_1', 'status' => 3, 'data' => "Pickup is confirmed by Delhivery Surface For AWB :- {$order['awb']}"]]);

    case 'POST /courier/generate/label':
        is_array($body['shipment_id'] ?? null) || $invalid(['shipment_id' => ['The shipment id must be an array.']]);
        $order = $state['orders'][$find('shipment', $body['shipment_id'][0])] ?? null;
        match (true) {
            $order === null || $order['awb'] === null => $say(200, ['label_created' => 0, 'not_created' => [$body['shipment_id'][0] => 'Shipment awb not found'], 'response' => 'No valid shipment ids to print label']),
            $mode('label') === 'pickup_first' && !$order['pickup'] => $say(200, ['label_created' => 0, 'not_created' => [], 'response' => 'Please schedule Pickup to generate labels.']),
            $mode('label') === 'background' => $say(200, ['label_created' => 0, 'pusher_id' => 'label-1', 'response' => 'Label is being generated']),
            $mode('label') === 'five_minutes' => $say(200, ['label_created' => 0, 'not_created' => [], 'message' => 'Please try again in 5 minutes.']),
            $mode('label') === 'queue' => $say(200, ['label_created' => 0, 'not_created' => [], 'message' => 'You already have 5 Label request in queue. Please wait for previous label requests to complete.']),
            default => $say(200, ['label_created' => 1, 'label_url' => "https://example-labels.s3.ap-south-1.amazonaws.com/labels/shipping-label-{$order['shipment']}.pdf", 'response' => 'Label has been created and uploaded successfully!', 'not_created' => []]),
        };

    case 'POST /orders/cancel':
        $key = $find('order', $body['ids'][0] ?? null) ?? $refuse('Order Id does not exist');
        $order = &$state['orders'][$key];
        match (true) {
            $mode('cancel') === 'down' => $say(503, '<html>Service unavailable</html>'),
            $mode('cancel') === 'too_late' => $refuse('Cannot cancel order when shipment status is PICKED UP'),
            $mode('cancel') === 'disabled' => $say(422, ['message' => 'Required field missing', 'errors' => 'Cannot cancel order as cancellation is disabled for this order.', 'status' => 422]),
            $mode('cancel') === 'refused_in_200' => $say(200, ['message' => 'Cannot cancel order when shipment status is DELIVERED', 'status_code' => 400]),
            $mode('cancel') === 'rto' => $say(200, ['message' => 'Order has been successfully requested for RTO', 'status_code' => 200]),
            $order['status'] === 'CANCELED' => $say(200, ['message' => 'Order already in cancelled state', 'is_duplicate_request' => 1, 'status_code' => 200]),
            default => null,
        };
        $order['status'] = 'CANCELED';
        $order['shipment_status'] = $mode('cancel') === 'asked' ? 16 : 8;
        $mode('cancel') === 'lost' && $breakOff();
        $mode('cancel') === 'silent' ? $say(204, '') : $say(200, ['message' => 'Order cancelled successfully.', 'status_code' => 200]);

    case 'POST /courier/track/awbs':
        if (count($body['awbs']) > 50) {
            $refuse('Maximum limit is 50 awbs');
        }
        $known = array_intersect_key($modes['track'] ?? [], array_flip($body['awbs']));
        $say(200, $known === []
            ? ['tracking_data' => ['track_status' => 0, 'error' => 'Aahh! There is no shipment present against this tracking id.']]
            : array_map(static fn (array $data): array => ['tracking_data' => $data], $known));

    default:
        $refuse('404 Not Found', 404);
}
