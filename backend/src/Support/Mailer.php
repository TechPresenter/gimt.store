<?php
declare(strict_types=1);

namespace Gimt\Support;

use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Core\Logger;
use Gimt\Email\Flows\Clock;
use Gimt\Email\Sends;
use RuntimeException;
use Throwable;

/**
 * Outgoing mail. Requests only queue a row in email_outbox; "console mail:send" (every minute from cron) delivers, mails
 * about orders and accounts before marketing. The server comes from Integrations::mailer().
 * Drivers: log (writes storage/logs/mail/*.html), mail (PHP mail()), smtp.
 */
final class Mailer
{
    /** Minutes from one refused attempt to the next. The last one outlives a daily sending quota. */
    private const RETRY = [1, 10, 50, 300, 1200];

    /** Minutes a message belongs to the process that delivers it. After a crash it is free again. */
    private const CLAIM = 10;

    /** Seconds a message has waited before staff hear about a server that is down. */
    private const OUTAGE_ALERT = 600;

    /** Seconds one run may take, so that the other cron jobs get their turn. */
    private const MAX_SECONDS = 45;

    /**
     * Mailer::queue($user['email'], $user['name'], MailTemplates::refund($order, $amount))
     *
     * @param array{subject: string, html: string, text?: string} $mail without a text, one is made from the HTML
     * @param bool $isMarketing leaves after all other mails, and only while the consent lasts (Email\Sends)
     * @param array<string, string> $headers extra headers such as List-Unsubscribe
     */
    public static function queue(string $email, ?string $name, array $mail, bool $isMarketing = false, array $headers = []): int
    {
        return Db::insert('email_outbox', [
            'to_email' => $email,
            'to_name' => $name,
            'subject' => mb_substr($mail['subject'], 0, 200),
            'html' => $mail['html'],
            'text' => $mail['text'] ?? null,
            'headers' => $headers === [] ? null : $headers,
            'is_marketing' => $isMarketing,
        ]);
    }

    /** Delivers immediately and throws when that fails (settings page test mail). */
    public static function sendNow(string $email, ?string $name, array $mail): void
    {
        self::deliver(['to_email' => $email, 'to_name' => $name, 'subject' => $mail['subject'], 'html' => $mail['html'], 'text' => $mail['text'] ?? null, 'headers' => null]);
        Smtp::disconnect();
    }

    /**
     * Delivers queued mail until MAX_SECONDS are over; marketing not in the quiet hours. A refused message is tried again
     * after the times in RETRY, then staff are told. While the server itself is down or does not accept the shop as the
     * sender, everything waits and no attempts are used up.
     *
     * @return array{sent: int, failed: int}
     */
    public static function sendQueued(int $limit = 1000): array
    {
        $result = ['sent' => 0, 'failed' => 0];
        $kinds = Clock::quietUntil() === null ? '' : ' AND is_marketing = 0';
        $end = time() + self::MAX_SECONDS;
        foreach (Db::column("SELECT id FROM email_outbox WHERE status = 'queued' AND next_at <= NOW()$kinds ORDER BY is_marketing, id LIMIT ?", [$limit]) as $id) {
            if (time() >= $end) {
                break;
            }
            $row = Db::one("SELECT * FROM email_outbox WHERE id = ? AND status = 'queued'", [$id]);
            // Moving next_at claims the row, so two runs never send it twice, however long the server takes.
            if ($row === null || Db::exec("UPDATE email_outbox SET attempts = attempts + 1, next_at = NOW() + INTERVAL ? MINUTE WHERE id = ? AND status = 'queued' AND next_at <= NOW()", [self::CLAIM, $row['id']]) === 0) {
                continue;
            }
            $refusal = Sends::refusal($row);
            if ($refusal !== null) {
                Sends::withdraw($row['id'], $refusal);
                continue;
            }
            try {
                self::deliver($row);
            } catch (MailServerException $e) {
                // The other messages would fail the same way, each after its own timeout.
                Db::update('email_outbox', ['attempts' => $row['attempts'], 'next_at' => date('Y-m-d H:i:s'), 'error' => mb_substr($e->getMessage(), 0, 300)], ['id' => $row['id']]);
                Logger::error('Mail server not available', ['error' => $e->getMessage()]);
                if (strtotime($row['created_at']) < time() - self::OUTAGE_ALERT) {
                    Notifier::daily('contact', 'E-mails are not being sent', "They wait until the mail server works again. {$e->getMessage()}", '/admin/settings/email');
                }
                $result['failed']++;
                break;
            } catch (Throwable $e) {
                $minutes = self::RETRY[$row['attempts']] ?? null;
                $isLast = $minutes === null;
                Db::update('email_outbox', ['status' => $isLast ? 'failed' : 'queued', 'next_at' => date('Y-m-d H:i:s', time() + 60 * (int) $minutes), 'error' => mb_substr($e->getMessage(), 0, 300)], ['id' => $row['id']]);
                Logger::error('E-mail not delivered', ['outbox_id' => $row['id'], 'error' => $e->getMessage()]);
                if ($isLast) {
                    Sends::failed($row, $e instanceof MailRecipientException);
                }
                // Dead addresses are normal in a campaign; its statistics count them.
                if ($isLast && !$row['is_marketing']) {
                    Notifier::daily('contact', "E-mail not delivered to {$row['to_email']}", "\"{$row['subject']}\": {$e->getMessage()}", '/admin/customers?q=' . rawurlencode($row['to_email']));
                }
                $result['failed']++;
                continue;
            }
            Db::update('email_outbox', ['status' => 'sent', 'sent_at' => date('Y-m-d H:i:s'), 'error' => null, 'html' => self::withoutTokens($row['html']), 'text' => self::withoutTokens($row['text'])], ['id' => $row['id']]);
            Sends::delivered($row);
            $result['sent']++;
        }
        Smtp::disconnect();
        return $result;
    }

    /** Queues failed messages of the last days again and returns how many. */
    public static function retryFailed(int $days): int
    {
        return Db::exec("UPDATE email_outbox SET status = 'queued', attempts = 0, created_at = NOW(), next_at = NOW() WHERE status = 'failed' AND created_at > NOW() - INTERVAL ? DAY", [$days]);
    }

    /** The stored copy must not keep working password-reset and verification links. */
    public static function withoutTokens(?string $body): ?string
    {
        return $body === null ? null : preg_replace('/([?&;]token=)[\w-]+/', '$1removed', $body);
    }

    /** @param array $mail row of email_outbox */
    private static function deliver(array $mail): void
    {
        $server = Integrations::mailer();
        match ($server['driver']) {
            'smtp' => Smtp::send($mail['to_email'], self::message($mail, $server, true)),
            'mail' => self::viaPhp($mail, $server),
            'log' => self::viaLog($mail['to_email'], $mail['subject'], $mail['html']),
            default => throw new MailServerException('MAIL_DRIVER must be log, mail or smtp'),
        };
    }

    private static function viaLog(string $email, string $subject, string $html): void
    {
        $directory = Config::storage('logs/mail');
        if (!is_dir($directory)) {
            mkdir($directory, 0775, true);
        }
        $file = sprintf('%s/%s-%s.html', $directory, date('Ymd-His'), bin2hex(random_bytes(3)));
        file_put_contents($file, '<!-- To: ' . self::escape($email) . ' | Subject: ' . self::escape($subject) . " -->\n$html");
    }

    private static function viaPhp(array $mail, array $server): void
    {
        [$headers, $body] = explode("\r\n\r\n", self::message($mail, $server, false), 2);
        // Only the bare address: sendmail and Windows read the recipients from this argument.
        if (!mail(self::address($mail['to_email'], ''), self::encode($mail['subject']), $body, $headers, "-f{$server['from']}")) {
            throw new RuntimeException('PHP mail() refused the message');
        }
    }

    /** A multipart/alternative message; mail() adds To and Subject itself. */
    private static function message(array $mail, array $server, bool $withRecipient): string
    {
        $boundary = 'gimt-' . bin2hex(random_bytes(12));
        $extra = Format::json($mail['headers']);
        $headers = [
            'Date: ' . date(DATE_RFC2822),
            'From: ' . self::address($server['from'], $server['from_name']),
            ...($withRecipient ? ['To: ' . self::address($mail['to_email'], $mail['to_name'] ?? ''), 'Subject: ' . self::encode($mail['subject'])] : []),
            ...($server['reply_to'] === '' ? [] : ['Reply-To: ' . self::address($server['reply_to'], '')]),
            'Message-ID: <' . bin2hex(random_bytes(16)) . '@' . (explode('@', $server['from'])[1] ?? 'localhost') . '>',
            ...array_map(static fn (string $name, string $value): string => preg_replace('/[^A-Za-z-]+/', '', $name) . ': ' . preg_replace('/[\r\n]+/', ' ', $value), array_keys($extra), $extra),
            'MIME-Version: 1.0',
            "Content-Type: multipart/alternative; boundary=\"$boundary\"",
        ];
        $part = static fn (string $type, string $content): string => "--$boundary\r\nContent-Type: $type; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n"
            . chunk_split(base64_encode($content));
        return implode("\r\n", $headers) . "\r\n\r\n" . $part('text/plain', $mail['text'] ?? self::plainText($mail['html'])) . $part('text/html', $mail['html']) . "--$boundary--\r\n";
    }

    private static function plainText(string $html): string
    {
        $body = preg_replace('/^.*<body[^>]*>/s', '', $html);
        $body = preg_replace('/<a [^>]*href="([^"]+)"[^>]*>(.*?)<\/a>/s', '$2 ($1)', $body);
        $body = preg_replace(['/<\/(p|h1|h2|tr|table)>|<br>/', '/<\/td>/'], ["\n", '  '], $body);
        $text = html_entity_decode(strip_tags($body), ENT_QUOTES | ENT_HTML5, 'UTF-8');
        return trim(preg_replace(['/[ \t]+/', '/ ?\n ?/', '/\n{3,}/'], [' ', "\n", "\n\n"], $text));
    }

    private static function address(string $email, string $name): string
    {
        $email = preg_replace('/[\s<>]+/', '', $email);
        return $name === '' ? $email : self::displayName($name) . " <$email>";
    }

    /** Always quoted or encoded, so that a comma or @ in a name never makes another recipient. */
    private static function displayName(string $name): string
    {
        $name = trim(preg_replace('/[\x00-\x1F\x7F]+/', ' ', $name));
        if (!preg_match('/[^\x20-\x7E]/', $name)) {
            return '"' . addcslashes($name, '"\\') . '"';
        }
        // mb_encode_mimeheader() leaves ASCII words as they are. 11 characters stay within the 75 an encoded word may have.
        return implode("\r\n ", array_map(static fn (string $part): string => '=?UTF-8?B?' . base64_encode($part) . '?=', mb_str_split($name, 11)));
    }

    /** RFC 2047 for the subject; also neutralises line breaks, so it can never add headers. */
    private static function encode(string $text): string
    {
        return mb_encode_mimeheader(preg_replace('/[\r\n]+/', ' ', $text), 'UTF-8', 'B', "\r\n");
    }

    private static function escape(string $text): string
    {
        return htmlspecialchars(str_replace('--', '-', $text));
    }
}
