<?php
declare(strict_types=1);

use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Messaging\WhatsAppConsent;
use Gimt\Messaging\WhatsAppEvents;

require_once __DIR__ . '/integrations_fixtures.php';

$log = Config::storage('snapkio-contract.log');
$port = startStub(static fn (int $port): array => ['-S', "127.0.0.1:$port", __DIR__ . '/integrations_snapkio_stub.php'], ['STUB_LOG' => $log]);
Config::override(['snapkio.api' => "http://127.0.0.1:$port"]);

test('every answer has exactly the shape of its TypeScript interface', static function (): void {
    $owner = signIn('super_admin');
    $send = static fn (string $method, string $path, ?array $body = null): array => $owner->send($method, "/admin$path", $body);
    $buyer = Db::insert('users', ['name' => 'Contract Buyer', 'email' => 'contract@integrations.test', 'phone' => '9876543210', 'password_hash' => '!']);
    $order = makeOrder($buyer, [[makeProduct(['image' => 'products/a.webp']), '100.00', 1, '18', '9608', '60.00', '0']], ['payment_method' => 'cashfree']);
    Db::insert('payments', ['order_id' => $order, 'gateway' => 'cashfree', 'gateway_order_id' => 'CON-1', 'amount' => '118.00', 'status' => 'failed', 'error_message' => 'Bank refused']);
    Db::insert('email_outbox', ['to_email' => 'a@integrations.test', 'subject' => 'Hello', 'html' => '<p>x</p>', 'text' => 'x']);
    WhatsAppConsent::record($buyer, '9876543210', 'orders', true, 'Checkout');
    $message = ['purpose' => 'order', 'phone' => '+919876543210', 'template' => 't', 'language' => 'en', 'user_id' => $buyer, 'order_id' => $order];
    Db::insert('whatsapp_outbox', $message + ['event' => 'order_placed', 'body' => ['Asha', '₹118.00'], 'status' => 'failed', 'reason' => 'Refused', 'idempotency_key' => 'contract-1']);
    Db::insert('whatsapp_outbox', $message + ['event' => 'order_shipped', 'body' => [], 'status' => 'queued', 'idempotency_key' => 'contract-2', 'next_at' => date('Y-m-d H:i:s')]);

    $rule = WhatsAppEvents::find('cart_abandoned');
    $send('POST', '/whatsapp/opt-outs', ['phone' => '9876500000', 'note' => 'Wrote stop']);
    matchesTypes([
        ['EmailServer', $send('GET', '/settings/email')],
        ['EmailServer', $send('PUT', '/settings/email', ['provider' => 'custom', 'host' => '127.0.0.1', 'port' => 2525, 'encryption' => 'none', 'user' => 'u', 'pass' => 'secret-pass', 'from' => 'shop@integrations.test', 'from_name' => 'Shop', 'reply_to' => '', 'is_active' => false])],
        ['QueuedMail[]', $send('GET', '/settings/email/queue')],
        ['PaymentSettings', $send('GET', '/settings/payments')],
        ['PaymentSettings', $send('PUT', '/settings/payments', ['app_id' => 'TEST_APP', 'secret_key' => 'cfsk_test_contract', 'mode' => 'sandbox', 'methods' => ['upi'], 'is_active' => true])],
        ['WhatsAppOverview', $send('GET', '/whatsapp')],
        ['WhatsAppOverview', $send('PUT', '/whatsapp/connection', ['api_key' => 'sk_live_contract_0123456789', 'webhook_secret' => 'whsec_0123456789abcdef', 'phone_number_id' => '1f0c2d3e-4a5b-6c7d-8e9f-0a1b2c3d4e5f', 'staff_phones' => ['9999900001'], 'is_active' => true])],
        ['CheckResult', $send('POST', '/whatsapp/check', ['api_key' => ''])],
        ['WhatsAppTemplate[]', $send('GET', '/whatsapp/templates')],
        ['WhatsAppRule[]', $send('GET', '/whatsapp/rules')],
        ['WhatsAppRule', $send('PUT', '/whatsapp/rules/cart_abandoned', ['is_active' => true, 'template' => $rule['template'], 'language' => 'en', 'delay_hours' => 5, 'params' => array_map(static fn (string $key): array => ['type' => 'value', 'value' => $key], $rule['params'])])],
        ['WhatsAppMessage[]', $send('GET', '/whatsapp/log')],
        ['WhatsAppConsentEntry[]', $send('GET', '/whatsapp/consents')],
        ['WhatsAppOptOut[]', $send('GET', '/whatsapp/opt-outs')],
    ]);
});
