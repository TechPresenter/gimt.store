<?php
declare(strict_types=1);

namespace Gimt\Email;

use Gimt\Core\Config;
use Gimt\Core\Crypto;
use Gimt\Core\Db;
use Gimt\Email\Flows\Goals;

/**
 * Links of marketing mails. They name a row of email_sends and a row of email_links and carry a signature: nobody can
 * read an address from them, guess another person's link, or make our address lead to a website of their choice.
 */
final class Tracking
{
    /** Longer addresses stay as they are and are not counted. */
    private const MAX_URL = 1000;

    /** @var array<string, int> url => email_links.id */
    private static array $known = [];

    // ── Addresses written into mails ────────────────────────

    public static function link(int $sendId, string $url): string
    {
        if (strlen($url) > self::MAX_URL) {
            return $url;
        }
        $linkId = self::$known[$url] ??= self::linkId($url);
        return Config::url("/api/v1/email/c/$sendId-$linkId-" . Crypto::sign("$sendId-$linkId", 'mail-click'));
    }

    public static function pixel(int $sendId): string
    {
        return Config::url("/api/v1/email/o/$sendId-" . Crypto::sign((string) $sendId, 'mail-open') . '.gif');
    }

    /** The page that asks before it unsubscribes. */
    public static function unsubscribePage(int $sendId): string
    {
        return Config::url('/unsubscribe?token=' . self::unsubscribeToken($sendId));
    }

    /** What makes Gmail and Outlook show their own "Unsubscribe" button (RFC 2369 and RFC 8058). @return array<string, string> */
    public static function unsubscribeHeaders(int $sendId): array
    {
        return [
            'List-Unsubscribe' => '<' . Config::url('/api/v1/webhooks/unsubscribe/' . self::unsubscribeToken($sendId)) . '>',
            'List-Unsubscribe-Post' => 'List-Unsubscribe=One-Click',
        ];
    }

    public static function unsubscribeToken(int $sendId): string
    {
        return "$sendId-" . Crypto::sign((string) $sendId, 'mail-unsubscribe');
    }

    private static function linkId(string $url): int
    {
        $hash = hash('sha256', $url);
        return Db::value('SELECT id FROM email_links WHERE url_hash = ?', [$hash])
            ?? (Db::exec('INSERT IGNORE INTO email_links (url_hash, url) VALUES (?, ?)', [$hash, $url]) > 0
                ? (int) Db::pdo()->lastInsertId()
                : Db::value('SELECT id FROM email_links WHERE url_hash = ?', [$hash]));
    }

    /** A transaction that was undone may have taken new links with it. */
    public static function forget(): void
    {
        self::$known = [];
    }

    // ── What comes back ─────────────────────────────────────

    /** The page behind a counted link; null when the address was changed. */
    public static function target(string $token, bool $isCounted): ?string
    {
        if (!preg_match('/^(\d{1,10})-(\d{1,10})-([0-9a-f]{32})$/', $token, $m) || !Crypto::isSigned("$m[1]-$m[2]", 'mail-click', $m[3])) {
            return null;
        }
        $url = Db::value('SELECT url FROM email_links WHERE id = ?', [(int) $m[2]]);
        if ($url !== null && $isCounted) {
            self::clicked((int) $m[1], (int) $m[2]);
        }
        return $url;
    }

    private static function clicked(int $sendId, int $linkId): void
    {
        $send = Db::one('SELECT * FROM email_sends WHERE id = ?', [$sendId]);
        if ($send === null) {
            return;
        }
        Db::tx(static function () use ($send, $linkId): void {
            // Somebody who clicks has seen the mail, even if the pictures were off.
            Db::exec('UPDATE email_sends SET clicks = LEAST(clicks + 1, 65000), clicked_at = NOW(), opened_at = COALESCE(opened_at, NOW()) WHERE id = ?', [$send['id']]);
            Db::exec(
                'INSERT INTO email_link_clicks (kind, source_id, step_id, link_id, clicks) VALUES (?, ?, ?, ?, 1) ON DUPLICATE KEY UPDATE clicks = clicks + 1',
                [$send['kind'], $send['source_id'], $send['step_id'], $linkId],
            );
            Db::exec('INSERT INTO email_people (email, last_open_at, last_click_at) VALUES (?, NOW(), NOW()) ON DUPLICATE KEY UPDATE last_open_at = NOW(), last_click_at = NOW()', [$send['email']]);
        });
        if ($send['run_id'] !== null) {
            Goals::check($send['email'], 'clicked');
        }
    }

    public static function opened(string $token): void
    {
        if (!preg_match('/^(\d{1,10})-([0-9a-f]{32})$/', $token, $m) || !Crypto::isSigned($m[1], 'mail-open', $m[2])) {
            return;
        }
        $email = Db::value('SELECT email FROM email_sends WHERE id = ?', [(int) $m[1]]);
        if ($email !== null) {
            Db::exec('UPDATE email_sends SET opens = LEAST(opens + 1, 65000), opened_at = COALESCE(opened_at, NOW()) WHERE id = ?', [(int) $m[1]]);
            Db::exec('INSERT INTO email_people (email, last_open_at) VALUES (?, NOW()) ON DUPLICATE KEY UPDATE last_open_at = NOW()', [$email]);
        }
    }

    /**
     * The address a token belongs to. Takes the links of our mails and the tokens of the newsletter list.
     *
     * @return ?array{email: string, send_id: ?int}
     */
    public static function subscriber(string $token): ?array
    {
        if (preg_match('/^(\d{1,10})-([0-9a-f]{32})$/', $token, $m)) {
            $email = Crypto::isSigned($m[1], 'mail-unsubscribe', $m[2]) ? Db::value('SELECT email FROM email_sends WHERE id = ?', [(int) $m[1]]) : null;
            return $email === null ? null : ['email' => $email, 'send_id' => (int) $m[1]];
        }
        $email = Db::value('SELECT email FROM newsletter_subscribers WHERE unsubscribe_token = ?', [$token]);
        return $email === null ? null : ['email' => $email, 'send_id' => null];
    }

    /** @param array{email: string, send_id: ?int} $subscriber */
    public static function unsubscribe(array $subscriber): void
    {
        Db::tx(static function () use ($subscriber): void {
            People::unsubscribe($subscriber['email']);
            if ($subscriber['send_id'] !== null) {
                Db::exec('UPDATE email_sends SET unsubscribed_at = COALESCE(unsubscribed_at, NOW()) WHERE id = ?', [$subscriber['send_id']]);
            }
        });
    }

    /** Credits a confirmed order to the last mail its customer clicked in before paying, if that was not too long ago. */
    public static function credit(array $order): void
    {
        $at = $order['placed_at'] ?? $order['created_at'];
        $sendId = Db::value(
            'SELECT id FROM email_sends WHERE email = (SELECT email FROM users WHERE id = ?) AND clicked_at BETWEEN ? - INTERVAL ? DAY AND ? ORDER BY clicked_at DESC, id DESC LIMIT 1',
            [$order['user_id'], $at, Brand::rules()['credit_days'], $at],
        );
        if ($sendId !== null) {
            Db::exec('INSERT IGNORE INTO email_orders (order_id, send_id) VALUES (?, ?)', [$order['id'], $sendId]);
        }
    }
}
