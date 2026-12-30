<?php
declare(strict_types=1);

use Gimt\Core\App;
use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Email\Brand;
use Gimt\Messaging\WhatsApp;
use Gimt\Messaging\WhatsAppConsent;
use Gimt\Messaging\WhatsAppEvents;
use Gimt\Store\Checkout\OrderService;
use Gimt\Support\Integrations;
use Gimt\Support\Phone;

require_once __DIR__ . '/integrations_fixtures.php';
require_once __DIR__ . '/commerce_support.php';

const WA_KEY = 'sk_live_abcdefghijkl_0123456789012345678901234567890123LIVE';
const WA_SECRET = 'whsec_0123456789abcdefSECR';
const WA_NUMBER = '1f0c2d3e-4a5b-6c7d-8e9f-0a1b2c3d4e5f';

$log = Config::storage('snapkio.log');
$port = startStub(static fn (int $port): array => ['-S', "127.0.0.1:$port", __DIR__ . '/integrations_snapkio_stub.php'], ['STUB_LOG' => $log]);
Config::override(['snapkio.api' => "http://127.0.0.1:$port"]);
shop();
Brand::save('rules', ['quiet' => false], null); // the result must not depend on the time of day

$owner = signIn('super_admin');
$connection = ['api_key' => WA_KEY, 'webhook_secret' => WA_SECRET, 'phone_number_id' => WA_NUMBER, 'staff_phones' => ['+91 99999 00001'], 'is_active' => true];
$mode = static fn (string $mode): int => file_put_contents("$log.mode", $mode);
/** @return list<array> requests since the last call */
$requests = static function (string $path = '/whatsapp/messages') use ($log): array {
    $all = is_file($log) ? array_map(static fn (string $line): array => json_decode($line, true), file($log)) : [];
    file_put_contents($log, '');
    return array_values(array_filter($all, static fn (array $request): bool => $request['path'] === $path));
};
$rule = static fn (string $event, array $changes = []): array => $owner->send('PUT', "/admin/whatsapp/rules/$event", $changes + [
    'is_active' => true, 'template' => WhatsAppEvents::find($event)['template'], 'language' => 'en', 'delay_hours' => 3,
    'params' => array_map(static fn (string $key): array => ['type' => 'value', 'value' => $key], WhatsAppEvents::find($event)['params']),
]);
$outbox = static fn (string $where = '1'): array => Db::all("SELECT * FROM whatsapp_outbox WHERE $where ORDER BY id");
$reset = static function () use ($mode, $requests): void {
    Db::exec('DELETE FROM whatsapp_outbox');
    Db::exec('DELETE FROM notifications');
    $mode('');
    $requests();
};
$message = static fn (array $values = []): int => Db::insert('whatsapp_outbox', $values + ['purpose' => 'staff', 'phone' => '+919999900001', 'template' => 't', 'language' => 'en', 'body' => ['a'], 'idempotency_key' => bin2hex(random_bytes(8))]);

test('phone numbers become E.164', static function (): void {
    same(['+919876543210', '+919876543210', '+919876543210', '+919876543210', '+14155550100', null, null], array_map(Phone::e164(...), ['98765 43210', '098765-43210', '+91 98765 43210', '919876543210', '+1 (415) 555-0100', '1234567890', '98765']));
});

test('the consent of an Indian number is no consent of a foreign one that ends in the same digits', static function (): void {
    $shopper = new Shopper();
    Db::update('users', ['phone' => '9876501234', 'whatsapp_marketing_opt_in' => 1], ['id' => $shopper->id]);
    $isRefused = static fn (string $phone): bool => WhatsAppConsent::refusal('marketing', $phone, null, null) !== null;
    same([false, true], [$isRefused('+919876501234'), $isRefused('+19876501234')]);
    Db::update('users', ['phone' => '+19876501234'], ['id' => $shopper->id]);
    same([true, false], [$isRefused('+919876501234'), $isRefused('+19876501234')]);
});

test('nothing is queued before Snapkio is connected', static function () use ($rule, $outbox, $owner): void {
    $rule('cod_order');
    $buyer = new Shopper();
    $order = Db::one('SELECT * FROM orders WHERE id = ?', [makeOrder($buyer->id, [[makeProduct(), '100', 1, '0', null, null, '0']], ['whatsapp_opt_in' => 1])]);
    WhatsApp::event('cod_order', ['order' => $order]);
    same([], $outbox());
    same(null, WhatsApp::sendTemplate('9876543210', 't', 'en', []));
    same(409, $owner->send('GET', '/admin/whatsapp/templates')['status']);
});

test('the key check tells what is wrong and stores nothing', static function () use ($owner): void {
    $check = static fn (string $key): array => $owner->send('POST', '/admin/whatsapp/check', ['api_key' => $key])['data'];
    same(true, $check(WA_KEY)['ok']);
    check(str_contains($check('sk_live_wrong')['message'], 'does not accept the key'), 'wrong key');
    check(!($test = $check('sk_test_abc'))['ok'] && str_contains($test['message'], 'test key'), 'a test key cannot send');
    same(null, Integrations::row('snapkio'));
});

test('the connection is stored encrypted and shown without its secrets', static function () use ($owner, $connection): void {
    same(422, $owner->send('PUT', '/admin/whatsapp/connection', ['phone_number_id' => '12345'] + $connection)['status']);
    $saved = $owner->send('PUT', '/admin/whatsapp/connection', $connection);
    same([200, 'LIVE', 'SECR', ['+919999900001']], [$saved['status'], $saved['data']['connection']['api_key_ending'], $saved['data']['connection']['webhook_secret_ending'], $saved['data']['settings']['staff_phones']]);
    foreach ([$saved['response']->content(), json_encode(Db::all('SELECT * FROM integrations'))] as $text) {
        check(!str_contains($text, WA_KEY) && !str_contains($text, WA_SECRET), 'a secret is readable');
    }
    $owner->send('PUT', '/admin/whatsapp/connection', ['api_key' => '', 'webhook_secret' => ''] + $connection);
    same([WA_KEY, WA_SECRET], [Integrations::snapkio()['api_key'], Integrations::snapkio()['webhook_secret']]);
});

test('the template list follows the pages and survives missing fields', static function () use ($owner): void {
    $templates = $owner->send('GET', '/admin/whatsapp/templates')['data'];
    same([['order_shipped', 'en', 'APPROVED', 'Hello {{1}}, order {{2}}'], ['order_shipped', 'hi', null, null]], array_map(static fn (array $t): array => [$t['name'], $t['language'], $t['status'], $t['body']], $templates));
});

test('an order with consent is announced as documented, one without is only logged', static function () use ($rule, $reset, $requests, $outbox): void {
    $reset();
    $rule('cod_order');
    $rule('staff_order');
    $buyer = new Shopper();
    $product = makeProduct(['name' => "Polity\n  Guide", 'price' => '250.00']);
    $order = $buyer->order([$product => 1], 'cod', input: ['whatsapp_opt_in' => true]);
    same(['queued', 'queued'], array_column($outbox(), 'status'));
    same(['sent' => 2, 'failed' => 0], WhatsApp::sendQueued());
    [$customer, $staff] = $requests();
    same(['phoneNumberId' => WA_NUMBER, 'to' => '+919876543210', 'type' => 'template', 'name' => 'cod_order_confirmed', 'language' => 'en', 'params' => ['body' => ['Shopper', $order['order_number'], '₹' . (int) $order['grand_total'], "http://localhost:3100/account/orders/{$order['order_number']}"]]], $customer['body']);
    same(['Bearer ' . WA_KEY, true, '+919999900001'], [$customer['headers']['authorization'], strlen($customer['headers']['idempotency-key']) > 20, $staff['body']['to']]);
    same(['sent', 'msg_3210', null], [$outbox()[0]['status'], $outbox()[0]['message_id'], $outbox()[0]['reason']]);
    same(['sent' => 0, 'failed' => 0], WhatsApp::sendQueued());
    same([1, 1], [Db::value('SELECT whatsapp_opt_in FROM users WHERE id = ?', [$buyer->id]), Db::value("SELECT COUNT(*) FROM whatsapp_consents WHERE user_id = ? AND is_granted = 1 AND shared_at IS NOT NULL", [$buyer->id])]);

    $reset();
    (new Shopper())->order([$product => 1], 'cod', input: ['whatsapp_opt_in' => false]);
    $row = $outbox("event = 'cod_order'")[0];
    same('skipped', $row['status']);
    check(str_contains($row['reason'], 'did not ask for updates'), $row['reason']);
});

test('later steps are sent once, and not when staff said so', static function () use ($rule, $reset, $outbox): void {
    foreach (['order_shipped', 'out_for_delivery', 'order_delivered', 'order_cancelled'] as $event) {
        $rule($event);
    }
    $reset();
    $place = static fn (): int => makeOrder((new Shopper())->id, [[makeProduct(), '100', 1, '0', null, null, '0']], ['whatsapp_opt_in' => 1, 'status' => 'packed']);
    $id = $place();
    OrderService::ship($id, ['courier' => 'Delhivery', 'tracking_number' => 'T1', 'tracking_url' => null, 'eta' => null], null);
    OrderService::transition($id, 'out_for_delivery', null, null, notify: false);
    OrderService::transition($id, 'delivered', null, null);
    same(['order_shipped', 'order_delivered'], array_column($outbox("purpose = 'order'"), 'event'));
    same('T1', json_decode($outbox()[0]['body'], true)[3]);
    WhatsApp::event('order_delivered', ['order' => Db::one('SELECT * FROM orders WHERE id = ?', [$id])]);
    same(2, count($outbox("purpose = 'order'")));
});

test('marketing needs its own consent, and the opt-out list beats everything', static function () use ($reset, $outbox, $owner): void {
    $reset();
    $shopper = new Shopper();
    $phone = Db::value('SELECT phone FROM users WHERE id = ?', [$shopper->id]);
    $send = static fn (array $link = []): ?int => WhatsApp::sendTemplate($phone, 'offer', 'en', ["Hi\nthere"], $link + ['user_id' => $shopper->id]);
    same(null, $send());
    same([200, true], [($saved = $shopper->send('PATCH', '/account', ['whatsapp_marketing_opt_in' => true]))['status'], $saved['data']['whatsapp_marketing_opt_in']]);
    check($send() !== null, 'with consent');
    same(['Hi there'], json_decode($outbox()[1]['body'], true));
    $order = makeOrder($shopper->id, [[makeProduct(), '100', 1, '0', null, null, '0']], ['contact_phone' => $phone]);
    same(null, $send(['purpose' => 'order', 'order_id' => $order]));

    same(201, $owner->send('POST', '/admin/whatsapp/opt-outs', ['phone' => $phone, 'note' => 'Wrote STOP'])['status']);
    same(null, $send());
    WhatsApp::sendQueued();
    same(['skipped', 'skipped', 'skipped', 'skipped'], array_column($outbox(), 'status'), 'an opt-out also stops what is waiting');
    $entry = $owner->send('GET', '/admin/whatsapp/opt-outs')['data'][0];
    same(["+91$phone", 'Wrote STOP'], [$entry['phone'], $entry['note']]);
    same(200, $owner->send('DELETE', '/admin/whatsapp/opt-outs/' . rawurlencode($entry['phone']))['status']);
    check($send() !== null, 'after removal');
});

test('a change in the profile reaches orders on their way', static function (): void {
    $shopper = new Shopper();
    $lines = [[makeProduct(), '100', 1, '0', null, null, '0']];
    $open = makeOrder($shopper->id, $lines, ['status' => 'shipped']);
    $done = makeOrder($shopper->id, $lines, ['status' => 'delivered']);
    $flags = static fn (): array => [Db::value('SELECT whatsapp_opt_in FROM orders WHERE id = ?', [$open]), Db::value('SELECT whatsapp_opt_in FROM orders WHERE id = ?', [$done])];
    $shopper->send('PATCH', '/account', ['whatsapp_opt_in' => true]);
    same([1, 0], $flags());
    Db::update('orders', ['whatsapp_opt_in' => 1], ['id' => $done]);
    $shopper->send('PATCH', '/account', ['whatsapp_opt_in' => false]);
    same([0, 0], $flags(), 'a no ends refund messages about finished orders as well');
    same([1, 0], Db::column("SELECT is_granted FROM whatsapp_consents WHERE user_id = ? AND source = 'Profile' ORDER BY id", [$shopper->id]));
    Db::update('users', ['phone' => null], ['id' => $shopper->id]);
    same(422, $shopper->send('PATCH', '/account', ['whatsapp_opt_in' => true])['status']);
});

test('Snapkio hears of a yes only while it stands', static function () use ($reset, $requests): void {
    $reset();
    $phone = '+919811111111';
    foreach ([true, false] as $isGranted) {
        WhatsAppConsent::record(null, $phone, 'marketing', $isGranted, 'Profile');
    }
    WhatsAppConsent::share(new Gimt\Messaging\Snapkio(WA_KEY), $phone);
    same([], $requests('/contacts'));
    WhatsAppConsent::record(null, $phone, 'marketing', true, 'Profile');
    WhatsAppConsent::share(new Gimt\Messaging\Snapkio(WA_KEY), $phone);
    same(1, count($requests('/contacts')));
});

test('marketing goes to the number of the account, never to the person a parcel was sent to', static function () use ($rule, $reset, $outbox): void {
    $rule('review_request', ['delay_hours' => 24]);
    $reset();
    $shopper = new Shopper();
    $own = Db::value('SELECT phone FROM users WHERE id = ?', [$shopper->id]);
    Db::update('users', ['whatsapp_marketing_opt_in' => 1, 'name' => 'Asha Rao'], ['id' => $shopper->id]);
    makeOrder($shopper->id, [[makeProduct(), '100', 1, '0', null, null, '0']], ['status' => 'delivered', 'delivered_at' => date('Y-m-d H:i:s', time() - 30 * 3600), 'contact_name' => 'Friend', 'contact_phone' => '9123456789']);
    (new ReflectionMethod(Gimt\Messaging\WhatsAppReminders::class, 'queueAt'))->invoke(null, 12);
    $row = $outbox("event = 'review_request'")[0];
    same(["+91$own", 'queued', 'Asha'], [$row['phone'], $row['status'], json_decode($row['body'], true)[0]]);
    same(null, WhatsApp::sendTemplate('9123456789', 'offer', 'en', ['a'], ['user_id' => $shopper->id]), 'the consent does not cover another number');
    $rule('review_request', ['is_active' => false]);
});

test('Snapkio asks to wait: nothing is lost and no attempt is used', static function () use ($reset, $mode, $message, $outbox, $requests): void {
    $reset();
    [$first, $second] = [$message(), $message()];
    $mode('busy');
    WhatsApp::sendQueued();
    same(1, count($requests()), 'the second one is not even tried');
    foreach ($outbox() as $row) {
        same(['queued', 0], [$row['status'], $row['attempts']]);
        $wait = strtotime($row['next_at']) - time();
        check($wait > 100 && $wait <= 121, "Retry-After was 120, waits $wait");
    }
    $mode('');
    same(0, WhatsApp::sendQueued()['sent']);
    WhatsApp::resume();
    same(2, WhatsApp::sendQueued()['sent']);
});

test('trouble with the account stops everything and tells staff once', static function () use ($reset, $mode, $message, $outbox, $requests, $owner): void {
    foreach (['balance' => 'wallet is too low', 'broken-key' => 'does not accept the key'] as $case => $words) {
        $reset();
        $message();
        $key = $outbox()[0]['idempotency_key'];
        $case === 'balance' ? $mode($case) : Integrations::save('snapkio', ['phone_number_id' => WA_NUMBER], ['api_key' => 'sk_live_wrong']);
        WhatsApp::sendQueued();
        WhatsApp::resume();
        WhatsApp::sendQueued();
        $row = $outbox()[0];
        same(['queued', 0, 1], [$row['status'], $row['attempts'], Db::value("SELECT COUNT(*) FROM notifications WHERE link = '/admin/whatsapp'")]);
        check(str_contains($row['reason'], $words) && $row['idempotency_key'] !== $key, $row['reason']);
        same(false, $owner->send('GET', '/admin/whatsapp')['data']['connection']['check']['ok']);
        $mode('');
        Integrations::save('snapkio', ['phone_number_id' => WA_NUMBER, 'staff_phones' => ['+919999900001']], ['api_key' => WA_KEY]);
    }
    $reset();
    Integrations::save('snapkio', ['phone_number_id' => WA_NUMBER, 'staff_phones' => ['+919999900001']], ['api_key' => 'sk_test_readonly']);
    $message();
    WhatsApp::sendQueued();
    check(str_contains($outbox()[0]['reason'], 'test key'), 'sandbox_read_only');
    Integrations::save('snapkio', ['phone_number_id' => WA_NUMBER, 'staff_phones' => ['+919999900001']], ['api_key' => WA_KEY]);
});

test('marketing waits for the end of the quiet hours, messages about orders do not', static function () use ($reset, $message, $outbox): void {
    $reset();
    $shopper = new Shopper();
    Db::update('users', ['whatsapp_marketing_opt_in' => 1], ['id' => $shopper->id]);
    $offer = $message(['purpose' => 'marketing', 'phone' => '+91' . Db::value('SELECT phone FROM users WHERE id = ?', [$shopper->id]), 'user_id' => $shopper->id]);
    $message();
    $now = time();
    Brand::save('rules', ['quiet' => true, 'quiet_from' => date('H:i', $now - 3600), 'quiet_to' => date('H:i', $now + 3600)], null);
    same([1, 'queued'], [WhatsApp::sendQueued()['sent'], $outbox("id = $offer")[0]['status']]);
    Brand::save('rules', ['quiet' => false], null);
    same([1, 'sent'], [WhatsApp::sendQueued()['sent'], $outbox("id = $offer")[0]['status']]);
});

test('a server error is tried again under the same key, a refusal is final until staff retry', static function () use ($reset, $mode, $message, $outbox, $requests, $owner): void {
    $reset();
    $message();
    $mode('broken');
    WhatsApp::sendQueued();
    WhatsApp::resume();
    WhatsApp::sendQueued();
    $sent = $requests();
    same([2, true, 2], [count($sent), $sent[0]['headers']['idempotency-key'] === $sent[1]['headers']['idempotency-key'], $outbox()[0]['attempts']]);
    Db::exec('UPDATE whatsapp_outbox SET queued_at = NOW() - INTERVAL 25 HOUR');
    WhatsApp::sendQueued();
    check($outbox()[0]['status'] === 'failed' && str_contains($outbox()[0]['reason'], 'Not sent within 24 hours'), 'too old');

    $reset();
    $id = $message();
    $mode('refuse');
    WhatsApp::sendQueued();
    $row = $outbox()[0];
    same('failed', $row['status']);
    check(str_contains($row['reason'], 'params.body: Expected 3 values') && !str_contains($row['reason'], 'sk_live_secret'), $row['reason']);
    $mode('');
    same(200, $owner->send('POST', "/admin/whatsapp/log/$id/retry")['status']);
    same([1, true], [WhatsApp::sendQueued()['sent'], $outbox()[0]['idempotency_key'] !== $row['idempotency_key']]);
    same(409, $owner->send('POST', "/admin/whatsapp/log/$id/retry")['status']);
});

test('an unreachable Snapkio costs no attempt', static function () use ($reset, $message, $outbox): void {
    $reset();
    $message();
    $address = Config::str('snapkio.api');
    Config::override(['snapkio.api' => 'http://127.0.0.1:9']);
    WhatsApp::sendQueued();
    Config::override(['snapkio.api' => $address]);
    same(['queued', 0, 'Snapkio did not answer.'], [$outbox()[0]['status'], $outbox()[0]['attempts'], $outbox()[0]['reason']]);
});

test('a test message goes out at once with example values', static function () use ($reset, $mode, $owner, $requests, $outbox): void {
    $reset();
    $form = ['event' => 'order_shipped', 'template' => 'order_shipped', 'language' => 'en', 'params' => [['type' => 'value', 'value' => 'customer_name'], ['type' => 'text', 'value' => 'Always this']], 'phone' => '9123456789'];
    same(true, $owner->send('POST', '/admin/whatsapp/test', $form)['data']['ok']);
    same(['Asha', 'Always this'], $requests()[0]['body']['params']['body']);
    $mode('balance');
    $answer = $owner->send('POST', '/admin/whatsapp/test', $form)['data'];
    same([false, true, 'failed'], [$answer['ok'], str_contains($answer['message'], 'wallet'), $outbox()[1]['status']]);
    $mode('');
    same(['Test message', 'Asha'], [($row = $owner->send('GET', '/admin/whatsapp/log?status=sent')['data'][0])['label'], $row['body'][0]]);
});

test('rules accept only what the event knows', static function () use ($rule): void {
    foreach ([['params' => [['type' => 'value', 'value' => 'tracking_number']]], ['template' => ''], ['language' => 'english please'], ['params' => [['type' => 'code', 'value' => 'x']]]] as $bad) {
        same(422, $rule('order_placed', $bad)['status'], json_encode($bad));
    }
    same(404, signIn('super_admin')->send('PUT', '/admin/whatsapp/rules/unknown', ['language' => 'en'])['status']);
    foreach (WhatsAppEvents::all() as $event => $definition) {
        same([], array_diff([...$definition['params'], ...$definition['values']], array_keys(WhatsAppEvents::VALUES)), $event);
        same(count($definition['params']), preg_match_all('/\{\{\d+\}\}/', $definition['text']), "$event: values in the suggested text");
        check(!preg_match('/^\{\{|\}\}\s*$/', $definition['text']), "$event starts or ends with a value");
    }
});

test('the webhook checks signature, time and repetition', static function () use ($reset, $owner, $connection): void {
    $reset();
    $owner->send('PUT', '/admin/whatsapp/connection', $connection);
    $send = static function (array $event, ?string $signature = null, int $time = 0): array {
        $body = json_encode($event);
        $time = $time ?: time();
        $signature ??= "t=$time,v1=" . str_repeat('0', 64) . ',v1=' . hash_hmac('sha256', "$time.$body", WA_SECRET);
        $answer = App::handle(new Request('POST', '/api/v1/webhooks/snapkio', headers: ['x-webhook-signature' => $signature], raw: $body));
        return [$answer->status, json_decode($answer->content(), true)['data']['duplicate'] ?? false];
    };
    $event = ['id' => 'evt_1', 'type' => 'message.received', 'data' => ['text' => 'private words']];
    $page = static fn (): array => $owner->send('GET', '/admin/whatsapp')['data']['webhook'];
    same([401, null], [$send($event, '')[0], $page()['refused_at']], 'a stranger without a signature says nothing about the secret');
    same([401, 401, 401], [$send($event, 'nonsense')[0], $send($event, 't=' . time() . ',v1=' . str_repeat('a', 64))[0], $send($event, null, time() - 400)[0]]);
    check($page()['refused_at'] !== null, 'the page warns');
    same([[200, false], [200, true]], [$send($event), $send($event)]);
    same(1, Db::value("SELECT COUNT(*) FROM notifications WHERE title = 'New WhatsApp message'"));
    same(['message.received', null], [$page()['last']['type'], $page()['refused_at']], 'and stops when the secret is right');
    $owner->send('PUT', '/admin/whatsapp/connection', ['is_active' => false] + $connection);
    same(404, $send(['id' => 'evt_2'])[0]);
    $owner->send('PUT', '/admin/whatsapp/connection', $connection);
});

test('reminders go to forgotten carts and delivered orders, once and by day', static function () use ($rule, $reset, $outbox): void {
    $rule('cart_abandoned');
    $rule('review_request', ['delay_hours' => 24]);
    $reset();
    Db::exec("UPDATE users SET whatsapp_marketing_opt_in = 0");
    $shopper = new Shopper();
    $product = makeProduct();
    $shopper->fill([$product => 2]);
    Db::update('users', ['whatsapp_marketing_opt_in' => 1], ['id' => $shopper->id]);
    $delivered = makeOrder($shopper->id, [[$product, '100', 1, '0', null, null, '0']], ['status' => 'delivered', 'delivered_at' => date('Y-m-d H:i:s', time() - 30 * 3600), 'created_at' => date('Y-m-d H:i:s', time() - 90 * 3600)]);
    $queue = static function (int $hour): void {
        (new ReflectionMethod(Gimt\Messaging\WhatsAppReminders::class, 'queueAt'))->invoke(null, $hour);
    };
    $queue(12);
    same(['review_request'], array_column($outbox(), 'event'), 'the cart is too fresh');
    Db::exec('UPDATE carts SET updated_at = NOW() - INTERVAL 5 HOUR');
    Db::exec('UPDATE cart_items SET created_at = NOW() - INTERVAL 5 HOUR');
    $queue(22);
    same(1, count($outbox()), 'not at night');
    $queue(12);
    $queue(12);
    same(['review_request', 'cart_abandoned'], array_column($outbox(), 'event'));
    same($delivered, $outbox()[0]['order_id']);
});

test('managers run the messages, but the keys belong to the super admin', static function () use ($connection): void {
    $manager = signIn('manager');
    $seen = $manager->send('GET', '/admin/whatsapp')['data']['connection'];
    same([true, null, null], [$seen['has_api_key'], $seen['api_key_ending'], $seen['webhook_secret_ending']]);
    foreach ([['PUT', '/connection'], ['DELETE', '/connection'], ['POST', '/check']] as [$method, $path]) {
        same(403, $manager->send($method, "/admin/whatsapp$path", $connection)['status']);
    }
    same(200, $manager->send('GET', '/admin/whatsapp/rules')['status']);
    same(201, $manager->send('POST', '/admin/whatsapp/opt-outs', ['phone' => '9811111111'])['status']);
    foreach (['catalog', 'orders', 'support'] as $role) {
        same(403, signIn($role)->send('GET', '/admin/whatsapp/log')['status'], $role);
    }
});

test('no key was written down anywhere', static function (): void {
    $text = writtenDown() . json_encode(Db::all('SELECT * FROM whatsapp_rules'));
    foreach ([WA_KEY, WA_SECRET, 'private words'] as $secret) {
        check(!str_contains($text, $secret), "found $secret");
    }
});
