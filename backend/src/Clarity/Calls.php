<?php
declare(strict_types=1);

namespace Gimt\Clarity;

use DateTimeImmutable;
use DateTimeZone;
use Gimt\Core\Db;
use PDOException;

/** Clarity allows ten requests per project and day. The shop counts them itself, by UTC days and with the failed ones, because Clarity does not say how many are left. */
final class Calls
{
    public const LIMIT = 10;

    /**
     * Takes one of today's requests before it is sent. Two processes cannot take the same one: its number is part of the key.
     *
     * @param 'days'|'latest'|'test' $purpose
     * @return array{day: string, number: int}
     * @throws ClarityException when none is left
     */
    public static function take(string $purpose, string $part, ?string $dimension, DateTimeImmutable $now): array
    {
        $call = ['day' => self::day($now)];
        while (self::left($now) > 0) {
            $call['number'] = 1 + (int) Db::value('SELECT MAX(number) FROM clarity_calls WHERE day = ?', [$call['day']]);
            try {
                Db::insert('clarity_calls', $call + ['at' => self::local($now), 'purpose' => $purpose, 'part' => $part, 'dimension' => $dimension]);
                return $call;
            } catch (PDOException $e) {
                if (!Db::isDuplicate($e)) {
                    throw $e;
                }
            }
        }
        throw new ClarityException(429);
    }

    /** @param array{day: string, number: int} $call */
    public static function finish(array $call, int $status, bool $isOk): void
    {
        Db::update('clarity_calls', ['status' => $status, 'is_ok' => $isOk], $call);
    }

    /** None for the rest of the day once Clarity itself has said so: other programs can use the same ten. */
    public static function left(DateTimeImmutable $now): int
    {
        $row = Db::one('SELECT COUNT(*) AS used, COALESCE(SUM(status = 429), 0) AS refused FROM clarity_calls WHERE day = ?', [self::day($now)]);
        return $row['refused'] > 0 ? 0 : max(0, self::LIMIT - $row['used']);
    }

    public static function day(DateTimeImmutable $now): string
    {
        return self::utc($now)->format('Y-m-d');
    }

    public static function utc(DateTimeImmutable $time): DateTimeImmutable
    {
        return $time->setTimezone(new DateTimeZone('UTC'));
    }

    /** For a DATETIME column: Indian time like all others. */
    public static function local(DateTimeImmutable $time): string
    {
        return $time->setTimezone(new DateTimeZone(date_default_timezone_get()))->format('Y-m-d H:i:s');
    }
}
