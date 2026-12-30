<?php
declare(strict_types=1);

use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Support\Mailer;
use Gimt\Support\MailTemplates;

$order = ['id' => 1, 'order_number' => 'GIMT1001', 'invoice_number' => 'GS/2026-27/000001', 'contact_name' => 'Asha <b>', 'payment_method' => 'cod', 'has_physical' => 1, 'coupon_discount' => '50.00',
    'shipping_total' => '0.00', 'cod_fee' => '40.00', 'grand_total' => '124832.00', 'ship_line1' => '12 MG Road', 'ship_line2' => null, 'ship_landmark' => null, 'ship_city' => 'Delhi', 'ship_state' => 'Delhi', 'ship_pincode' => '110001'];
$quote = ['quote_number' => 'BQ1001', 'contact_name' => 'Principal', 'institution_name' => 'DPS', 'requirement' => 'Books', 'quote_message' => "Hello\nthere", 'quoted_amount' => '5000.00', 'quote_valid_until' => '2027-01-31', 'user_id' => 1];

test('every template renders and escapes', static function () use ($order, $quote): void {
    $items = [['name' => '<i>Polity</i>', 'qty' => 2, 'price' => '799.00']];
    foreach ([
        MailTemplates::welcome('http://x/verify?token=abc'), MailTemplates::verifyEmail('http://x'), MailTemplates::resetPassword('Asha <b>', 'http://x'),
        MailTemplates::orderPlaced($order, $items), MailTemplates::paymentReceived($order), MailTemplates::orderStatus($order, 'cancelled', 'You asked us to <b>'),
        MailTemplates::shipped($order, ['courier' => 'Delhivery', 'tracking_number' => '<b>', 'tracking_url' => null, 'eta' => '2026-12-31']), MailTemplates::ebookReady($order, ['<b>One']),
        MailTemplates::refund($order, '99.50', '<b>'), MailTemplates::quoteReceived('BQ1001'), MailTemplates::quoteSent($quote, [['description' => '<b>', 'qty' => 5, 'quoted_price' => '10.00']]),
        MailTemplates::contactReceived(), MailTemplates::vendorApplied(), MailTemplates::staffAlert('New order', ['Order' => '<b>'], '/admin/orders/1'),
    ] as $mail) {
        check($mail['subject'] !== '' && !preg_match('/<(b|i)>/', $mail['html']), $mail['subject']);
    }
    $html = MailTemplates::orderPlaced($order, $items)['html'];
    foreach (['₹1,24,832', '₹1,598', '12 MG Road', 'Free', '-₹50'] as $expected) {
        check(str_contains($html, $expected), "$expected is missing");
    }
});

test('the queue is delivered once and forgets its tokens', static function (): void {
    Db::exec('DELETE FROM email_outbox');
    $id = Mailer::queue('asha@example.in', "Asha\r\nBcc: x@y.z", MailTemplates::resetPassword('Asha', 'http://x/reset-password?token=SECRET123'));
    same(['sent' => 1, 'failed' => 0], Mailer::sendQueued());
    same(['sent' => 0, 'failed' => 0], Mailer::sendQueued());
    $row = Db::one('SELECT status, attempts, html FROM email_outbox WHERE id = ?', [$id]);
    same(['sent', 1, false], [$row['status'], $row['attempts'], str_contains($row['html'], 'SECRET123')]);
    check(glob(Config::storage('logs/mail/*.html')) !== [], 'the log driver wrote nothing');
});

test('a dead mail server costs no attempts, a refused message is given up in the end', static function (): void {
    Config::override(['mail.driver' => 'smtp', 'smtp.host' => '127.0.0.1', 'smtp.port' => '1']);
    $id = Mailer::queue('asha@example.in', null, MailTemplates::vendorApplied());
    $state = static fn (): array => array_values(Db::one('SELECT status, attempts FROM email_outbox WHERE id = ?', [$id]));
    Mailer::sendQueued();
    same(['queued', 0], $state());
    Db::exec('UPDATE email_outbox SET created_at = NOW() - INTERVAL 11 MINUTE WHERE id = ?', [$id]);
    Mailer::sendQueued();
    same([['queued', 0], '/admin/settings/email'], [$state(), Db::value("SELECT link FROM notifications WHERE title = 'E-mails are not being sent'")], 'staff hear about it after ten minutes');
    // Delivery itself fails: the log folder cannot be created below a file.
    file_put_contents(Config::storage('blocked'), '');
    Config::override(['mail.driver' => 'log', 'paths.storage' => Config::storage('blocked')]);
    Db::exec('UPDATE email_outbox SET attempts = 5 WHERE id = ?', [$id]);
    Mailer::sendQueued();
    Config::override(['paths.storage' => dirname(Config::storage())]);
    same(['failed', 6], $state());
    unlink(Config::storage('blocked'));
});
