<?php
declare(strict_types=1);

namespace Gimt\Email;

use Gimt\Core\Db;

/**
 * One e-mail address: its consent to offers, and the limits that protect it. The consent has two homes: the account
 * (users.marketing_opt_in) and the newsletter list. A yes in either is enough; a no clears both, so a yes that is there
 * was always given later than the last no.
 */
final class People
{
    /** Mails in a row that could not be delivered; after that the address gets no offers any more. */
    public const MAX_FAILURES = 3;

    /**
     * @return array{email: string, user_id: ?int, name: ?string, phone: ?string} name: only when the address is confirmed.
     *         Anyone can open an account with somebody else's address, and a "name" may be a sentence with a link.
     */
    public static function find(string $email, ?int $userId = null): array
    {
        $user = Db::one('SELECT id, email, name, phone, email_verified_at FROM users WHERE ' . ($userId === null ? 'email = ?' : 'id = ?'), [$userId ?? $email]);
        return [
            'email' => $user['email'] ?? $email,
            'user_id' => $user['id'] ?? null,
            'name' => ($user['email_verified_at'] ?? null) === null ? null : $user['name'],
            'phone' => $user['phone'] ?? null,
        ];
    }

    /** Why this address must not get offers at the moment, or null. */
    public static function refusal(string $email): ?string
    {
        $person = Db::one(
            "SELECT u.status, COALESCE(u.marketing_opt_in, 0) = 1 OR COALESCE(n.status = 'subscribed', 0) AS has_agreed, COALESCE(e.failures, 0) AS failures
             FROM (SELECT ? AS email) p LEFT JOIN users u ON u.email = p.email LEFT JOIN newsletter_subscribers n ON n.email = p.email LEFT JOIN email_people e ON e.email = p.email",
            [$email],
        );
        return match (true) {
            $person['status'] === 'blocked' => 'The account is blocked.',
            !$person['has_agreed'] => 'No consent: this person has not agreed to offers, or has unsubscribed.',
            $person['failures'] >= self::MAX_FAILURES => 'Earlier mails to this address could not be delivered.',
            default => null,
        };
    }

    public static function hasConsent(string $email): bool
    {
        return Db::value("SELECT 1 FROM newsletter_subscribers WHERE email = ? AND status = 'subscribed' UNION ALL SELECT 1 FROM users WHERE email = ? AND marketing_opt_in = 1 LIMIT 1", [$email, $email]) !== null;
    }

    /** refusal() including the weekly limit. Call inside a transaction: the address stays locked until its end. */
    public static function refusalNow(string $email): ?string
    {
        self::lock($email);
        $refusal = self::refusal($email);
        if ($refusal !== null) {
            return $refusal;
        }
        $cap = Brand::rules()['weekly_cap'];
        $count = Db::value('SELECT COUNT(*) FROM email_sends WHERE email = ? AND is_marketing = 1 AND created_at > NOW() - INTERVAL 7 DAY', [$email]);
        return $count >= $cap ? "Has already had $count marketing " . ($count === 1 ? 'mail' : 'mails') . ' in 7 days.' : null;
    }

    public static function lock(string $email): void
    {
        Db::exec('INSERT INTO email_people (email) VALUES (?) ON DUPLICATE KEY UPDATE email = email', [$email]);
        Db::value('SELECT email FROM email_people WHERE email = ? FOR UPDATE', [$email]);
    }

    /** No offers from now on, whichever way the person had agreed. */
    public static function unsubscribe(string $email): void
    {
        Db::tx(static function () use ($email): void {
            Db::exec("UPDATE newsletter_subscribers SET status = 'unsubscribed' WHERE email = ?", [$email]);
            Db::exec('UPDATE users SET marketing_opt_in = 0 WHERE email = ?', [$email]);
        });
    }

    /** Takes an unsubscription back, for somebody who tapped by mistake. */
    public static function resubscribe(string $email): void
    {
        Db::exec(
            "INSERT INTO newsletter_subscribers (email, source, unsubscribe_token) VALUES (?, 'unsubscribe page', ?) ON DUPLICATE KEY UPDATE status = 'subscribed'",
            [$email, bin2hex(random_bytes(20))],
        );
    }

    /** "asha@example.in" => "a•••@example.in", for pages anybody with the link can open. */
    public static function masked(string $email): string
    {
        [$name, $domain] = explode('@', $email, 2) + [1 => ''];
        return mb_substr($name, 0, 1) . "•••@$domain";
    }
}
