<?php
declare(strict_types=1);

use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Store\Payments\CashfreeGateway;
use Gimt\Store\Payments\PaymentService;
use Gimt\Support\Integrations;
use Gimt\Support\Settings;

require_once __DIR__ . '/integrations_fixtures.php';
require_once __DIR__ . '/commerce_support.php';

const CF_SECRET = 'cfsk_ma_test_0123456789abcdef_WXYZ';

$log = Config::storage('cashfree-keys.log');
$port = startStub(static fn (int $port): array => ['-S', "127.0.0.1:$port", __DIR__ . '/commerce_cashfree_stub.php'], ['STUB_LOG' => $log]);
shop();
PaymentService::useGateway(null);
Config::override(['cashfree.app_id' => '', 'cashfree.secret_key' => '', 'cashfree.api' => "http://127.0.0.1:$port", 'cashfree.api_version' => '2026-01-01']);

$owner = signIn('super_admin');
$page = '/admin/settings/payments';
$form = ['app_id' => 'TEST123', 'secret_key' => CF_SECRET, 'mode' => 'sandbox', 'methods' => ['upi', 'cards'], 'is_active' => true];
$requests = static fn (): array => array_map(static fn (string $line): array => json_decode($line, true), file($log));

test('checking keys creates nothing and tells right from wrong', static function () use ($owner, $page, $form, $requests): void {
    $good = $owner->send('POST', "$page/check", $form);
    same([200, true], [$good['status'], $good['data']['ok']], $good['data']['message']);
    ['method' => $method, 'path' => $path, 'headers' => $headers] = $requests()[0];
    same(['GET', 'TEST123', '2026-01-01'], [$method, $headers['x-client-id'], $headers['x-api-version']]);
    check(str_starts_with($path, '/orders/check-'), $path);
    $bad = $owner->send('POST', "$page/check", ['secret_key' => 'wrong-one'] + $form)['data'];
    check(!$bad['ok'] && str_contains($bad['message'], 'refuses these keys') && !str_contains($bad['message'], 'wrong-one'), $bad['message']);
    Config::override(['cashfree.api' => 'http://127.0.0.1:9']);
    same('Cashfree did not answer. Please try again in a moment.', $owner->send('POST', "$page/check", $form)['data']['message']);
});

test('keys from the panel are stored encrypted, open online payment and reach Cashfree', static function () use ($owner, $page, $form, $port, $requests): void {
    Config::override(['cashfree.api' => "http://127.0.0.1:$port"]);
    same([false, true], [Settings::cashfreeActive(), Settings::site()['payment_simulator']]);
    $saved = $owner->send('PUT', $page, $form);
    same([200, 'WXYZ', ['upi', 'cards'], false], [$saved['status'], $saved['data']['connection']['secret_key_ending'], $saved['data']['settings']['methods'], $saved['data']['is_simulated']]);
    check(!str_contains($saved['response']->content(), CF_SECRET) && !str_contains(json_encode(Db::all('SELECT * FROM integrations')), CF_SECRET), 'the secret is readable');
    same([true, false], [Settings::site()['online_payment_enabled'], Settings::site()['payment_simulator']]);

    $order = ['id' => 'GIMT1-1', 'amount' => 10000, 'currency' => 'INR', 'order_number' => 'GIMT1', 'expires_at' => '2026-12-27T11:00:00+05:30', 'customer_id' => 'c1', 'name' => 'Asha', 'email' => 'a@example.com', 'phone' => '9876543210'];
    (new CashfreeGateway())->createOrder($order);
    $sent = $requests()[count($requests()) - 1];
    same([CF_SECRET, 'upi,cc,dc,ccc,ppc'], [$sent['headers']['x-client-secret'], $sent['body']['order_meta']['payment_methods']]);
    $owner->send('PUT', $page, ['methods' => array_keys(CashfreeGateway::METHODS), 'secret_key' => ''] + $form);
    (new CashfreeGateway())->createOrder($order);
    check(!isset($requests()[count($requests()) - 1]['body']['order_meta']['payment_methods']), 'all methods means no limit');
});

test('the checkout names the ways to pay that are switched on', static function () use ($owner, $page, $form): void {
    $shopper = new Shopper();
    $shopper->fill([makeProduct() => 1]);
    $online = static function (array $methods) use ($owner, $page, $form, $shopper): array {
        same(200, $owner->send('PUT', $page, ['methods' => $methods, 'mode' => 'production'] + $form)['status']);
        ['methods' => $offered, 'description' => $text] = $shopper->send('POST', '/checkout/quote', ['address_id' => $shopper->address])['data']['payment_options'][0];
        return [$offered, $text];
    };
    same([['upi'], 'UPI, secured by Cashfree.'], $online(['upi']));
    same([['cards', 'netbanking'], 'Cards and net banking, secured by Cashfree.'], $online(['netbanking', 'cards']));
    same('UPI, cards, net banking, wallets, pay later and EMI, secured by Cashfree.', $online(array_keys(CashfreeGateway::METHODS))[1]);
    Integrations::remove('cashfree');
    Config::override(['cashfree.app_id' => 'ENV', 'cashfree.secret_key' => CF_SECRET]);
    $option = $shopper->send('POST', '/checkout/quote', ['address_id' => $shopper->address])['data']['payment_options'][0];
    same([['upi', 'cards', 'netbanking', 'wallets'], 'UPI, cards, net banking and wallets, secured by Cashfree.'], [$option['methods'], $option['description']], 'keys from .env say nothing about the ways to pay');
    Config::override(['cashfree.app_id' => '', 'cashfree.secret_key' => '']);
    $owner->send('PUT', $page, $form);
    check(str_ends_with($online = $shopper->send('POST', '/checkout/quote', ['address_id' => $shopper->address])['data']['payment_options'][0]['description'], 'in test mode: no real money is taken.'), $online);
});

test('test and live mode never share a secret', static function () use ($owner, $page, $form): void {
    foreach ([['mode' => 'production'], ['app_id' => 'OTHER']] as $change) {
        $answer = $owner->send('PUT', $page, $change + ['secret_key' => ''] + $form);
        same([422, ['secret_key']], [$answer['status'], array_keys($answer['error']['fields'])]);
    }
    same(422, $owner->send('PUT', $page, ['methods' => []] + $form)['status']);
    same(422, $owner->send('PUT', $page, ['methods' => ['gold']] + $form)['status']);
    same(['sandbox', CF_SECRET], [CashfreeGateway::mode(), Integrations::cashfree()['secret_key']]);
});

test('an order its own account does not know counts as closed, so a new attempt starts', static function (): void {
    same(['state' => 'closed', 'payment' => null], (new CashfreeGateway())->status('NEVER-OPENED'));
});

test('switched off, nobody can pay, but earlier payments can still be settled', static function () use ($owner, $page, $form): void {
    same(200, $owner->send('PUT', $page, ['is_active' => false, 'secret_key' => ''] + $form)['status']);
    same([false, false, true], [Settings::site()['online_payment_enabled'], Settings::paymentSimulator(), Settings::cashfreeConfigured()]);
    same('success', (new CashfreeGateway())->refundStatus('PAID-1', 'R1')['status']);
    $body = '{"type":"OTHER","data":{}}';
    $time = (string) time();
    $signed = base64_encode(hash_hmac('sha256', $time . $body, CF_SECRET, true));
    $send = static fn (string $signature): int => Gimt\Core\App::handle(new Gimt\Core\Request('POST', '/api/v1/webhooks/cashfree', headers: ['x-webhook-timestamp' => $time, 'x-webhook-signature' => $signature], raw: $body))->status;
    same([200, 401], [$send($signed), $send('bm9wZQ==')]);
    $webhook = $owner->send('GET', $page)['data']['webhook'];
    same(['OTHER', true, false], [$webhook['last']['type'], $webhook['last']['ok'], $webhook['refused_at'] === null]);
});

test('the success rate counts orders, not attempts', static function () use ($owner, $page): void {
    Db::exec('DELETE FROM payments');
    $buyer = Db::insert('users', ['name' => 'Buyer', 'email' => 'rate@ops.test', 'password_hash' => '!']);
    $line = [[makeProduct(), '100', 1, '0', null, null, '0']];
    foreach ([['placed', ['failed', 'success']], ['cancelled', ['failed']], ['pending_payment', ['created']], ['placed', ['refunded']], ['cancelled', ['expired']]] as [$status, $attempts]) {
        $order = makeOrder($buyer, $line, ['status' => $status, 'payment_method' => 'cashfree']);
        foreach ($attempts as $n => $attempt) {
            Db::insert('payments', ['order_id' => $order, 'gateway' => 'cashfree', 'gateway_order_id' => "R$order-$n", 'amount' => '100', 'status' => $attempt, 'error_message' => $attempt === 'failed' ? 'Declined by the bank.' : null]);
        }
    }
    same(['days' => 30, 'orders' => 4, 'paid' => 2, 'success_rate' => 50, 'failures' => [['reason' => 'Declined by the bank.', 'count' => 2]]], $owner->send('GET', $page)['data']['stats']);
});

test('only a super admin changes, checks or gets a hint of the keys', static function () use ($page, $form): void {
    $manager = signIn('manager');
    $seen = $manager->send('GET', $page)['data']['connection'];
    same([true, null], [$seen['has_secret_key'], $seen['secret_key_ending']]);
    foreach ([['PUT', ''], ['DELETE', ''], ['POST', '/check']] as [$method, $path]) {
        same(403, $manager->send($method, "$page$path", $form)['status']);
        same(403, signIn('accounts')->send($method, "$page$path", $form)['status']);
    }
});

test('keys can be removed, and none was written down anywhere', static function () use ($owner, $page): void {
    same([false, false], [($gone = $owner->send('DELETE', $page)['data']['connection'])['is_saved'], $gone['has_secret_key']]);
    $text = writtenDown();
    check(!str_contains($text, CF_SECRET) && str_contains($text, 'Saved the Cashfree account'), 'log or audit');
});

test('without an APP_KEY nothing is saved, and the owner is told why', static function () use ($owner, $page, $form): void {
    Config::override(['app.key' => '']);
    $answer = $owner->send('PUT', $page, $form);
    Config::override(['app.key' => str_repeat('ab', 32)]);
    same([409, 0], [$answer['status'], Db::value('SELECT COUNT(*) FROM integrations')]);
    check(str_contains($answer['error']['message'], 'key:generate') && !str_contains($answer['error']['message'], CF_SECRET), $answer['error']['message']);
});

test('a changed APP_KEY switches the service off instead of breaking the shop', static function () use ($owner, $page, $form): void {
    $owner->send('PUT', $page, $form);
    Config::override(['app.key' => str_repeat('cd', 32)]);
    Integrations::flush();
    same([false, false], [Settings::cashfreeConfigured(), Settings::site()['online_payment_enabled']]);
    same(200, $owner->send('GET', $page)['status']);
});

test('the overview tells switched off, refused and missing keys apart', static function () use ($owner): void {
    $state = static fn (): array => array_map(
        static fn (string $name): array => array_values(array_intersect_key($owner->send('GET', '/admin/settings')['data']['integrations'][$name], ['configured' => 1, 'is_saved' => 1, 'is_refused' => 1])),
        ['cashfree', 'whatsapp'],
    );
    Integrations::remove('cashfree');
    Integrations::remove('snapkio');
    same([[false, false, false], [false, false, false]], $state());
    $save = static function (bool $on): void {
        Integrations::save('cashfree', ['app_id' => 'TEST123', 'mode' => 'sandbox'], ['secret_key' => CF_SECRET], $on);
        Integrations::save('snapkio', ['phone_number_id' => 'n1'], ['api_key' => 'sk_live_overview'], $on);
    };
    $save(true);
    same([[true, true, false], [true, true, false]], $state());
    Integrations::checked('cashfree', false, 'Wrong keys');
    Integrations::checked('snapkio', false, 'Wrong key');
    same([[true, true, true], [true, true, true]], $state());
    $save(false);
    Integrations::checked('cashfree', false, 'Wrong keys');
    same([[false, true, false], [false, true, false]], $state(), 'keys that are not in use need no attention');
    Integrations::remove('cashfree');
    Integrations::remove('snapkio');
});
