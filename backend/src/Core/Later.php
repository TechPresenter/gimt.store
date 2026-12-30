<?php
declare(strict_types=1);

namespace Gimt\Core;

use Throwable;

/**
 * Work that is done after the answer has left, so nobody waits for it and nobody can tell from the time it takes that it
 * was done.
 */
final class Later
{
    /** @var list<callable(): void> */
    private static array $work = [];

    public static function add(callable $work): void
    {
        self::$work[] = $work;
    }

    public static function isWaiting(): bool
    {
        return self::$work !== [];
    }

    public static function run(): void
    {
        while (($work = array_shift(self::$work)) !== null) {
            try {
                $work();
            } catch (Throwable $e) {
                Logger::error('Work after the answer failed', ['error' => $e->getMessage(), 'at' => $e->getFile() . ':' . $e->getLine()]);
            }
        }
    }
}
