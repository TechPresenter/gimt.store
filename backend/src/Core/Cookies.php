<?php
declare(strict_types=1);

namespace Gimt\Core;

/** Cookies queued during the request and sent with the response. Always HttpOnly and SameSite=Lax. */
final class Cookies
{
    /** @var array<string, array{value: string, options: array<string, mixed>}> */
    private static array $queue = [];

    /** @param int $ttl seconds; 0 = until the browser closes */
    public static function set(string $name, string $value, int $ttl = 0, string $path = '/'): void
    {
        self::$queue[$name] = ['value' => $value, 'options' => [
            'expires' => $ttl === 0 ? 0 : time() + $ttl,
            'path' => $path,
            'secure' => Config::isHttps(),
            'httponly' => true,
            'samesite' => 'Lax',
        ]];
    }

    public static function forget(string $name, string $path = '/'): void
    {
        self::set($name, '', -86400, $path);
    }

    /** The queued value, so later code in the same request can see it. */
    public static function queued(string $name): ?string
    {
        return self::$queue[$name]['value'] ?? null;
    }

    public static function send(): void
    {
        foreach (self::$queue as $name => $cookie) {
            setcookie($name, $cookie['value'], $cookie['options']);
        }
        self::clear();
    }

    public static function clear(): void
    {
        self::$queue = [];
    }
}
