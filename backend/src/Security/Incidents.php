<?php
declare(strict_types=1);

namespace Gimt\Security;

use Gimt\Core\Db;
use Gimt\Core\Logger;
use Throwable;

/** Things that look wrong. Everybody who notices one calls report(); it never throws and does nothing without the tables. */
final class Incidents
{
    /** From mild to serious, as in the column. */
    public const SEVERITIES = ['low', 'medium', 'high'];

    /**
     * Incidents::report('address_blocked', '203.0.113.7', 'medium', 'Address blocked for an hour', '20 failed sign-ins within an hour')
     * An open one of the same kind and topic is counted up instead of a new entry.
     *
     * Inside a transaction it waits for the end: a request that fails, such as a refused sign-in, takes back what it wrote,
     * and that is when the incident matters most.
     *
     * @param 'low'|'medium'|'high' $severity
     */
    public static function report(string $kind, string $topic, string $severity, string $title, ?string $text = null, ?int $userId = null): void
    {
        self::quietly($kind, static function () use ($kind, $topic, $severity, $title, $text, $userId): void {
            // One statement, so that two requests at the same moment make one entry with "2 times".
            Db::exec(
                'INSERT INTO security_incidents (kind, topic, open_key, severity, title, text, reported_by)
                 VALUES (?, ?, ?, ?, ?, ?, (SELECT id FROM users WHERE id = ?))
                 ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id), times = times + 1, last_at = NOW(), title = VALUES(title), text = VALUES(text),
                     severity = IF(VALUES(severity) + 0 > severity + 0, VALUES(severity), severity)',
                [$kind, mb_substr($topic, 0, 190), self::openKey($kind, $topic), $severity, mb_substr($title, 0, 190), $text === null ? null : mb_substr($text, 0, 1000), $userId],
            );
            Alerts::send((int) Db::pdo()->lastInsertId());
        });
    }

    /** The cause is gone by itself, for example a check that is all right again. */
    public static function settle(string $kind, string $topic, string $note): void
    {
        self::quietly($kind, static fn (): int => Db::exec(
            "UPDATE security_incidents SET state = 'resolved', open_key = NULL, resolved_at = NOW(), note = COALESCE(note, ?) WHERE open_key = ?",
            [$note, self::openKey($kind, $topic)],
        ));
    }

    /** What makes an open entry the only one of its kind and topic. Entries that people write have none. */
    public static function openKey(string $kind, string $topic): ?string
    {
        return $kind === 'manual' ? null : hash('sha256', $kind . '|' . mb_substr($topic, 0, 190));
    }

    private static function quietly(string $kind, callable $write): void
    {
        Db::whenOver(static function () use ($kind, $write): void {
            try {
                if (Security::ready()) {
                    $write();
                }
            } catch (Throwable $e) {
                Logger::exception($e, ['incident' => $kind]);
            }
        });
    }
}
