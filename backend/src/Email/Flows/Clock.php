<?php
declare(strict_types=1);

namespace Gimt\Email\Flows;

use DateTimeImmutable;
use Gimt\Email\Brand;

/** Times of flows and campaigns, in Indian time like everything in the shop. */
final class Clock
{
    /** When the quiet hours end, or null outside of them. */
    public static function quietUntil(DateTimeImmutable $now = new DateTimeImmutable()): ?DateTimeImmutable
    {
        ['quiet' => $isOn, 'quiet_from' => $from, 'quiet_to' => $to] = Brand::rules();
        $time = $now->format('H:i');
        $isQuiet = $from < $to ? $time >= $from && $time < $to : $from !== $to && ($time >= $from || $time < $to);
        if (!$isOn || !$isQuiet) {
            return null;
        }
        $end = $now->modify($to);
        return $end > $now ? $end : $end->modify('+1 day');
    }

    /** The end of a "wait" step that begins now. */
    public static function waitUntil(array $settings, DateTimeImmutable $now = new DateTimeImmutable()): DateTimeImmutable
    {
        if ($settings['mode'] === 'time') {
            return $now->modify("+{$settings['amount']} {$settings['unit']}");
        }
        for ($day = 0; ; $day++) {
            $until = $now->modify("+$day days")->modify($settings['time']);
            if ($until >= $now && ($settings['weekdays'] === [] || in_array((int) $until->format('N'), $settings['weekdays'], true))) {
                return $until;
            }
        }
    }

    /** "3 days", "until 10:00" */
    public static function describe(array $settings): string
    {
        if ($settings['mode'] === 'time') {
            return $settings['amount'] . ' ' . ($settings['amount'] === 1 ? rtrim($settings['unit'], 's') : $settings['unit']);
        }
        $days = array_map(static fn (int $day): string => date('D', strtotime("Sunday +$day days")), $settings['weekdays']);
        return "until {$settings['time']}" . ($days === [] ? '' : ' on ' . implode(', ', $days));
    }
}
