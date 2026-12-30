<?php
declare(strict_types=1);

namespace Gimt\Messaging;

use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Support\Phone;

/**
 * Who may get WhatsApp messages. Order updates need the yes given for that order, everything else the marketing consent
 * of the account, and a number on the opt-out list gets nothing. Every yes and no is kept as proof.
 */
final class WhatsAppConsent
{
    private const NO_ORDER_CONSENT = 'No consent: the customer did not ask for updates about this order on WhatsApp.';
    private const NO_MARKETING_CONSENT = 'No consent: the customer has not agreed to offers and tips on WhatsApp.';
    private const OPTED_OUT = 'This number is on the opt-out list.';

    /**
     * Why this message must not be sent, or null. Asked when a message is queued and again just before it leaves.
     *
     * @param 'order'|'marketing'|'staff'|'test' $purpose
     */
    public static function refusal(string $purpose, string $phone, ?int $userId, ?int $orderId): ?string
    {
        if (Db::value('SELECT 1 FROM whatsapp_opt_outs WHERE phone = ?', [$phone]) !== null) {
            return self::OPTED_OUT;
        }
        if ($purpose === 'order' && $orderId !== null && !Db::value('SELECT whatsapp_opt_in FROM orders WHERE id = ?', [$orderId])) {
            return self::NO_ORDER_CONSENT;
        }
        if ($purpose === 'marketing') {
            // The consent belongs to the number of the account, not to whoever a parcel was sent to.
            if (Db::value("SELECT 1 FROM users WHERE id = COALESCE(?, id) AND phone = ? AND whatsapp_marketing_opt_in = 1 AND status = 'active' LIMIT 1", [$userId, Phone::parse($phone)]) === null) {
                return self::NO_MARKETING_CONSENT;
            }
        }
        return null;
    }

    /** The answer given at checkout: for this order, and as the suggestion for the next one. Call inside the transaction. */
    public static function atCheckout(array $user, array $order): void
    {
        $isGranted = (bool) $order['whatsapp_opt_in'];
        if ($isGranted || $user['whatsapp_opt_in']) {
            Db::update('users', ['whatsapp_opt_in' => $isGranted], ['id' => $user['id']]);
            self::record($user['id'], $order['contact_phone'], 'orders', $isGranted, "Checkout {$order['order_number']}");
        }
    }

    /**
     * A change in the profile, a new number included. A yes to order updates also counts for orders that are still on
     * their way, a no for every order: refunds are announced long after an order has ended.
     *
     * @param array $user row of users before the change
     * @param array $input may hold whatsapp_opt_in, whatsapp_marketing_opt_in and phone
     */
    public static function inProfile(array $user, array $input): void
    {
        $phone = $input['phone'] ?? $user['phone'];
        foreach (['whatsapp_opt_in' => 'orders', 'whatsapp_marketing_opt_in' => 'marketing'] as $column => $kind) {
            $before = (bool) $user[$column];
            $after = $input[$column] ?? $before;
            if ($after === $before && ($phone === $user['phone'] || !$after)) {
                continue;
            }
            if ($phone === null) {
                throw ApiException::validation(['phone' => 'Enter your mobile number to get messages on WhatsApp.']);
            }
            self::record($user['id'], $phone, $kind, $after, 'Profile');
            if ($kind === 'orders' && $after !== $before) {
                Db::exec('UPDATE orders SET whatsapp_opt_in = ? WHERE user_id = ?' . ($after ? " AND status NOT IN ('delivered', 'cancelled', 'returned')" : ''), [$after, $user['id']]);
            }
        }
    }

    /** @param 'orders'|'marketing' $kind */
    public static function record(?int $userId, string $phone, string $kind, bool $isGranted, string $source): void
    {
        Db::insert('whatsapp_consents', [
            'user_id' => $userId,
            'phone' => Phone::e164($phone) ?? mb_substr($phone, 0, 20),
            'kind' => $kind,
            'is_granted' => $isGranted,
            'source' => mb_substr($source, 0, 60),
        ]);
    }

    /** Writes a new yes to the contact in Snapkio, once, unless a no has followed. A key without that right is no reason not to send. */
    public static function share(Snapkio $snapkio, string $phone): void
    {
        $consent = Db::one(
            'SELECT c.id, c.source, u.name FROM whatsapp_consents c LEFT JOIN users u ON u.id = c.user_id WHERE c.phone = ? AND c.is_granted = 1 AND c.shared_at IS NULL
               AND NOT EXISTS (SELECT 1 FROM whatsapp_consents n WHERE n.phone = c.phone AND n.kind = c.kind AND n.id > c.id AND n.is_granted = 0) ORDER BY c.id DESC LIMIT 1',
            [$phone],
        );
        if ($consent === null) {
            return;
        }
        Db::exec('UPDATE whatsapp_consents SET shared_at = NOW() WHERE phone = ? AND shared_at IS NULL', [$phone]);
        try {
            $snapkio->createContact($phone, $consent['name'], $consent['source']);
        } catch (SnapkioException) {
            // Known contacts are refused as well, and sending has its own error handling.
        }
    }
}
