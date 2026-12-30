<?php
declare(strict_types=1);

namespace Gimt\Store\Enquiries;

use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\RateLimiter;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Email\People;
use Gimt\Support\Hooks;
use Gimt\Support\MailTemplates;

final class EnquiryController
{
    /** Answers the same whether or not the address was already on the list. */
    public function subscribe(Request $request): Response
    {
        $input = Enquiry::read($request, 'newsletter', ['email' => 'required|email', 'name' => 'string|max:120', 'source' => 'string|max:40']);
        if ($input !== null) {
            $isNews = Db::exec(
                "INSERT INTO newsletter_subscribers (email, source, unsubscribe_token) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE status = 'subscribed'",
                [$input['email'], $input['source'], bin2hex(random_bytes(20))],
            ) > 0;
            if ($input['name'] !== null) {
                // Anybody can enter somebody else's address, so a name that is there stays.
                Db::exec('UPDATE newsletter_subscribers SET name = ? WHERE email = ? AND name IS NULL', [$input['name'], $input['email']]);
            }
            if ($isNews) {
                Hooks::fire('newsletter.subscribed', $input['email'], $input['source']);
            }
        }
        return self::message('Thank you for subscribing. We will send you offers and new arrivals.');
    }

    /** Links of old newsletters. Ends all offers, also those agreed to in the account. */
    public function unsubscribe(Request $request): Response
    {
        $input = $request->validate(['token' => 'required|string|max:80']);
        RateLimiter::hit('unsubscribe', $request->ip(), 30, 3600);
        $email = Db::value('SELECT email FROM newsletter_subscribers WHERE unsubscribe_token = ?', [$input['token']])
            ?? throw ApiException::validation(message: 'This unsubscribe link is not valid. Please use the link in our latest e-mail.');
        People::unsubscribe($email);
        return self::message('You have been unsubscribed. You will not receive offers or our newsletter any more.');
    }

    public function contact(Request $request): Response
    {
        $input = Enquiry::read($request, 'contact', [
            'name' => 'required|string|min:2|max:120',
            'email' => 'required|email',
            'phone' => 'phone',
            'subject' => 'required|string|max:160',
            'message' => 'required|text|min:5|max:5000',
            'order_number' => 'string|max:20',
        ]);
        if ($input !== null) {
            Db::tx(static function () use ($input): void {
                Db::insert('contact_messages', $input);
                Enquiry::alertStaff('contact', "New message from {$input['name']}", $input['subject'], '/admin/messages', [
                    'From' => "{$input['name']} <{$input['email']}>",
                    'Phone' => $input['phone'],
                    'Order' => $input['order_number'],
                    'Subject' => $input['subject'],
                    'Message' => mb_strimwidth($input['message'], 0, 1000, '…'),
                ]);
                Enquiry::confirm($input['email'], MailTemplates::contactReceived());
            });
        }
        return self::message('Thank you for writing to us. Our support team will reply to your e-mail soon.');
    }

    public function vendor(Request $request): Response
    {
        $input = Enquiry::read($request, 'vendor', [
            'company' => 'required|string|min:2|max:160',
            'contact_name' => 'required|string|min:2|max:120',
            'email' => 'required|email',
            'phone' => 'required|phone',
            'gstin' => 'gstin',
            'address' => 'string|max:300',
            'city' => 'required|string|max:80',
            'state' => 'required|string|max:60',
            'supplies' => 'required|string|max:300',
            'message' => 'text|max:3000',
        ]);
        if ($input !== null) {
            Db::tx(static function () use ($input): void {
                Db::insert('vendors', $input);
                Enquiry::alertStaff('vendor', "Vendor application: {$input['company']}", $input['supplies'], '/admin/vendors?status=applied', [
                    'Company' => $input['company'],
                    'Contact' => "{$input['contact_name']}, {$input['phone']}, {$input['email']}",
                    'City' => "{$input['city']}, {$input['state']}",
                    'GSTIN' => $input['gstin'],
                    'Supplies' => $input['supplies'],
                ]);
                Enquiry::confirm($input['email'], MailTemplates::vendorApplied());
            });
        }
        return self::message('Thank you for applying. Our team will review your details and contact you.');
    }

    private static function message(string $text): Response
    {
        return Response::json(['message' => $text]);
    }
}
