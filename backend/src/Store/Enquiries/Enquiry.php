<?php
declare(strict_types=1);

namespace Gimt\Store\Enquiries;

use Gimt\Core\RateLimiter;
use Gimt\Core\Request;
use Gimt\Support\Mailer;
use Gimt\Support\MailTemplates;
use Gimt\Support\Notifier;
use Gimt\Support\Settings;

/** What every public form shares: spam protection and telling both sides. */
final class Enquiry
{
    /**
     * Validates a public form. "website" is a hidden field that only bots fill in: the caller then answers as usual
     * and stores nothing (null). Limited per address and per e-mail, because each enquiry sends a mail.
     */
    public static function read(Request $request, string $form, array $rules): ?array
    {
        $input = $request->validate($rules + ['website' => 'text']);
        if ($input['website'] !== null) {
            return null;
        }
        RateLimiter::hit($form, $request->ip(), 10, 3600);
        RateLimiter::hit("$form-email", $input['email'], 5, 3600);
        unset($input['website']);
        return $input;
    }

    /**
     * Queues the automatic reply. Nobody has checked that the address belongs to the sender, so the mail must not repeat
     * anything they typed, not even a name: the store would send a stranger's text and links to any address. Callers
     * give the templates fixed words instead; staff see the rest in their alert.
     */
    public static function confirm(string $email, array $mail): void
    {
        Mailer::queue($email, null, $mail);
    }

    /** @param array<string, string|null> $facts label => value for the staff e-mail */
    public static function alertStaff(string $type, string $title, string $body, string $adminPath, array $facts): void
    {
        Notifier::add($type, $title, $body, $adminPath);
        Mailer::queue(Settings::get('support_email'), Settings::get('store_name'), MailTemplates::staffAlert($title, array_map('strval', $facts), $adminPath));
    }
}
