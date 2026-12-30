<?php
declare(strict_types=1);

namespace Gimt\Support;

use Gimt\Core\Config;
use Gimt\Email\Context;
use Gimt\Email\Templates;

/**
 * Every e-mail the store sends by itself. Each method returns ['subject', 'html', 'text'] for Mailer::queue(). How the
 * mails look is decided by their designs (Email\Templates), which the owner can edit; this class supplies the data.
 * $order, $quote and items are database rows (orders, order_items, bulk_quotes, bulk_quote_items).
 */
final class MailTemplates
{
    // Mails to addresses nobody has confirmed yet carry no typed text: anyone can enter a stranger's address in a public form.
    // Their designs are offered no such variables either, see "templates" in config/email.php.

    public static function welcome(string $verifyUrl): array
    {
        return self::secure('welcome', new Context(), $verifyUrl, 'This link works for 3 days. If you did not create an account, you can ignore this e-mail.');
    }

    public static function verifyEmail(string $verifyUrl): array
    {
        return self::secure('verify_email', new Context(), $verifyUrl, 'This link works for 3 days. If you did not ask for it, you can ignore this e-mail.');
    }

    public static function resetPassword(string $name, string $resetUrl): array
    {
        return self::secure('reset_password', (new Context())->person($name), $resetUrl, 'This link works once, for 1 hour. If you did not ask for it, you can ignore this e-mail: your password stays as it is.');
    }

    public static function orderPlaced(array $order, array $items): array
    {
        return Templates::render('order_placed', (new Context())->order($order, $items));
    }

    public static function paymentReceived(array $order): array
    {
        return Templates::render('payment_received', (new Context())->order($order));
    }

    /** For every status except shipped, which has its own method. */
    public static function orderStatus(array $order, string $status, ?string $message = null): array
    {
        return Templates::render("order_$status", (new Context())->order(['status' => $status] + $order)->with(['status_message' => $message]));
    }

    /** @param array $shipment row of shipments */
    public static function shipped(array $order, array $shipment, ?string $message = null): array
    {
        return Templates::render('order_shipped', (new Context())->order(['status' => 'shipped'] + $order)->shipment($shipment)->with(['status_message' => $message]));
    }

    /** @param list<string> $titles */
    public static function ebookReady(array $order, array $titles): array
    {
        return Templates::render('ebook_ready', (new Context())->order($order)->with([], ['titles' => $titles]));
    }

    /** @param string $decision approved or rejected. $return: product_id and name of the item */
    public static function returnDecision(array $order, array $return, string $decision, ?string $message = null): array
    {
        $context = $return['product_id'] === null ? new Context() : (new Context())->product($return['product_id']);
        return Templates::render("return_$decision", $context->order($order)->with(['product_name' => $return['name'], 'status_message' => $message]));
    }

    public static function refund(array $order, string|float $amount, ?string $reason = null): array
    {
        return Templates::render('refund', (new Context())->order($order)->with(['refund_amount' => Context::money($amount), 'refund_reason' => $reason]));
    }

    public static function quoteReceived(string $quoteNumber): array
    {
        return Templates::render('quote_received', (new Context())->with(['quote_number' => $quoteNumber]));
    }

    public static function quoteSent(array $quote, array $items = []): array
    {
        return Templates::render('quote_sent', (new Context())->quote($quote, $items));
    }

    public static function contactReceived(): array
    {
        return Templates::render('contact_received', new Context());
    }

    public static function vendorApplied(): array
    {
        return Templates::render('vendor_applied', new Context());
    }

    /**
     * Internal alert for staff, e.g. a new order to order_alert_email.
     *
     * @param array<string, ?string> $facts label => value; empty ones are left out
     */
    public static function staffAlert(string $title, array $facts, string $adminPath): array
    {
        return Templates::render('staff_alert', (new Context())->with(['alert_title' => $title, 'admin_url' => Config::url($adminPath)], ['facts' => $facts]));
    }

    public static function staffInvite(string $name, string $role, string $passwordUrl, int $days): array
    {
        $context = (new Context())->person($name)->with(['staff_role' => $role]);
        return self::secure('staff_invite', $context, $passwordUrl, "This link works once, for $days days. Afterwards, log in at " . Config::url('/admin/login') . '.');
    }

    /** Mails with a secure link: $safety stands below the button whatever the owner writes. */
    private static function secure(string $key, Context $context, string $url, string $safety): array
    {
        return Templates::render($key, $context->with(['action_url' => $url], ['safety' => $safety]));
    }
}
