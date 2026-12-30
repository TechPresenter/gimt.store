<?php
declare(strict_types=1);

namespace Gimt\Clarity;

use DateTimeImmutable;
use Gimt\Support\Integrations;
use Gimt\Support\Notifier;

/** Asks Clarity for numbers and stores them. */
final class Fetch
{
    /** The API token of the Clarity project; '' = none saved. */
    public static function token(): string
    {
        return Integrations::get('clarity')['secrets']['token'] ?? '';
    }

    /**
     * Fetches what is missing of the days that have ended, see Schedule. What was fetched before a failure stays; the rest
     * follows in the next run.
     *
     * @param int $seconds no further request after so many
     * @return int parts fetched
     * @throws ClarityException
     */
    public static function days(DateTimeImmutable $now, int $seconds): int
    {
        $stop = microtime(true) + $seconds;
        $missing = Schedule::missing($now);
        $unread = null;
        $done = 0;
        foreach ($missing['parts'] as $part => $names) {
            if (microtime(true) >= $stop) {
                break;
            }
            try {
                Store::save($missing['last_day'], $missing['days'], $now, $part, self::ask(self::token(), 'days', $part, $names, $missing['days'], $now));
                $done++;
            } catch (ClarityException $e) {
                if ($part === 'total' || !in_array($e->status, [200, 400], true)) {
                    self::tellStaff($e);
                    throw $e;
                }
                $unread = $e; // only this split cannot be read
            }
        }
        return $unread === null ? $done : throw $unread;
    }

    /**
     * The last 24 hours, whenever somebody asks.
     *
     * @param 'latest'|'test' $purpose
     * @return array<string, int|float|string|null> the total, a row of clarity_numbers
     * @throws ClarityException
     */
    public static function latest(#[\SensitiveParameter] string $token, string $purpose, DateTimeImmutable $now): array
    {
        $answer = self::ask($token, $purpose, 'total', [null], 1, $now);
        if ($token === self::token()) {
            Store::save(null, 1, $now, 'total', $answer);
        }
        return $answer['rows'][0];
    }

    /** @param list<string|null> $names tried one after the other until Clarity sends rows the shop can read */
    private static function ask(#[\SensitiveParameter] string $token, string $purpose, string $part, array $names, int $days, DateTimeImmutable $now): array
    {
        foreach ($names as $name) {
            $call = Calls::take($purpose, $part, $name, $now);
            try {
                $answer = Answer::read(Api::ask($token, $days, $name), $part);
                Calls::finish($call, 200, true);
                self::remember($token, true, 'Clarity accepts the token.');
                return $answer;
            } catch (ClarityException $e) {
                Calls::finish($call, $e->status, false);
                if ($e->isRefusal()) {
                    self::remember($token, false, $e->getMessage());
                }
                if (!in_array($e->status, [200, 400], true) || $name === end($names)) {
                    throw $e;
                }
            }
        }
    }

    /** Only what Clarity thinks of the token; a request without an answer says nothing about it. */
    private static function remember(#[\SensitiveParameter] string $token, bool $ok, string $message): void
    {
        if ($token === self::token()) {
            Integrations::checked('clarity', $ok, $message);
        }
    }

    private static function tellStaff(ClarityException $e): void
    {
        if ($e->isRefusal()) {
            Notifier::daily('contact', 'The numbers of Microsoft Clarity stand still', $e->getMessage(), '/admin/analytics/clarity');
        }
    }
}
